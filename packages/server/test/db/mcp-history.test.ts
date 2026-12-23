import type { FastifyInstance } from 'fastify';
import { addLogEntry, readDocument, readLog } from 'promptbook-project';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setDocumentText, withLiveDocument } from '../../src/live.js';
import { db, ORIGIN, signedIn, startApp, steve } from './helpers.js';
import { mcpCallTool } from './mcp-helpers.js';
import { connect as connectClient, cookie } from './oauth-helpers.js';
import { connect, destroyClients, listen, synced, waitFor } from './sync-helpers.js';

// The history tools (claude-history-tools): snapshots, brainstorm
// corrections and the bin.

const ORIGINAL = ['## Orologio', '', 'Prima scossa a mezzanotte.', '', '## Indizi', '', 'Il quaderno.', ''].join('\n');
const EDITED = ORIGINAL.replace('mezzanotte', 'mezzogiorno');
const EDITED_TWICE = EDITED.replace('Il quaderno.', 'La chiave.');

afterEach(destroyClients);

async function setup() {
  const user = await steve();
  const app = await startApp();
  const session = await signedIn(app);
  const headers = { ...cookie(session), origin: ORIGIN };
  const newProject = async (text: string, category = 'adventure', campaignId: string | null = null) => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { category, title: "L'Ancora di Sabaoth", campaignId },
    });
    const id = created.json().project.id as string;
    await withLiveDocument(app.sync, id, user.id, (doc) => setDocumentText(doc, text));
    return id;
  };
  const id = await newProject(ORIGINAL);
  const tokens = await connectClient(app, session, 'read_write');
  const call = (name: string, args: Record<string, unknown> = {}) => mcpCallTool(app, tokens.access_token, name, args);
  return { app, user, session, headers, id, call, newProject };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function storedDoc(id: string): Promise<Y.Doc> {
  const row = await db.queryOne<{ state: Buffer }>('select state from project_docs where project_id = $1', [id]);
  const doc = new Y.Doc();
  Y.applyUpdate(doc, row!.state);
  return doc;
}

const storedText = async (id: string) => readDocument(await storedDoc(id));

// One Claude edit of a section, which keeps a snapshot of the text before.
async function edit(s: Setup, target: string, from: string, to: string): Promise<void> {
  const read = (await s.call('read_document', { projectId: s.id, target })).value as { text: string; hash: string };
  const outcome = await s.call('replace_section', {
    projectId: s.id,
    target,
    markdown: read.text.replace(from, to),
    hash: read.hash,
  });
  expect(outcome.error).toBeUndefined();
}

async function twoEdits(s: Setup): Promise<void> {
  await edit(s, 'Orologio', 'mezzanotte', 'mezzogiorno');
  await edit(s, 'Indizi', 'Il quaderno.', 'La chiave.');
}

const list = async (s: Setup, args: Record<string, unknown> = {}) =>
  (await s.call('list_snapshots', { projectId: s.id, ...args })).value.snapshots as {
    id: string;
    kind: string;
    label: string;
    createdAt: string;
    text?: string;
  }[];

describe('snapshots', () => {
  it('lists them newest first without texts, by kind and limited', async () => {
    const s = await setup();
    await twoEdits(s);
    const all = await list(s);
    expect(all.map((r) => [r.kind, r.label])).toEqual([
      ['claude', 'Indizi'],
      ['claude', 'Orologio'],
    ]);
    expect(all[0]).not.toHaveProperty('text');
    expect((await list(s, { limit: 1 })).map((r) => r.id)).toEqual([all[0]!.id]);
    expect(await list(s, { kind: 'user' })).toEqual([]);
    await s.call('restore_snapshot', { projectId: s.id, snapshotId: all[1]!.id });
    expect((await list(s, { kind: 'restore' })).map((r) => r.kind)).toEqual(['restore']);
    expect(await list(s, { kind: 'claude' })).toHaveLength(2);
    expect((await s.call('list_snapshots', { projectId: s.id, limit: 51 })).isError).toBe(true);
  });

  it('restores one in an open editor, and takes the restore back with the answered id', async () => {
    const s = await setup();
    await twoEdits(s);
    const client = connect(await listen(s.app), s.id, { token: s.session });
    await synced(client);
    const oldest = (await list(s)).at(-1)!;
    const restored = (await s.call('restore_snapshot', { projectId: s.id, snapshotId: oldest.id })).value;
    expect(restored.restored).toEqual({ id: oldest.id, label: oldest.label, createdAt: oldest.createdAt });
    expect(restored.errors).toEqual(expect.any(Number));
    expect(restored.warnings).toEqual(expect.any(Number));
    await waitFor(() => readDocument(client.doc) === ORIGINAL, 'the restore');
    expect(await storedText(s.id)).toBe(ORIGINAL);
    const back = await s.call('restore_snapshot', { projectId: s.id, snapshotId: restored.snapshotId });
    expect(back.error).toBeUndefined();
    await waitFor(() => readDocument(client.doc) === EDITED_TWICE, 'the restore taken back');
    expect(await storedText(s.id)).toBe(EDITED_TWICE);
  });

  it('answers no error counts for a campaign', async () => {
    const s = await setup();
    const id = await s.newProject(ORIGINAL, 'campaign');
    const saved = await s.app.inject({
      method: 'POST',
      url: `/api/projects/${id}/snapshots`,
      headers: s.headers,
      payload: { label: 'prima' },
    });
    const outcome = await s.call('restore_snapshot', { projectId: id, snapshotId: saved.json().snapshot.id });
    expect(outcome.value).toMatchObject({ errors: null, warnings: null });
  });

  it('answers not_found for another project’s snapshot and for no UUID, and changes nothing', async () => {
    const s = await setup();
    await twoEdits(s);
    const other = await s.newProject(EDITED);
    const [snapshot] = await list(s);
    const before = await db.query('select id from snapshots order by id');
    for (const snapshotId of [snapshot!.id, 'not-an-id']) {
      const outcome = await s.call('restore_snapshot', { projectId: other, snapshotId });
      expect(outcome.error?.code, snapshotId).toBe('not_found');
    }
    expect(await storedText(other)).toBe(EDITED);
    expect(await db.query('select id from snapshots order by id')).toEqual(before);
  });
});

const entry = (title: string, rest: Record<string, unknown> = {}) => ({
  title,
  ideas: ['Un’idea'],
  decisions: ['Una scelta'],
  rejected: [{ idea: 'Un drago', why: 'fuori tono' }],
  questions: ['Chi paga?'],
  ...rest,
});

const add = async (s: Setup, title: string, rest: Record<string, unknown> = {}) =>
  (await s.call('add_brainstorm_entry', { projectId: s.id, ...entry(title, rest) })).value.entry as {
    id: string;
    at: string;
  };

const log = async (s: Setup) => readLog(await storedDoc(s.id));

describe('the brainstorm log', () => {
  it('puts an entry of an older day below the newer ones, at noon UTC', async () => {
    const s = await setup();
    await add(s, 'Dicembre', { date: '2026-12-01' });
    const older = await add(s, 'Ottobre', { date: '2026-10-04' });
    expect(older.at).toBe('2026-10-04T12:00:00.000Z');
    expect((await log(s)).map((e) => e.title)).toEqual(['Dicembre', 'Ottobre']);
  });

  it('corrects the fields sent and keeps the others, the date included', async () => {
    const s = await setup();
    const first = await add(s, 'Prima', { date: '2026-10-04' });
    const second = await add(s, 'Seconda', { date: '2026-10-05' });
    const [before] = (await log(s)).filter((e) => e.id === second.id);
    const changed = await s.call('update_brainstorm_entry', { projectId: s.id, entryId: second.id, ideas: [] });
    expect(changed.value.entry).toEqual({ ...before, ideas: [] });
    await s.call('update_brainstorm_entry', { projectId: s.id, entryId: second.id, date: '2026-10-03T23:30:00+02:00' });
    const after = await log(s);
    expect(after.map((e) => e.id)).toEqual([first.id, second.id]);
    expect(after[1]).toEqual({ ...before, ideas: [], at: '2026-10-03T21:30:00.000Z' });
  });

  it('refuses an entry the user wrote and an unknown id, and changes nothing', async () => {
    const s = await setup();
    const mine = await withLiveDocument(s.app.sync, s.id, s.user.id, (doc) =>
      addLogEntry(doc, { ...entry('Mia'), by: 'user' }),
    );
    const before = await log(s);
    const editedAt = () => db.queryOne('select edited_at from projects where id = $1', [s.id]);
    const edited = await editedAt();
    const theirs = await s.call('update_brainstorm_entry', { projectId: s.id, entryId: mine.id, title: 'Sua' });
    expect(theirs.error?.code).toBe('not_claudes_entry');
    const unknown = await s.call('update_brainstorm_entry', { projectId: s.id, entryId: 'gone', title: 'Sua' });
    expect(unknown.error?.code).toBe('not_found');
    expect(await log(s)).toEqual(before);
    expect(await editedAt()).toEqual(edited);
  });

  it('refuses a bad date, a future one and no field, and changes nothing', async () => {
    const s = await setup();
    const { id: entryId } = await add(s, 'Sera');
    const before = await log(s);
    const tomorrowAndMore = new Date(Date.now() + 2 * 86_400_000).toISOString();
    for (const date of ['ieri', '2026-02-30', '2026-10-04T12:00:00', tomorrowAndMore]) {
      const added = await s.call('add_brainstorm_entry', { projectId: s.id, ...entry('No', { date }) });
      expect(added.error?.code, date).toBe('invalid_input');
      const updated = await s.call('update_brainstorm_entry', { projectId: s.id, entryId, title: 'No', date });
      expect(updated.error?.code, date).toBe('invalid_input');
    }
    const empty = await s.call('update_brainstorm_entry', { projectId: s.id, entryId });
    expect(empty.error?.code).toBe('invalid_input');
    expect(await log(s)).toEqual(before);
  });
});

describe('the bin', () => {
  const listed = async (s: Setup) => ((await s.call('list_projects')).value as { id: string }[]).map((p) => p.id);
  const inBin = async (s: Setup) =>
    (await s.app.inject({ method: 'GET', url: '/api/projects?bin=1', headers: s.headers }))
      .json()
      .projects.map((p: { id: string }) => p.id);

  it('moves a project to the app’s bin, tells an open client, and the user restores it there', async () => {
    const s = await setup();
    const client = connect(await listen(s.app), s.id, { token: s.session });
    await synced(client);
    client.doc.getText('document').insert(0, 'Scritto ora. ');
    await waitFor(
      () => readDocument(s.app.sync.liveDocument(s.id)!).startsWith('Scritto ora. '),
      'the typing to arrive',
    );
    const outcome = await s.call('trash_project', { projectId: s.id });
    expect(outcome.value).toEqual({ id: s.id, title: "L'Ancora di Sabaoth", keptDays: 30 });
    await waitFor(() => client.stateless.includes(JSON.stringify({ type: 'deleted' })), 'the client to be told');
    await waitFor(() => s.app.sync.liveDocument(s.id) === null, 'the client to be disconnected');
    // The store that follows the disconnect does not bring the project back.
    expect(await storedText(s.id)).toContain('Scritto ora. ');
    expect(await listed(s)).toEqual([]);
    expect(await inBin(s)).toEqual([s.id]);
    expect((await s.call('trash_project', { projectId: s.id })).error?.code).toBe('not_found');
    const restored = await s.app.inject({ method: 'POST', url: `/api/projects/${s.id}/restore`, headers: s.headers });
    expect(restored.statusCode).toBe(200);
    expect(await listed(s)).toEqual([s.id]);
  });

  it('keeps a campaign’s adventure when the campaign goes to the bin', async () => {
    const s = await setup();
    const campaign = await s.newProject(ORIGINAL, 'campaign');
    const adventure = await s.newProject(ORIGINAL, 'adventure', campaign);
    expect((await s.call('trash_project', { projectId: campaign })).error).toBeUndefined();
    expect((await listed(s)).sort()).toEqual([s.id, adventure].sort());
    expect((await s.call('get_project', { projectId: adventure })).value.campaign).toBeNull();
  });
});
