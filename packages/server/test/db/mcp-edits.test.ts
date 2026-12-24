import type { FastifyInstance } from 'fastify';
import { templates } from 'promptbook-format';
import { addSeedVersion, readDocument, readMeta, seedVersions, targetsOf } from 'promptbook-project';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setDocumentText, withLiveDocument } from '../../src/live.js';
import { check, occurrences } from '../../src/mcp/edits.js';
import { LABEL_MAX, textHash } from '../../src/snapshots.js';
import { db, ORIGIN, signedIn, startApp, steve } from './helpers.js';
import { mcpCallTool, mcpListTools } from './mcp-helpers.js';
import { connect as connectClient, cookie } from './oauth-helpers.js';
import { connect, destroyClients, listen, synced, waitFor } from './sync-helpers.js';

// The connector's finer edits (claude-document-edits design decisions D1 to
// D9), called as Claude calls them.

const TITLE = "L'Ancora di Sabaoth";

const scene = (id: string, title: string, lead: string) =>
  [`### ${id}. ${title}`, '', '> [!leggi]', `> ${lead}`, '', '**Luogo e momento:** il porto, alba.'].join('\n');

const FRONT = ['---', '# La mia avventura', `titolo: "${TITLE}"   # provvisorio`, "sistema: 'Kulthos'", 'autore:   Steve', '---', ''].join('\n');

const BODY = [
  '## Orologio',
  '',
  'Prima scossa a mezzanotte.',
  '',
  '## Scene',
  '',
  scene('S1', 'La casa che cede', 'La casa trema.'),
  '',
  scene('S2', 'Il molo', 'Il mare è nero.'),
  '',
  scene('S3', 'La cripta', 'La cripta è aperta.'),
  '',
  '## Indizi',
  '',
  'Il quaderno di Neri.',
  '',
].join('\n');

const ADVENTURE = `${FRONT}\n${BODY}`;

const CAMPAIGN = [
  '# La campagna',
  '',
  '## Luoghi',
  '',
  'Il porto.',
  '',
  '### Il faro',
  '',
  'Spento.',
  '',
  '### La cala',
  '',
  'Nascosta.',
  '',
  '## Fazioni',
  '',
  'I Neri.',
  '',
].join('\n');

async function setup({ category = 'adventure', text }: { category?: string; text?: string } = {}) {
  const user = await steve();
  const app: FastifyInstance = await startApp();
  const session = await signedIn(app);
  const headers = { ...cookie(session), origin: ORIGIN };
  const created = await app.inject({ method: 'POST', url: '/api/projects', headers, payload: { category, title: TITLE } });
  const id = created.json().project.id as string;
  const start = text ?? (category === 'campaign' ? CAMPAIGN : ADVENTURE);
  const type = (next: string) => withLiveDocument(app.sync, id, user.id, (doc) => setDocumentText(doc, next));
  await type(start);
  const tokens = await connectClient(app, session, 'read_write');
  const call = (name: string, args: Record<string, unknown> = {}) => mcpCallTool(app, tokens.access_token, name, { projectId: id, ...args });
  // A tool that must succeed: its answer.
  const value = async (name: string, args: Record<string, unknown> = {}) => {
    const outcome = await call(name, args);
    if (outcome.isError) throw new Error(`${name} failed: ${outcome.text} ${JSON.stringify(outcome.rpcError)}`);
    return outcome.value;
  };
  const stored = async () => {
    const row = await db.queryOne<{ state: Buffer }>('select state from project_docs where project_id = $1', [id]);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, row!.state);
    return doc;
  };
  const snapshots = () =>
    db.query<{ id: string; label: string; text: string; tool: string; target: string | null }>(
      'select id, label, text, tool, target from snapshots where project_id = $1 order by created_at',
      [id],
    );
  return {
    app,
    session,
    user,
    id,
    start,
    type,
    call,
    value,
    snapshots,
    stored,
    tools: () => mcpListTools(app, tokens.access_token),
    text: async () => readDocument(await stored()),
    // One item of replace_sections, with the hash of the text as it is now.
    section: async (target: string, markdown: string) => ({
      target,
      markdown,
      hash: (await value('read_document', { target })).hash as string,
    }),
    meta: async () => readMeta(await stored()),
    history: (snapshotId: string, action: 'undo' | 'restore') =>
      app.inject({ method: 'POST', url: `/api/projects/${id}/snapshots/${snapshotId}/${action}`, headers }),
    // Nothing written: the text as it was, and no snapshot.
    async untouched() {
      expect(readDocument(await stored())).toBe(start);
      expect(await snapshots()).toEqual([]);
    },
  };
}

afterEach(destroyClients);

describe('update_project', () => {
  it('renames a project in the list, the document and an open client, and changes no other line', async () => {
    const s = await setup();
    const client = connect(await listen(s.app), s.id, { token: s.session });
    await synced(client);
    const answer = await s.value('update_project', { title: 'La fiera di Catania' });
    const { errors, warnings } = check(ADVENTURE, templates.avventura, new Map(), new Date())!;
    expect(answer).toEqual({
      id: s.id,
      title: 'La fiera di Catania',
      status: 'draft',
      system: expect.any(String),
      previousTitle: TITLE,
      snapshotId: expect.any(String),
      errors,
      warnings,
    });
    const renamed = ADVENTURE.replace(`titolo: "${TITLE}"   # provvisorio`, 'titolo: La fiera di Catania');
    expect(await s.text()).toBe(renamed);
    expect((await s.meta()).title).toBe('La fiera di Catania');
    expect(((await s.call('list_projects', { projectId: undefined })).value as { title: string }[]).map((p) => p.title)).toEqual([
      'La fiera di Catania',
    ]);
    await waitFor(() => readDocument(client.doc) === renamed && readMeta(client.doc).title === 'La fiera di Catania', 'the rename');
  });

  it('changes the status alone, or a title already in the text, with no snapshot', async () => {
    const s = await setup();
    expect(await s.value('update_project', { status: 'in-progress' })).toMatchObject({ status: 'in-progress', title: TITLE, snapshotId: null });
    expect((await s.meta()).status).toBe('in-progress');
    expect((await s.value('update_project', { title: TITLE })).snapshotId).toBeNull();
    await s.untouched();
  });

  it('writes the system in the front matter and the project, and null clears both', async () => {
    const s = await setup();
    expect((await s.value('update_project', { frontMatter: { sistema: 'Fate' } })).system).toBe('Fate');
    expect(await s.text()).toBe(ADVENTURE.replace("sistema: 'Kulthos'", 'sistema: Fate'));
    expect((await s.meta()).system).toBe('Fate');
    expect((await s.value('get_project')).system).toBe('Fate');
    expect((await s.value('update_project', { frontMatter: { sistema: null } })).system).toBe('');
    expect(await s.text()).toBe(ADVENTURE.replace("sistema: 'Kulthos'\n", ''));
    expect((await s.meta()).system).toBe('');
  });

  it('changes everything in one call with one snapshot, and History restores the text', async () => {
    const s = await setup();
    const answer = await s.value('update_project', {
      title: 'Nuovo: titolo',
      status: 'complete',
      frontMatter: { durata: '3 ore', fronti: ['il porto', 'la fiera'], autore: null },
    });
    const written = [
      '---',
      '# La mia avventura',
      'titolo: "Nuovo: titolo"',
      "sistema: 'Kulthos'",
      'durata: 3 ore',
      'fronti:',
      '  - il porto',
      '  - la fiera',
      '---',
      '',
    ].join('\n');
    expect(await s.text()).toBe(`${written}\n${BODY}`);
    expect(await s.snapshots()).toEqual([
      { id: answer.snapshotId, label: 'Project details', text: ADVENTURE, tool: 'update_project', target: null },
    ]);
    expect((await s.history(answer.snapshotId, 'undo')).json().error).toBe('not_undoable');
    expect((await s.history(answer.snapshotId, 'restore')).statusCode).toBe(200);
    expect(await s.text()).toBe(ADVENTURE);
  });

  it('adds front matter to a document without it, in a campaign too', async () => {
    const s = await setup({ category: 'campaign' });
    expect(await s.value('update_project', { title: 'Il giro' })).toMatchObject({ title: 'Il giro', errors: null, warnings: null });
    expect(await s.text()).toBe(`---\ntitolo: Il giro\n---\n${CAMPAIGN}`);
  });

  const seeds = async (s: Awaited<ReturnType<typeof setup>>) =>
    ((await s.value('get_inspiration')).seed as { text: string }[]).map((v) => v.text);

  it('creates a project with a seed', async () => {
    const s = await setup();
    const { id } = await s.value('create_project', { projectId: undefined, title: 'Nuova', category: 'one-shot', seed: ' Un *faro* spento. ' });
    expect((await s.value('get_project', { projectId: id })).seed).toBe('Un *faro* spento.');
    expect((await s.call('create_project', { projectId: undefined, title: 'X', category: 'one-shot', seed: ' ' })).isError).toBe(true);
  });

  it('fills an empty seed, alone or with a title, and takes the same text again', async () => {
    const s = await setup();
    expect((await s.value('update_project', { seed: 'Un faro spento.' })).snapshotId).toBeNull();
    await s.untouched();
    expect((await s.value('update_project', { seed: 'Un faro spento.', title: 'Il faro' })).snapshotId).not.toBeNull();
    expect(await seeds(s)).toEqual(['Un faro spento.']);
    expect((await s.meta()).title).toBe('Il faro');
  });

  it('refuses a seed when the project has one, and changes nothing', async () => {
    const s = await setup();
    await withLiveDocument(s.app.sync, s.id, s.user.id, (doc) => addSeedVersion(doc, 'La mia idea.'));
    const { error } = await s.call('update_project', { seed: 'Altro.', title: 'X', status: 'complete' });
    expect(error).toMatchObject({ code: 'seed_exists', field: 'seed' });
    expect(await seeds(s)).toEqual(['La mia idea.']);
    await s.untouched();
    expect(await s.meta()).toMatchObject({ title: TITLE, status: 'draft' });
  });

  it('refuses an unknown key with the valid ones, the title’s key, a list as system, and a call with nothing to change', async () => {
    const s = await setup();
    const unknown = (await s.call('update_project', { title: 'X', status: 'complete', frontMatter: { colore: 'rosso' } })).error;
    expect(unknown).toMatchObject({ code: 'unknown_key', field: 'frontMatter' });
    expect(unknown!.message).toContain('sistema');
    expect(unknown!.details.keys).toContain('durata');
    const title = (await s.call('update_project', { frontMatter: { titolo: 'X' } })).error;
    expect(title).toMatchObject({ code: 'invalid_input' });
    expect(title!.message).toContain('send it as title');
    expect((await s.call('update_project', { frontMatter: { sistema: ['a', 'b'] } })).error?.code).toBe('invalid_input');
    expect((await s.call('update_project')).error?.code).toBe('invalid_input');
    expect((await s.call('update_project', { frontMatter: {} })).error?.code).toBe('invalid_input');
    expect((await s.call('update_project', { title: 'due\nrighe' })).isError).toBe(true);
    await s.untouched();
    expect(await s.meta()).toMatchObject({ title: TITLE, status: 'draft' });
  });

  it.each([
    ['invalid', '---\ntitolo: "aperto\n---\n\n## Orologio\n'],
    ['unclosed', '---\ntitolo: A\n\n## Orologio\n'],
  ])('refuses %s front matter and changes nothing, the status included', async (_name, text) => {
    const s = await setup({ text });
    const outcome = await s.call('update_project', { title: 'X', status: 'complete' });
    expect(outcome.error?.code).toBe('invalid_front_matter');
    await s.untouched();
    expect(await s.meta()).toMatchObject({ title: TITLE, status: 'draft' });
    // The status alone does not read the front matter.
    expect((await s.value('update_project', { status: 'complete' })).status).toBe('complete');
  });
});

// Runs `during` while a call waits to store its snapshot: after its checks,
// before its write.
async function whileStoring<T>(run: () => Promise<T>, during: () => Promise<void>): Promise<T> {
  const lock = await db.pool.connect();
  try {
    await lock.query('begin');
    await lock.query('lock table snapshots in share mode');
    const outcome = run();
    await waitFor(
      async () => (await db.query("select 1 from pg_locks where relation = 'snapshots'::regclass and not granted")).length > 0,
      'the call to reach its snapshot',
    );
    await during();
    await lock.query('commit');
    return await outcome;
  } finally {
    lock.release();
  }
}

describe('text typed between the checks and the write', () => {
  const typed = ADVENTURE.replace('Il quaderno di Neri.', 'Il quaderno di Neri, strappato.');

  it.each([
    ['update_project', { title: 'Nuovo', status: 'complete' }, () => typed.replace(/titolo: .*/, 'titolo: Nuovo')],
    ['edit_section', { target: 'S1', oldText: 'La casa trema.', newText: 'Tutto trema.' }, () => typed.replace('La casa trema.', 'Tutto trema.')],
    ['move_section', { target: 'Orologio', after: 'Scene' }, () => typed.replace('## Orologio\n\nPrima scossa a mezzanotte.\n\n', '').replace('## Indizi', '## Orologio\n\nPrima scossa a mezzanotte.\n\n## Indizi')],
  ])('%s keeps it, with one snapshot of the text it replaced', async (name, args, expected) => {
    const s = await setup();
    const outcome = await whileStoring(() => s.call(name, args), () => s.type(typed));
    expect(outcome.error).toBeUndefined();
    expect(await s.text()).toBe(expected());
    expect((await s.snapshots()).map((row) => [row.id, row.text])).toEqual([[outcome.value.snapshotId, typed]]);
  });

  it('refuses when it is in the text the call replaces, with no snapshot left', async () => {
    const s = await setup();
    const sections = [await s.section('S1', scene('S1', 'A', 'a')), await s.section('Indizi', '## Indizi\n\nNulla.')];
    const many = await whileStoring(() => s.call('replace_sections', { sections }), () => s.type(typed));
    expect(many.error).toMatchObject({ code: 'changed_since_read', field: 'sections[1]' });
    expect(await s.text()).toBe(typed);
    const one = await whileStoring(
      () => s.call('edit_section', { target: 'Indizi', oldText: 'Neri, strappato', newText: 'x' }),
      () => s.type(ADVENTURE),
    );
    expect(one.error?.code).toBe('text_not_found');
    await s.untouched();
  });

  it('leaves everything alone when the user writes the seed meanwhile', async () => {
    const s = await setup();
    const mine = () => withLiveDocument(s.app.sync, s.id, s.user.id, (doc) => addSeedVersion(doc, 'La mia idea.'));
    const outcome = await whileStoring(() => s.call('update_project', { title: 'Nuovo', seed: 'Altro.' }), mine);
    expect(outcome.error?.code).toBe('seed_exists');
    await s.untouched();
    expect((await s.meta()).title).toBe(TITLE);
    expect(seedVersions((await s.stored())!).map((v) => v.text)).toEqual(['La mia idea.']);
  });

  it('leaves the title and the status alone when the front matter breaks meanwhile', async () => {
    const s = await setup();
    const broken = ADVENTURE.replace("'Kulthos'", "'Kulthos");
    const outcome = await whileStoring(() => s.call('update_project', { title: 'Nuovo', status: 'complete' }), () => s.type(broken));
    expect(outcome.error?.code).toBe('invalid_front_matter');
    expect(await s.text()).toBe(broken);
    expect(await s.meta()).toMatchObject({ title: TITLE, status: 'draft' });
    expect(await s.snapshots()).toEqual([]);
  });
});

// The desktop app edits offline (D11): what it typed merges on reconnect.
describe('text typed offline', () => {
  async function offline(typeIn: (text: Y.Text) => void, name: string, args: (s: Awaited<ReturnType<typeof setup>>) => Promise<Record<string, unknown>>) {
    const s = await setup();
    const url = await listen(s.app);
    const client = connect(url, s.id, { token: s.session });
    await synced(client);
    client.destroy();
    client.doc.transact(() => typeIn(client.doc.getText('document')));
    await s.value(name, await args(s));
    const written = await s.text();
    const back = connect(url, s.id, { token: s.session, doc: client.doc });
    await synced(back);
    const server = () => readDocument(s.app.sync.liveDocument(s.id)!);
    await waitFor(() => server() === readDocument(client.doc) && server() !== written, 'the merge');
    return { written, merged: server() };
  }
  const after = (passage: string, typed: string) => (text: Y.Text) => {
    const at = text.toString().indexOf(passage);
    expect(at).toBeGreaterThan(-1);
    text.insert(at + passage.length, typed);
  };

  it.each([
    [
      'replace_sections',
      'Il mare è nero.',
      async (s: Awaited<ReturnType<typeof setup>>) => ({
        sections: [await s.section('S3', scene('S3', 'Cripta', 'Chiusa.')), await s.section('Orologio', '## Orologio\n\nAlba.')],
      }),
    ],
    ['move_section', 'Il mare è nero.', async () => ({ target: 'Orologio', after: 'Indizi' })],
    ['move_section', 'Il mare è nero.', async () => ({ target: 'Indizi', before: 'Orologio' })],
    ['update_project', 'Prima scossa a mezzanotte.', async () => ({ title: 'Nuovo', frontMatter: { licenza: 'CC0-1.0', autore: null } })],
  ])('stays where it was typed, outside what %s writes', async (name, passage, args) => {
    const { written, merged } = await offline(after(passage, ' Scritto offline.'), name, args);
    expect(written.split(passage)).toHaveLength(2);
    expect(merged).toBe(written.replace(passage, `${passage} Scritto offline.`));
  });

  it.each([
    ['move_section', async () => ({ target: 'Orologio', after: 'Indizi' })],
    [
      'replace_sections',
      async (s: Awaited<ReturnType<typeof setup>>) => ({
        sections: [await s.section('S1', scene('S1', 'A', 'a')), await s.section('Orologio', '## Orologio\n\nAlba.')],
      }),
    ],
  ])('is kept when it was typed inside what %s changes', async (name, args) => {
    const { merged } = await offline(after('Prima scossa', ' OFFLINE'), name, args);
    expect(merged).toContain('OFFLINE');
  });
});

describe('occurrences', () => {
  const naive = (text: string, part: string) => {
    const at = [...text].flatMap((_, i) => (text.startsWith(part, i) ? [i] : []));
    return { count: at.length, first: at[0] ?? -1 };
  };

  it('counts every place, overlapping ones too, as a plain search does', () => {
    expect(occurrences('aaaa', 'aa')).toEqual({ count: 3, first: 0 });
    let seed = 7;
    const letters = (n: number) => Array.from({ length: n }, () => 'ab'[(seed = (seed * 1103515245 + 12345) % 2147483648) >> 16 & 1]).join('');
    for (let i = 0; i < 500; i++) {
      const [text, part] = [letters(30), letters(1 + (i % 6))];
      expect(occurrences(text, part), `${part} in ${text}`).toEqual(naive(text, part));
    }
  });

  it('takes linear time on a text that repeats itself', () => {
    const started = performance.now();
    expect(occurrences('a'.repeat(100_000), 'a'.repeat(50_000)).count).toBe(50_001);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('edit_section', () => {
  it('changes one line of a scene, and Undo puts it back', async () => {
    const s = await setup();
    const answer = await s.value('edit_section', { target: 's2', oldText: 'Il mare è nero.', newText: 'Il mare è rosso.' });
    const after = scene('S2', 'Il molo', 'Il mare è rosso.');
    expect(answer).toMatchObject({ target: 'S2', title: 'Il molo', hash: textHash(after), errors: answer.errorsBefore });
    expect(answer.problems.length).toBeGreaterThan(0);
    expect(await s.text()).toBe(ADVENTURE.replace('Il mare è nero.', 'Il mare è rosso.'));
    expect((await s.value('read_document', { target: 'S2' })).hash).toBe(answer.hash);
    expect(await s.snapshots()).toEqual([
      { id: answer.snapshotId, label: 'S2 · Il molo', text: ADVENTURE, tool: 'edit_section', target: 'S2' },
    ]);
    expect((await s.history(answer.snapshotId, 'undo')).statusCode).toBe(200);
    expect(await s.text()).toBe(ADVENTURE);
  });

  it('deletes a passage at the end without its blank lines, and reports the problem it makes', async () => {
    const s = await setup();
    const answer = await s.value('edit_section', { target: 'S1', oldText: '**Luogo e momento:** il porto, alba.', newText: '' });
    expect(answer.errors).toBe(answer.errorsBefore + 1);
    expect(await s.text()).toBe(ADVENTURE.replace('> La casa trema.\n\n**Luogo e momento:** il porto, alba.', '> La casa trema.'));
  });

  it('refuses a passage not there, there twice or overlapping itself, and changes nothing', async () => {
    const text = ADVENTURE.replace('Prima scossa a mezzanotte.', 'Prima scossa. Seconda scossa. ananas ana');
    const s = await setup({ text });
    const code = async (oldText: string, newText = 'x', target = 'Orologio') =>
      (await s.call('edit_section', { target, oldText, newText })).error;
    expect(await code('Il mare è nero.')).toMatchObject({ code: 'text_not_found', field: 'oldText' });
    expect(await code('prima scossa')).toMatchObject({ code: 'text_not_found' });
    expect(await code('scossa.')).toMatchObject({ code: 'text_not_unique', details: { count: 2 } });
    expect(await code('ana')).toMatchObject({ code: 'text_not_unique', details: { count: 3 } });
    expect((await code('ana'))!.message).toContain('3 times');
    expect((await code('Prima', 'Prima'))!.code).toBe('no_changes');
    // Only the trailing blanks a target never has.
    expect((await code('ananas ana', 'ananas ana\n\n'))!.code).toBe('no_changes');
    expect((await code('x', 'y', 'S9'))!.code).toBe('unknown_target');
    await s.untouched();
  });

  it.each([
    ['another scene id', '### S1.', '### S7.'],
    ['another level', '### S1.', '## S1.'],
    ['a second scene inside', '> La casa trema.', '> La casa trema.\n\n### S9. Altra'],
  ])('refuses %s as invalid_markdown', async (_name, oldText, newText) => {
    const s = await setup();
    const outcome = await s.call('edit_section', { target: 'S1', oldText, newText });
    expect(outcome.error).toMatchObject({ code: 'invalid_markdown', field: 'newText' });
    await s.untouched();
  });

  it('edits a campaign, unchecked', async () => {
    const s = await setup({ category: 'campaign' });
    const answer = await s.value('edit_section', { target: 'Il faro', oldText: 'Spento.', newText: 'Acceso.' });
    expect(answer).toMatchObject({ errors: null, problems: [] });
    expect(await s.text()).toBe(CAMPAIGN.replace('Spento.', 'Acceso.'));
  });
});

describe('replace_sections', () => {
  it('writes three targets with one snapshot, whatever their order', async () => {
    const s = await setup();
    const texts = {
      S3: scene('S3', 'La cripta', 'La cripta è chiusa, e nessuno ha la chiave.'),
      Orologio: '## Orologio\n\nAlba.',
      S1: scene('S1', 'La casa', 'La casa cede.'),
    };
    const sections = [];
    for (const [target, markdown] of Object.entries(texts)) sections.push(await s.section(target, `${markdown}\n\n`));
    const answer = await s.value('replace_sections', { sections });
    expect(await s.text()).toBe(
      ADVENTURE.replace(scene('S3', 'La cripta', 'La cripta è aperta.'), texts.S3)
        .replace('## Orologio\n\nPrima scossa a mezzanotte.', texts.Orologio)
        .replace(scene('S1', 'La casa che cede', 'La casa trema.'), texts.S1),
    );
    expect(answer).toMatchObject({ errors: answer.errorsBefore, warnings: answer.warningsBefore });
    expect(answer.sections.map((x: { target: string; title: string; hash: string }) => [x.target, x.title, x.hash])).toEqual([
      ['S3', 'La cripta', textHash(texts.S3)],
      ['Orologio', 'Orologio', textHash(texts.Orologio)],
      ['S1', 'La casa', textHash(texts.S1)],
    ]);
    // Each target's own problems, by line.
    const lines = (await s.text()).split('\n');
    const [third, , first] = answer.sections as { problems: { line: number }[] }[];
    for (const [item, heading, end] of [[first!, '### S1.', '### S2.'], [third!, '### S3.', '## Indizi']] as const) {
      expect(item.problems.length).toBeGreaterThan(0);
      for (const { line } of item.problems) {
        expect(line).toBeGreaterThan(lines.findIndex((l) => l.startsWith(heading)));
        expect(line).toBeLessThanOrEqual(lines.findIndex((l) => l.startsWith(end)));
      }
    }
    expect(await s.snapshots()).toEqual([
      { id: answer.snapshotId, label: '3 sections: Orologio, S1, S3', text: ADVENTURE, tool: 'replace_sections', target: null },
    ]);
    expect((await s.history(answer.snapshotId, 'restore')).statusCode).toBe(200);
    expect(await s.text()).toBe(ADVENTURE);
  });

  it('changes nothing when the last hash is stale, and names the target', async () => {
    const s = await setup();
    const sections = [
      await s.section('S1', scene('S1', 'A', 'a')),
      await s.section('S2', scene('S2', 'B', 'b')),
      await s.section('S3', scene('S3', 'C', 'c')),
    ];
    const typed = ADVENTURE.replace('La cripta è aperta.', 'La cripta è murata.');
    await s.type(typed);
    const { error } = await s.call('replace_sections', { sections });
    expect(error).toMatchObject({ code: 'changed_since_read', field: 'sections[2]' });
    expect(error!.message).toContain('S3');
    expect(await s.text()).toBe(typed);
    expect(await s.snapshots()).toEqual([]);
  });

  it('refuses overlapping targets, an unknown one and a broken text, and changes nothing', async () => {
    const block = '### Pregenerati\n\n#### Ada Rossi\n\nAllieva.\n\n#### Bruno Valli\n\nFratello.';
    const s = await setup({ text: ADVENTURE.replace('## Indizi', `## Schede\n\n${block}\n\n## Indizi`) });
    const ada = await s.section('Ada Rossi', '#### Ada Rossi\n\nX.');
    const s1 = await s.section('S1', scene('S1', 'A', 'a'));
    const refusal = async (...sections: unknown[]) => (await s.call('replace_sections', { sections })).error;
    const overlap = await refusal(ada, s1, await s.section('Pregenerati', block));
    expect(overlap).toMatchObject({ code: 'overlapping_targets', details: { targets: ['Pregenerati', 'Ada Rossi'] } });
    expect((await refusal(s1, s1))!.code).toBe('overlapping_targets');
    expect((await refusal(s1, await s.section('Scene', '## Scene')))!.code).toBe('overlapping_targets');
    expect(await refusal(s1, { ...ada, target: 'Dina' })).toMatchObject({ code: 'unknown_target', field: 'sections[1].target' });
    const broken = await refusal(ada, { ...s1, markdown: '### S4. A' });
    expect(broken).toMatchObject({ code: 'invalid_markdown', field: 'sections[1].markdown' });
    expect(broken!.message).toContain('«S1»');
    // Well formed at its start, but an open fence swallows what follows.
    expect((await refusal(ada, { ...s1, markdown: `${s1.markdown}\n\n\`\`\`\naperto` }))!.code).toBe('invalid_markdown');
    await s.untouched();
  });

  it('takes 1 to 20 targets and 200,000 characters together', async () => {
    const s = await setup();
    const item = (target: string, length: number) => ({ target, markdown: 'x'.repeat(length), hash: '0'.repeat(64) });
    const refused = async (sections: unknown[]) => {
      const outcome = await s.call('replace_sections', { sections });
      expect(outcome.isError).toBe(true);
      // Refused by the schema, before any tool code.
      expect(outcome.error).toBeUndefined();
      return outcome.text + (outcome.rpcError?.message ?? '');
    };
    await refused([]);
    await refused(Array(21).fill(item('S1', 1)));
    expect(await refused([item('S1', 100_000), item('S2', 100_000), item('S3', 1)])).toContain('200000');
    await s.untouched();
  });

  it('replaces headings of a campaign, and cuts a long label', async () => {
    const names = Array.from({ length: 12 }, (_, i) => `Un luogo dal nome piuttosto lungo ${i + 1}`);
    const s = await setup({ category: 'campaign', text: names.map((n) => `## ${n}\n\nVecchio.\n`).join('\n') });
    const sections = [];
    for (const name of names) sections.push(await s.section(name, `## ${name}\n\nNuovo.`));
    const answer = await s.value('replace_sections', { sections });
    expect(answer).toMatchObject({ errors: null, warningsBefore: null });
    expect(await s.text()).toBe(names.map((n) => `## ${n}\n\nNuovo.\n`).join('\n'));
    const { label } = (await s.snapshots())[0]!;
    expect(label).toHaveLength(LABEL_MAX);
    expect(label.startsWith('12 sections: Un luogo')).toBe(true);
  });
});

describe('move_section', () => {
  const OROLOGIO = '## Orologio\n\nPrima scossa a mezzanotte.';
  const SCENE = ['## Scene', scene('S1', 'La casa che cede', 'La casa trema.'), scene('S2', 'Il molo', 'Il mare è nero.'), scene('S3', 'La cripta', 'La cripta è aperta.')].join('\n\n');
  const INDIZI = '## Indizi\n\nIl quaderno di Neri.';
  const doc = (...blocks: string[]) => `${FRONT}\n${blocks.join('\n\n')}\n`;
  const read = (text: string) =>
    targetsOf(text, templates.avventura)
      .map((t) => `${t.kind} ${t.target}: ${text.slice(t.from, t.to)}`)
      .sort();

  it.each([
    ['before another', { target: 'Indizi', before: 'Scene' }, [OROLOGIO, INDIZI, SCENE]],
    ['after another', { target: 'Orologio', after: 'Scene' }, [SCENE, OROLOGIO, INDIZI]],
    ['to the first place', { target: 'indizi', before: 'Orologio' }, [INDIZI, OROLOGIO, SCENE]],
    ['to the last place', { target: 'Orologio', after: 'Indizi' }, [SCENE, INDIZI, OROLOGIO]],
  ])('moves a section %s, with every target’s text unchanged', async (_name, args, blocks) => {
    const s = await setup();
    expect(doc(OROLOGIO, SCENE, INDIZI)).toBe(ADVENTURE);
    const answer = await s.value('move_section', args);
    const text = await s.text();
    expect(text).toBe(doc(...blocks));
    expect(read(text)).toEqual(read(ADVENTURE));
    const title = args.target === 'indizi' ? 'Indizi' : args.target;
    expect(answer).toMatchObject({ target: title, title, hash: (await s.value('read_document', { target: title })).hash });
    expect(await s.snapshots()).toEqual([
      { id: answer.snapshotId, label: `Moved ${title}`, text: ADVENTURE, tool: 'move_section', target: null },
    ]);
  });

  it('reports a section out of the template’s order, wherever the problem stands, and none once it is back', async () => {
    const s = await setup();
    const answer = await s.value('move_section', { target: 'Indizi', before: 'Scene' });
    expect(answer.errors).toBe(answer.errorsBefore + 1);
    // The problem is on «Scene», which did not move.
    const line = (await s.text()).split('\n').indexOf('## Scene') + 1;
    expect(answer.problems).toContainEqual(expect.objectContaining({ code: 'section.order', severity: 'error', line }));
    const back = await s.value('move_section', { target: 'Indizi', after: 'Scene' });
    expect(back.problems.map((p: { code: string }) => p.code)).not.toContain('section.order');
    expect(back.errors).toBe(answer.errorsBefore);
    expect(await s.text()).toBe(ADVENTURE);
  });

  it('reports a synopsis that is not first any more', async () => {
    const own = '## Note mie\n\nUna nota.';
    const synopsis = '## La vicenda in breve\n\nTutto trema.';
    const s = await setup({ text: doc(synopsis, own, OROLOGIO) });
    const answer = await s.value('move_section', { target: 'Note mie', before: 'La vicenda in breve' });
    expect(await s.text()).toBe(doc(own, synopsis, OROLOGIO));
    expect(answer.problems.map((p: { code: string }) => p.code)).toContain('section.synopsis.first');
  });

  it('keeps CRLF, the gaps it does not touch, the end of the document and the spaces that end a line', async () => {
    const s = await setup({ text: '## A  \r\nuno  \r\n\r\n\r\n\r\n## B\r\ndue\r\n## C\r\n\r\ntre' });
    await s.value('move_section', { target: 'C', before: 'A' });
    expect(await s.text()).toBe('## C\r\n\r\ntre\r\n\r\n## A  \r\nuno  \r\n\r\n\r\n\r\n## B\r\ndue');
  });

  it('answers no_changes where the section already is', async () => {
    const s = await setup();
    for (const args of [
      { target: 'Orologio', before: 'Scene' },
      { target: 'Indizi', after: 'Scene' },
      { target: 'Scene', before: 'Scene' },
      { target: 'Scene', after: 'scene' },
    ]) {
      expect((await s.call('move_section', args)).error?.code, JSON.stringify(args)).toBe('no_changes');
    }
    await s.untouched();
  });

  it('refuses a scene, a sheet and a character, on either side, and neither or both of before and after', async () => {
    const s = await setup({
      text: ADVENTURE.replace('## Indizi', '## Schede\n\n### Donato\n\n- **Tipo:** PNG\n\n### Pregenerati\n\n#### Ada Rossi\n\nAllieva.\n\n## Indizi'),
    });
    for (const name of ['S1', 'Donato', 'Pregenerati', 'Ada Rossi']) {
      expect((await s.call('move_section', { target: name, before: 'Orologio' })).error).toMatchObject({ code: 'not_movable', field: 'target' });
      expect((await s.call('move_section', { target: 'Orologio', after: name })).error).toMatchObject({ code: 'not_movable', field: 'after' });
    }
    expect((await s.call('move_section', { target: 'Orologio' })).error?.code).toBe('invalid_input');
    expect((await s.call('move_section', { target: 'Orologio', before: 'Scene', after: 'Indizi' })).error?.code).toBe('invalid_input');
    expect((await s.call('move_section', { target: 'Orologio', after: 'Boh' })).error?.code).toBe('unknown_target');
    await s.untouched();
  });

  it('refuses a section whose open fence would swallow the next one', async () => {
    const s = await setup({ text: `${ADVENTURE}\n\`\`\`\naperto\n` });
    expect((await s.call('move_section', { target: 'Indizi', before: 'Scene' })).error).toMatchObject({ code: 'invalid_markdown', field: 'target' });
    await s.untouched();
  });

  it('moves a campaign’s heading next to one of the same level, with what is under it', async () => {
    const s = await setup({ category: 'campaign' });
    const answer = await s.value('move_section', { target: 'Fazioni', before: 'Luoghi' });
    expect(answer).toMatchObject({ target: 'Fazioni', errors: null, problems: [] });
    const [luoghi, fazioni] = [CAMPAIGN.slice(CAMPAIGN.indexOf('## Luoghi'), CAMPAIGN.indexOf('\n\n## Fazioni')), '## Fazioni\n\nI Neri.'];
    expect(await s.text()).toBe(`# La campagna\n\n${fazioni}\n\n${luoghi}\n`);
    await s.value('move_section', { target: 'La cala', before: 'Il faro' });
    expect(await s.text()).toBe(
      `# La campagna\n\n${fazioni}\n\n## Luoghi\n\nIl porto.\n\n### La cala\n\nNascosta.\n\n### Il faro\n\nSpento.\n`,
    );
    expect((await s.call('move_section', { target: 'La cala', after: 'Fazioni' })).error).toMatchObject({ code: 'not_movable', field: 'after' });
  });

  it('moves a ### heading of a campaign under another ##', async () => {
    const s = await setup({ category: 'campaign', text: '## A\n\n### Uno\n\n1\n\n### Due\n\n2\n\n## B\n\n### Tre\n\n3\n' });
    await s.value('move_section', { target: 'Uno', after: 'Tre' });
    expect(await s.text()).toBe('## A\n\n### Due\n\n2\n\n## B\n\n### Tre\n\n3\n\n### Uno\n\n1\n');
  });
});

describe('the four tools in the list', () => {
  it('says which write, which destroy and which can be repeated', async () => {
    const s = await setup();
    const tools = await s.tools();
    const hints = (name: string) => {
      const a = tools.find((t) => t.name === name)!.annotations!;
      return [a.readOnlyHint, a.idempotentHint, a.destructiveHint, a.openWorldHint];
    };
    expect(hints('update_project')).toEqual([false, true, false, false]);
    expect(hints('edit_section')).toEqual([false, false, false, false]);
    expect(hints('replace_sections')).toEqual([false, false, true, false]);
    expect(hints('move_section')).toEqual([false, false, false, false]);
  });
});
