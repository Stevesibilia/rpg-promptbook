import type { FastifyInstance } from 'fastify';
import { readDocument } from 'promptbook-project';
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
