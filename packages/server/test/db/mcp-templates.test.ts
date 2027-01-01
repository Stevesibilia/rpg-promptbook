import type { FastifyInstance } from 'fastify';
import { parseAdventure, templates, type AdventureTemplate, type TemplateInput } from 'promptbook-format';
import { defaultSettings, readDocument, readMeta } from 'promptbook-project';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { db, ORIGIN, signedIn, startApp, steve } from './helpers.js';
import { mcpCallTool, mcpListTools } from './mcp-helpers.js';
import { connect } from './oauth-helpers.js';

// The connector's template tools (template-connector design decisions 1 to
// 8), called as Claude calls them, the app's REST routes alongside.

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Body = TemplateInput & { kind: 'adventure' };

async function setup(scope: 'read' | 'read_write' = 'read_write') {
  await steve();
  const app: FastifyInstance = await startApp();
  const session = await signedIn(app);
  const tokens = await connect(app, session, scope);
  const rest = (method: Method, url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: { cookie: `pb_session=${session}`, origin: ORIGIN },
      ...(payload !== undefined ? { payload: payload as object } : {}),
    });
  const call = (name: string, args: Record<string, unknown> = {}) => mcpCallTool(app, tokens.access_token, name, args);
  const list = () => mcpListTools(app, tokens.access_token);
  // A tool that must succeed: its answer.
  const value = async (name: string, args: Record<string, unknown> = {}) => {
    const outcome = await call(name, args);
    if (outcome.isError) throw new Error(`${name} failed: ${JSON.stringify(outcome.error ?? outcome.rpcError)}`);
    return outcome.value;
  };
  return { app, session, rest, call, value, list };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const errorOf = async (s: Setup, name: string, args: Record<string, unknown>) => (await s.call(name, args)).error;

async function storedDoc(id: string): Promise<Y.Doc> {
  const row = await db.queryOne<{ state: Buffer }>('select state from project_docs where project_id = $1', [id]);
  const doc = new Y.Doc();
  Y.applyUpdate(doc, row!.state);
  return doc;
}

const rows = (id: string) =>
  db.query<{ version: number; note: string }>('select version, note from document_templates where id = $1 order by version', [id]);

const copyOf = (body: AdventureTemplate) => JSON.parse(JSON.stringify(body)) as Body;

// «Avventura Kulthos» v2: «Inizio forte» renamed «Apertura», «Atmosfera»
// added after «Verità del mondo».
function kulthosV2(v1: AdventureTemplate): Body {
  const body = copyOf(v1);
  body.sections.find((s) => s.role === 'strongStart')!.name = 'Apertura';
  const truths = body.sections.findIndex((s) => s.role === 'truths');
  body.sections.splice(truths + 1, 0, { name: 'Atmosfera', requirement: 'optional' });
  return body;
}

async function kulthos(s: Setup) {
  const copy = await s.value('duplicate_template', { from: { id: 'avventura' }, name: 'Avventura Kulthos' });
  const read = await s.value('get_template', { templateId: copy.id });
  return { id: copy.id as string, v1: read.template as AdventureTemplate };
}

async function createProject(s: Setup, body: Record<string, unknown>) {
  const response = await s.rest('POST', '/api/projects', body);
  if (response.statusCode !== 201) throw new Error(`Create failed: ${response.statusCode} ${response.body}`);
  return response.json().project.id as string;
}

describe('the template tools in the list', () => {
  it('lists two read tools, four write tools and one destructive write tool', async () => {
    const s = await setup();
    const tools = await s.list();
    const hints = (name: string) => {
      const a = tools.find((t) => t.name === name)!.annotations!;
      return [a.readOnlyHint, a.idempotentHint, a.destructiveHint, a.openWorldHint];
    };
    expect(hints('list_templates')).toEqual([true, true, false, false]);
    expect(hints('get_template')).toEqual([true, true, false, false]);
    expect(hints('duplicate_template')).toEqual([false, false, false, false]);
    expect(hints('save_template_version')).toEqual([false, false, false, false]);
    expect(hints('patch_template')).toEqual([false, false, false, false]);
    expect(hints('delete_template')).toEqual([false, true, true, false]);
    expect(hints('update_project_template')).toEqual([false, true, false, false]);
    expect(tools.find((t) => t.name === 'create_project')!.inputSchema?.properties).toHaveProperty('template');
  });
});

describe('reading templates', () => {
  it('lists the built-ins first, then the account’s by name at their latest version, with default, versions and use', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1), note: 'apertura' });
    const zeta = await s.value('duplicate_template', { from: { id: 'campagna' }, name: 'Zeta' });
    await s.rest('PUT', '/api/settings', { ...defaultSettings(), defaultTemplates: { adventure: id, campaign: 'campagna' } });
    await createProject(s, { category: 'one-shot', title: 'Prova', template: { id, version: 1 } });
    const bin = await createProject(s, { category: 'adventure', title: 'Cestino', template: { id, version: 2 } });
    await s.rest('DELETE', `/api/projects/${bin}`);

    const { templates: listed } = await s.value('list_templates');
    expect(listed.map((t: { name: string }) => t.name)).toEqual([
      'Avventura',
      'Open world Not the End',
      'Avventura Not the End',
      'Campagna',
      'Avventura Kulthos',
      'Zeta',
    ]);
    const [avventura, openWorld, avventuraNte, campagna, mine, last] = listed;
    expect(avventura).toEqual({
      id: 'avventura',
      name: 'Avventura',
      kind: 'adventure',
      system: null,
      version: 1,
      builtin: true,
      copiedFrom: null,
      default: false,
      projects: 0,
      versions: [{ version: 1, note: '', createdAt: null }],
    });
    expect(openWorld).toMatchObject({ id: 'open-world-nte', system: 'Not the End', version: 1, builtin: true, default: false });
    expect(avventuraNte).toMatchObject({ id: 'avventura-nte', system: 'Not the End', version: 1, builtin: true, default: false });
    expect(campagna).toMatchObject({ id: 'campagna', system: null, builtin: true, default: true });
    expect(mine).toMatchObject({
      id,
      kind: 'adventure',
      system: null,
      version: 2,
      builtin: false,
      copiedFrom: 'Avventura',
      default: true,
      projects: 2,
      versions: [
        { version: 1, note: '' },
        { version: 2, note: 'via Claude: apertura' },
      ],
    });
    expect(last).toMatchObject({ id: zeta.id, system: null, kind: 'campaign', default: false, projects: 0 });
    const { templates: campaigns } = await s.value('list_templates', { kind: 'campaign' });
    expect(campaigns.map((t: { name: string }) => t.name)).toEqual(['Campagna', 'Zeta']);
  });

  it.each(['open-world-nte', 'avventura-nte'])('marks a built-in as the default, and creates a project from it: %s', async (id) => {
    const s = await setup();
    const defaults = async () => {
      const { templates: listed } = await s.value('list_templates');
      return listed.filter((t: { default: boolean }) => t.default).map((t: { id: string }) => t.id);
    };
    await s.rest('PUT', '/api/settings', { ...defaultSettings(), defaultTemplates: { adventure: id, campaign: 'campagna' } });
    expect(await defaults()).toEqual([id, 'campagna']);
    const { id: projectId } = await s.value('create_project', { category: 'one-shot', title: 'Prova' });
    const doc = await storedDoc(projectId);
    expect(readMeta(doc)).toMatchObject({ template: { id, version: 1 }, system: 'Not the End' });
    expect(readDocument(doc)).toContain('1. Prima sfida\n');

    // An id of the other kind, and one nobody holds, read as the kind's own.
    await s.rest('PUT', '/api/settings', { ...defaultSettings(), defaultTemplates: { adventure: 'campagna', campaign: id } });
    expect(await defaults()).toEqual(['avventura', 'campagna']);
    await s.rest('PUT', '/api/settings', { ...defaultSettings(), defaultTemplates: { adventure: 'saga', campaign: 't-0000000000' } });
    expect(await defaults()).toEqual(['avventura', 'campagna']);
  });

  it('numbers a new scene and a new challenge apart on «Avventura Not the End»', async () => {
    const s = await setup();
    const { id: projectId } = await s.value('create_project', {
      category: 'adventure',
      title: 'Prova',
      template: { id: 'avventura-nte' },
    });
    await s.value('add_challenge', { projectId, title: 'Il cavo', markdown: '**Dove:** S1.' });
    await s.value('add_scene', { projectId, title: 'La riva', markdown: '**In gioco:** tutto.' });
    const text = readDocument(await storedDoc(projectId));
    const { model } = parseAdventure(text, { template: templates.avventuraNte });
    expect(model.scenes.map((u) => [u.id, u.title])).toEqual([['S1', 'Prima scena'], ['S2', 'La riva']]);
    expect(model.challenges.map((u) => [u.id, u.title])).toEqual([['SF1', 'Prima sfida'], ['SF2', 'Il cavo']]);
  });

  it('keeps the challenge settings in a copy of «Open world Not the End» through a save', async () => {
    const s = await setup();
    const copy = await s.value('duplicate_template', { from: { id: 'open-world-nte' }, name: 'Mio open world' });
    const { template: v1 } = await s.value('get_template', { templateId: copy.id });
    const body = copyOf(v1 as AdventureTemplate);
    body.sections.find((t) => t.name === 'Come può finire')!.name = 'Finali';
    await s.value('save_template_version', { templateId: copy.id, baseVersion: 1, body });
    const { version, template: v2 } = await s.value('get_template', { templateId: copy.id });
    expect(version).toBe(2);
    const bare = (fields: AdventureTemplate['challengeFields']) => fields!.map(({ uid: _uid, ...f }) => f);
    const { ids, units, challengeFields, system } = templates.openWorldNte;
    expect(v2).toMatchObject({ ids, units, system, copiedFrom: 'Open world Not the End' });
    expect(bare(v2.challengeFields)).toEqual(challengeFields);
    expect(v2.sections.map((t: { role?: string }) => t.role)).toEqual(templates.openWorldNte.sections.map((t) => t.role));
  });

  it('reads a template at its latest version or the one asked for, built-ins included, and names an unknown one', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1) });
    await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });

    const latest = await s.value('get_template', { templateId: id });
    expect(latest).toMatchObject({ id, version: 2, latestVersion: 2, builtin: false, note: 'via Claude', projects: 0 });
    expect(latest.template.sections.find((x: { role?: string }) => x.role === 'strongStart').name).toBe('Apertura');
    const first = await s.value('get_template', { templateId: id, version: 1 });
    expect(first).toMatchObject({ version: 1, latestVersion: 2, projects: 1 });
    expect(first.template).toEqual(v1);
    const builtin = await s.value('get_template', { templateId: 'avventura' });
    expect(builtin).toMatchObject({ id: 'avventura', version: 1, latestVersion: 1, builtin: true, note: '', createdAt: null });
    expect(builtin.template).toEqual(JSON.parse(JSON.stringify(templates.avventura)));

    for (const args of [{ templateId: id, version: 3 }, { templateId: 'avventura', version: 2 }, { templateId: 't-0000000000' }]) {
      expect(await errorOf(s, 'get_template', args)).toMatchObject({
        code: 'not_found',
        message: 'No template with that id and version. list_templates shows yours.',
      });
    }
  });
});

describe('a built-in in two versions', () => {
  it('lists «Campagna» once at v2 with both versions, reads either, copies and creates on v2, keeps a project on v1', async () => {
    const s = await setup();
    const { templates: listed } = await s.value('list_templates', { kind: 'campaign' });
    expect(listed).toEqual([
      {
        id: 'campagna',
        name: 'Campagna',
        kind: 'campaign',
        system: null,
        version: 2,
        builtin: true,
        copiedFrom: null,
        default: true,
        projects: 0,
        versions: [
          { version: 1, note: '', createdAt: null },
          { version: 2, note: '', createdAt: null },
        ],
      },
    ]);

    const latest = await s.value('get_template', { templateId: 'campagna' });
    expect(latest).toMatchObject({ id: 'campagna', version: 2, latestVersion: 2, builtin: true });
    expect(latest.template).toEqual(JSON.parse(JSON.stringify(templates.campagnaV2)));
    const first = await s.value('get_template', { templateId: 'campagna', version: 1 });
    expect(first).toMatchObject({ id: 'campagna', version: 1, latestVersion: 2, builtin: true });
    expect(first.template).toEqual(JSON.parse(JSON.stringify(templates.campagna)));
    expect(await errorOf(s, 'get_template', { templateId: 'campagna', version: 3 })).toMatchObject({ code: 'not_found' });

    const copy = await s.value('duplicate_template', { from: { id: 'campagna' }, name: 'Campagna mia' });
    const copied = (await s.value('get_template', { templateId: copy.id })).template;
    expect(copied.sections.map((x: { name: string }) => x.name)).toEqual(templates.campagnaV2.sections.map((x) => x.name));
    const old = await s.value('duplicate_template', { from: { id: 'campagna', version: 1 }, name: 'Campagna vecchia' });
    const oldBody = (await s.value('get_template', { templateId: old.id })).template;
    expect(oldBody.sections.map((x: { name: string }) => x.name)).toEqual(templates.campagna.sections.map((x) => x.name));

    const created = await s.value('create_project', { title: 'Nuova', category: 'campaign' });
    expect(readMeta(await storedDoc(created.id)).template).toEqual({ id: 'campagna', version: 2 });
    const pinned = await s.value('create_project', { title: 'Vecchia', category: 'campaign', template: { id: 'campagna', version: 1 } });
    expect(readMeta(await storedDoc(pinned.id)).template).toEqual({ id: 'campagna', version: 1 });
    expect((await s.value('get_project', { projectId: pinned.id })).template).toEqual({
      id: 'campagna',
      version: 1,
      name: 'Campagna',
      builtin: true,
      // What update_project_template can move it to: built-ins are not updated.
      latestVersion: 1,
    });
    const { templates: after } = await s.value('list_templates', { kind: 'campaign' });
    expect(after[0]).toMatchObject({ id: 'campagna', projects: 2 });
  });
});

describe('copying and deleting', () => {
  it('copies a built-in and an own template at their latest version, or the one asked for', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    expect((await s.value('get_template', { templateId: id })).template.copiedFrom).toBe('Avventura');
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1) });

    const latest = await s.value('duplicate_template', { from: { id }, name: 'Kulthos bis' });
    expect(latest).toEqual({ id: expect.stringMatching(/^t-[0-9a-z]{10}$/), version: 1, name: 'Kulthos bis', copiedFrom: 'Avventura Kulthos' });
    const copied = (await s.value('get_template', { templateId: latest.id })).template as AdventureTemplate;
    expect(copied.sections.some((x) => x.name === 'Apertura')).toBe(true);
    const first = await s.value('duplicate_template', { from: { id, version: 1 }, name: 'Kulthos ter' });
    const old = (await s.value('get_template', { templateId: first.id })).template as AdventureTemplate;
    expect(old.sections.some((x) => x.name === 'Inizio forte')).toBe(true);

    expect(await errorOf(s, 'duplicate_template', { from: { id: 't-0000000000' }, name: 'x' })).toMatchObject({
      code: 'template_unknown',
    });
  });

  it('deletes an unused template; refuses one a project in the bin uses, and a built-in', async () => {
    const s = await setup();
    const { id } = await kulthos(s);
    const unused = await s.value('duplicate_template', { from: { id: 'avventura' }, name: 'Prova' });
    expect(await s.value('delete_template', { templateId: unused.id })).toEqual({ deleted: unused.id });
    expect(await rows(unused.id)).toEqual([]);

    const project = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    await s.rest('DELETE', `/api/projects/${project}`);
    expect(await errorOf(s, 'delete_template', { templateId: id })).toMatchObject({
      code: 'template_in_use',
      message: 'The template is used by 1 project.',
    });
    expect(await rows(id)).toHaveLength(1);
    expect(await errorOf(s, 'delete_template', { templateId: 'avventura' })).toMatchObject({ code: 'not_found' });
  });
});

describe('saving a version', () => {
  it('saves the whole body as the next version, the note prefixed, new rows with a uid, the changes listed', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const project = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    const saved = await s.value('save_template_version', {
      templateId: id,
      baseVersion: 1,
      body: kulthosV2(v1),
      note: 'mood section',
    });
    expect(saved).toEqual({
      id,
      version: 2,
      note: 'via Claude: mood section',
      changes: [
        { kind: 'added', what: 'section', label: 'Atmosfera', after: 'optional' },
        { kind: 'changed', what: 'section', label: 'Apertura', before: 'Inizio forte', detail: 'renamed' },
      ],
    });
    const v2 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    expect(v2.sections.find((x) => x.name === 'Atmosfera')!.uid).toMatch(/^[0-9a-f-]{36}$/);
    expect(await rows(id)).toEqual([
      { version: 1, note: '' },
      { version: 2, note: 'via Claude: mood section' },
    ]);
    // The project stays on v1.
    expect(readMeta(await storedDoc(project)).template).toEqual({ id, version: 1 });
  });

  it('keeps the uids of rows sent back without them, so a rename stays a rename', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const project = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    const strip = (body: Body) => {
      for (const items of [body.sections, body.sceneFields, body.callouts, body.meta] as { uid?: string }[][]) {
        for (const item of items) delete item.uid;
      }
      return body;
    };
    expect(await errorOf(s, 'save_template_version', { templateId: id, baseVersion: 1, body: strip(copyOf(v1)) })).toMatchObject({
      code: 'no_changes',
    });
    const saved = await s.value('save_template_version', { templateId: id, baseVersion: 1, body: strip(kulthosV2(v1)) });
    expect(saved.changes).toEqual([
      { kind: 'added', what: 'section', label: 'Atmosfera', after: 'optional' },
      { kind: 'changed', what: 'section', label: 'Apertura', before: 'Inizio forte', detail: 'renamed' },
    ]);
    const v2 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    expect(v2.sections.find((x) => x.role === 'strongStart')!.uid).toBe(v1.sections.find((x) => x.role === 'strongStart')!.uid);
    const updated = await s.value('update_project_template', { projectId: project });
    const text = readDocument(await storedDoc(project));
    expect(updated.edits).toBe(2);
    expect(text.match(/^## Scene$/gm)).toHaveLength(1);
    expect(text).toContain('## Apertura');
  });

  it('refuses a built-in, a stale base, an unchanged body and a lock broken, saving nothing', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    expect(
      await errorOf(s, 'save_template_version', { templateId: 'avventura', baseVersion: 1, body: copyOf(templates.avventura) }),
    ).toMatchObject({ code: 'not_found' });
    expect(await errorOf(s, 'save_template_version', { templateId: id, baseVersion: 1, body: copyOf(v1) })).toEqual({
      code: 'no_changes',
      message: 'body: is the same as version 1.',
    });
    const noScenes = copyOf(v1);
    noScenes.sections = noScenes.sections.filter((x) => x.role !== 'scenes');
    expect(await errorOf(s, 'save_template_version', { templateId: id, baseVersion: 1, body: noScenes })).toEqual({
      code: 'invalid_template',
      message: 'body: section «Scene» is locked: it cannot be removed.',
    });
    expect(await rows(id)).toHaveLength(1);
    // The app saves v2 meanwhile.
    expect((await s.rest('POST', `/api/templates/${id}/versions`, { baseVersion: 1, body: kulthosV2(v1), note: '' })).statusCode).toBe(201);
    expect(await errorOf(s, 'save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1) })).toMatchObject({
      code: 'template_version_conflict',
    });
    expect(await rows(id)).toHaveLength(2);
  });

  it('refuses a body over the limit and a note over 400 characters by their schema', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const big = { ...kulthosV2(v1), padding: 'x'.repeat(100_000) };
    // The SDK refuses input its schema rejects before the tool runs, in words.
    const tooBig = await s.call('save_template_version', { templateId: id, baseVersion: 1, body: big });
    expect(tooBig).toMatchObject({ isError: true, text: expect.stringContaining('body: must be at most 100000 characters as JSON') });
    const longNote = await s.call('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1), note: 'n'.repeat(401) });
    expect(longNote).toMatchObject({ isError: true, text: expect.stringContaining('note: Too big') });
    expect(await rows(id)).toHaveLength(1);
  });

  it('refuses every write tool to a read-only client', async () => {
    const s = await setup('read');
    const writes: [string, Record<string, unknown>][] = [
      ['duplicate_template', { from: { id: 'avventura' }, name: 'x' }],
      ['save_template_version', { templateId: 't-0000000000', baseVersion: 1, body: {} }],
      ['patch_template', { templateId: 't-0000000000', baseVersion: 1, changes: [{ op: 'remove', path: ['system'] }] }],
      ['delete_template', { templateId: 't-0000000000' }],
      ['update_project_template', { projectId: 'x' }],
    ];
    for (const [name, args] of writes) expect((await errorOf(s, name, args))?.code, name).toBe('insufficient_scope');
    expect((await s.call('list_templates')).isError).toBe(false);
    expect((await s.call('get_template', { templateId: 'avventura' })).isError).toBe(false);
  });
});

describe('changing single entries', () => {
  const clima = { name: 'Clima', requirement: 'required' };

  // «Avventura Kulthos» v2, with the section «Clima» after «Premessa».
  async function withClima(s: Setup) {
    const { id, v1 } = await kulthos(s);
    await s.value('patch_template', {
      templateId: id,
      baseVersion: 1,
      changes: [
        { op: 'add', path: ['sections'], value: { name: 'Premessa', requirement: 'optional' } },
        { op: 'add', path: ['sections'], value: clima, after: 'Premessa' },
      ],
    });
    const v2 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    return { id, v1, v2 };
  }

  it('saves one requirement changed as the next version, and lists it', async () => {
    const s = await setup();
    const { id, v2 } = await withClima(s);
    const saved = await s.value('patch_template', {
      templateId: id,
      baseVersion: 2,
      changes: [{ op: 'set', path: ['sections', 'Clima', 'requirement'], value: 'optional' }],
      note: 'clima',
    });
    expect(saved).toEqual({
      id,
      version: 3,
      note: 'via Claude: clima',
      changes: [{ kind: 'changed', what: 'section', label: 'Clima', detail: 'requirement', before: 'required', after: 'optional' }],
    });
    const v3 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    expect(v3).toEqual({
      ...v2,
      version: 3,
      sections: v2.sections.map((x) => (x.name === 'Clima' ? { ...x, requirement: 'optional' } : x)),
    });
  });

  it('moves a section, every row keeping its uid; gives an added row one; takes a limit of 0', async () => {
    const s = await setup();
    const { id, v2 } = await withClima(s);
    expect(v2.sections.find((x) => x.name === 'Clima')!.uid).toMatch(/^[0-9a-f-]{36}$/);
    const saved = await s.value('patch_template', {
      templateId: id,
      baseVersion: 2,
      changes: [
        { op: 'move', path: ['sections', 'Clima'], before: 'Premessa' },
        { op: 'set', path: ['limits', 'revelationClues'], value: 0 },
      ],
    });
    expect(saved.changes).toHaveLength(2);
    const v3 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    expect(v3.sections.slice(-2).map((x) => x.name)).toEqual(['Clima', 'Premessa']);
    const uids = (t: AdventureTemplate) => Object.fromEntries(t.sections.map((x) => [x.name, x.uid]));
    expect(uids(v3)).toEqual(uids(v2));
    expect(v3.limits.revelationClues).toBe(0);
  });

  it('refuses the whole call and saves nothing', async () => {
    const s = await setup();
    const { id, v2 } = await withClima(s);
    const patch = (changes: unknown[], baseVersion = 2) =>
      errorOf(s, 'patch_template', { templateId: id, baseVersion, changes });
    const optional = { op: 'set', path: ['sections', 'Clima', 'requirement'], value: 'optional' };

    // The second of two changes removes a locked section.
    expect(await patch([optional, { op: 'remove', path: ['sections', 'Scene'] }])).toEqual({
      code: 'invalid_template',
      message: 'body: section «Scene» is locked: it cannot be removed.',
    });
    // The second names nothing.
    expect(await patch([optional, { op: 'remove', path: ['sections', 'Meteo'] }])).toMatchObject({
      code: 'unknown_path',
      message: expect.stringContaining('change 2: no row of sections is «Meteo»'),
    });
    // A key the schema would drop, beside a change that is good.
    expect(await patch([optional, { op: 'set', path: ['sections', 'Clima', 'colour'], value: 'red' }])).toMatchObject({
      code: 'unknown_path',
    });
    expect(await patch([{ op: 'add', path: ['sections'], value: { ...clima, name: 'Meteo', colour: 'red' } }])).toMatchObject({
      code: 'unknown_path',
      message: 'sections > Meteo > colour: the adventure template has no such key.',
    });
    expect(await patch([{ op: 'set', path: ['kind'], value: 'campaign' }])).toMatchObject({ code: 'invalid_change' });
    expect(await patch([{ op: 'set', path: ['sections', 'Clima', 'requirement'], value: 'sometimes' }])).toMatchObject({
      code: 'invalid_template',
    });
    expect(await patch([{ op: 'set', path: ['sections', 'Clima', 'requirement'], value: 'required' }])).toMatchObject({
      code: 'no_changes',
    });
    expect(
      await patch([{ op: 'add', path: ['style', 'forbidden'], value: { text: 'x'.repeat(100_000), name: 'x' } }]),
    ).toMatchObject({ code: 'invalid_template', message: expect.stringContaining('at most 100000 characters') });
    // Version 1 is not the latest.
    expect(await patch([{ op: 'set', path: ['limits', 'reminders'], value: 7 }], 1)).toMatchObject({
      code: 'template_version_conflict',
    });
    expect(await patch([optional], 9)).toMatchObject({ code: 'template_version_conflict' });

    // By their schema: no change, too many, an unknown operation.
    for (const changes of [[], Array.from({ length: 51 }, () => optional), [{ op: 'rename', path: ['name'] }]]) {
      expect((await s.call('patch_template', { templateId: id, baseVersion: 2, changes })).isError).toBe(true);
    }
    expect(await rows(id)).toHaveLength(2);
    expect((await s.value('get_template', { templateId: id })).template).toEqual(v2);
  });

  it('refuses a built-in, an unknown template and another user’s', async () => {
    const s = await setup();
    const { id } = await kulthos(s);
    const changes = [{ op: 'set', path: ['limits', 'reminders'], value: 7 }];
    const refused = async (templateId: string) =>
      expect(await errorOf(s, 'patch_template', { templateId, baseVersion: 1, changes }), templateId).toMatchObject({
        code: 'not_found',
        message: 'No template with that id and version. list_templates shows yours.',
      });
    await refused('avventura');
    await refused('t-0000000000');
    const other = await db.queryOne<{ id: string }>(
      "insert into users (username, display_name, password_hash) values ('other', 'Other', 'x') returning id",
    );
    await db.query('update document_templates set user_id = $1 where id = $2', [other!.id, id]);
    await refused(id);
    expect(await rows(id)).toHaveLength(1);
  });
});

describe('projects and templates', () => {
  it('creates a project on a template’s latest version and names it in get_project; refuses one of another kind', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1) });
    const created = await s.value('create_project', { title: 'La fiera di Randazzo', category: 'adventure', template: { id } });
    expect(readMeta(await storedDoc(created.id)).template).toEqual({ id, version: 2 });
    expect(readDocument(await storedDoc(created.id))).toContain('## Apertura');
    expect((await s.value('get_project', { projectId: created.id })).template).toEqual({
      id,
      version: 2,
      name: 'Avventura Kulthos',
      builtin: false,
      latestVersion: 2,
    });
    const pinned = await s.value('create_project', { title: 'Vecchia', category: 'one-shot', template: { id, version: 1 } });
    expect((await s.value('get_project', { projectId: pinned.id })).template).toMatchObject({ version: 1, latestVersion: 2 });
    const plain = await s.value('create_project', { title: 'Semplice', category: 'adventure' });
    expect((await s.value('get_project', { projectId: plain.id })).template).toEqual({
      id: 'avventura',
      version: 1,
      name: 'Avventura',
      builtin: true,
      latestVersion: 1,
    });
    expect(await errorOf(s, 'create_project', { title: 'x', category: 'campaign', template: { id } })).toMatchObject({
      code: 'template_unknown',
    });
  });

  it('moves a project to the latest version: new section, renamed heading, version, a Claude snapshot first', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const project = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    const before = readDocument(await storedDoc(project));
    expect(before).toContain('## Inizio forte');
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: kulthosV2(v1) });

    const updated = await s.value('update_project_template', { projectId: project });
    expect(updated).toMatchObject({
      template: { id, name: 'Avventura Kulthos', from: 1, to: 2 },
      edits: 2,
      snapshotId: expect.any(String),
      errors: expect.any(Number),
      warnings: expect.any(Number),
    });
    expect(updated.changes.map((c: { label: string }) => c.label)).toEqual(['Atmosfera', 'Apertura']);
    const doc = await storedDoc(project);
    const text = readDocument(doc);
    expect(text).toContain('## Apertura');
    expect(text).not.toContain('## Inizio forte');
    expect(text).toMatch(/## Verità del mondo[\s\S]*## Atmosfera[\s\S]*## Apertura/);
    expect(readMeta(doc).template).toEqual({ id, version: 2 });
    const snapshot = await db.queryOne<{ kind: string; label: string; text: string; tool: string; target: string | null }>(
      'select kind, label, text, tool, target from snapshots where id = $1',
      [updated.snapshotId],
    );
    expect(snapshot).toEqual({
      kind: 'claude',
      label: 'Template «Avventura Kulthos» v1 → v2',
      text: before,
      tool: 'update_project_template',
      target: null,
    });
    // Restore, not Undo, takes it back.
    const undo = await s.rest('POST', `/api/projects/${project}/snapshots/${updated.snapshotId}/undo`);
    expect(undo.json().error).toBe('not_undoable');

    expect(await errorOf(s, 'update_project_template', { projectId: project })).toMatchObject({
      code: 'template_up_to_date',
      message: 'The project already uses the latest version of its template.',
    });
  });

  it('only records the version when there is nothing to add or rename, and keeps the options', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const quiet = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    const body = copyOf(v1);
    body.sections.find((x) => x.role === 'rules')!.requirement = 'required';
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body });
    const before = readDocument(await storedDoc(quiet));
    const updated = await s.value('update_project_template', { projectId: quiet });
    expect(updated).toMatchObject({ edits: 0, snapshotId: null, template: { from: 1, to: 2 } });
    expect(readDocument(await storedDoc(quiet))).toBe(before);
    expect(readMeta(await storedDoc(quiet)).template).toEqual({ id, version: 2 });
    expect(await db.query('select 1 from snapshots where project_id = $1', [quiet])).toEqual([]);

    // With both options off, a rename and a new section only move the version.
    const kept = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 2 } });
    const v2 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    await s.value('save_template_version', { templateId: id, baseVersion: 2, body: kulthosV2(v2) });
    const off = await s.value('update_project_template', { projectId: kept, addSections: false, renameHeadings: false });
    expect(off).toMatchObject({ edits: 0, snapshotId: null, template: { from: 2, to: 3 } });
    expect(readDocument(await storedDoc(kept))).toContain('## Inizio forte');
  });

  it('refuses a project on a built-in, and one whose template is gone', async () => {
    const s = await setup();
    const builtin = await createProject(s, { category: 'adventure', title: 'Prova' });
    expect(await errorOf(s, 'update_project_template', { projectId: builtin })).toMatchObject({ code: 'template_up_to_date' });
    const { id } = await kulthos(s);
    const orphan = await createProject(s, { category: 'adventure', title: 'Orfano', template: { id, version: 1 } });
    // A template deleted under a project: only possible behind the app's back.
    await db.query('delete from document_templates where id = $1', [id]);
    expect(await errorOf(s, 'update_project_template', { projectId: orphan })).toMatchObject({ code: 'template_unknown' });
    expect(await errorOf(s, 'update_project_template', { projectId: 'nessuno' })).toMatchObject({ code: 'not_found' });
  });
});

// Columns through the connector (template-placement design decision A8).
describe('columns in templates and updates', () => {
  // A project on v1 whose «Orologio» heading has lost its mark.
  async function unmarked(s: Setup, id: string) {
    const project = await createProject(s, { category: 'adventure', title: 'Prova', template: { id, version: 1 } });
    const read = await s.value('read_document', { projectId: project, target: 'Orologio' });
    expect(read.text.startsWith('## Orologio {principale}')).toBe(true);
    await s.value('replace_section', {
      projectId: project,
      target: 'Orologio',
      hash: read.hash,
      markdown: '## Orologio\n\n- La marea sale.',
    });
    return project;
  }
  const moveClock = (v1: AdventureTemplate) => {
    const body = copyOf(v1);
    body.sections.find((x) => x.role === 'clock')!.pdf = { column: 'side' };
    return body;
  };

  it('saves a column and lists its change; refuses one on a section that takes none, with its path', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const refused = copyOf(v1);
    refused.sections.find((x) => x.role === 'clues')!.pdf = { column: 'side' };
    const error = await errorOf(s, 'save_template_version', { templateId: id, baseVersion: 1, body: refused });
    expect(error).toMatchObject({ code: 'invalid_template' });
    expect(error?.message).toContain('sections[');
    expect(error?.message).toContain("only the night page's parts take a column");
    expect(await rows(id)).toHaveLength(1);
    const saved = await s.value('save_template_version', { templateId: id, baseVersion: 1, body: moveClock(v1) });
    expect(saved.changes).toEqual([
      { kind: 'changed', what: 'section', label: 'Orologio', detail: 'column', before: 'main', after: 'side' },
    ]);
    const v2 = (await s.value('get_template', { templateId: id })).template as AdventureTemplate;
    expect(v2.sections.find((x) => x.role === 'clock')!.pdf).toEqual({ column: 'side' });
  });

  it('writes the marks with writeColumns, and leaves the marks already there', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const project = await unmarked(s, id);
    const before = readDocument(await storedDoc(project));
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: moveClock(v1) });
    const updated = await s.value('update_project_template', { projectId: project, writeColumns: true });
    expect(updated).toMatchObject({ edits: 1, snapshotId: expect.any(String), template: { from: 1, to: 2 } });
    const text = readDocument(await storedDoc(project));
    expect(text).toContain('## Orologio {laterale}\n');
    expect(text).toBe(before.replace('## Orologio\n', '## Orologio {laterale}\n'));
    expect(text).toContain('## Verità del mondo {principale}');
    expect(readMeta(await storedDoc(project)).template).toEqual({ id, version: 2 });
    const snapshot = await db.queryOne<{ kind: string; text: string }>('select kind, text from snapshots where id = $1', [
      updated.snapshotId,
    ]);
    expect(snapshot).toEqual({ kind: 'claude', text: before });
  });

  it('leaves the text alone without writeColumns', async () => {
    const s = await setup();
    const { id, v1 } = await kulthos(s);
    const project = await unmarked(s, id);
    const before = readDocument(await storedDoc(project));
    await s.value('save_template_version', { templateId: id, baseVersion: 1, body: moveClock(v1) });
    const updated = await s.value('update_project_template', { projectId: project });
    expect(updated).toMatchObject({ edits: 0, snapshotId: null, template: { from: 1, to: 2 } });
    expect(readDocument(await storedDoc(project))).toBe(before);
    expect(readMeta(await storedDoc(project)).template).toEqual({ id, version: 2 });
  });

  it('names the columns in save_template_version and writeColumns in update_project_template', async () => {
    const s = await setup();
    const tools = await s.list();
    const save = tools.find((t) => t.name === 'save_template_version')!;
    for (const part of ['`pdf.column`', '`column` on the scene fields', '`overview.column`', 'reminders, clock or truths', 'mustHave, happens, cast or clues']) {
      expect(save.description).toContain(part);
    }
    const update = tools.find((t) => t.name === 'update_project_template')!;
    expect(update.description).toContain('writeColumns');
    expect(JSON.stringify(update.inputSchema)).toContain('writeColumns');
  });
});
