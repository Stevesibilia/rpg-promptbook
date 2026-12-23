import type { FastifyInstance } from 'fastify';
import { templates } from 'promptbook-format';
import { readDocument, readMeta } from 'promptbook-project';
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
