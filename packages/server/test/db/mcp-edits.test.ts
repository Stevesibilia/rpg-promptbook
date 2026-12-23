import type { FastifyInstance } from 'fastify';
import { templates } from 'promptbook-format';
import { readDocument, readMeta } from 'promptbook-project';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setDocumentText, withLiveDocument } from '../../src/live.js';
import { check } from '../../src/mcp/edits.js';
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
