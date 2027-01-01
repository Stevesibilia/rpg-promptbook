import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { defineTemplate, templates, type AdventureTemplate, type AdventureTemplateInput } from 'promptbook-format';
import { readDocument, readDocumentBoard } from 'promptbook-project';
import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setDocumentText, withLiveDocument } from '../../src/live.js';
import { textHash } from '../../src/snapshots.js';
import { db, ORIGIN, signedIn, startApp, steve } from './helpers.js';
import { mcpCall, mcpCallTool, mcpListTools } from './mcp-helpers.js';
import { connect, cookie } from './oauth-helpers.js';
import { destroyClients } from './sync-helpers.js';

// Challenges through the connector (challenge-pages design decision D6). No
// template can gain the role through the locks yet, so the tests store theirs.

const format = (path: string) => readFileSync(new URL(`../../../format/${path}`, import.meta.url), 'utf8');
const acquaSale = format('fixtures/l-acqua-sale.md');
const ID = 't-openworld1';

// The open-world template of the format tests.
function openWorld(change: (t: AdventureTemplateInput) => void = () => {}): AdventureTemplate {
  const input = structuredClone({
    ...templates.avventura,
    ...(JSON.parse(format('test/open-world.json')) as Partial<AdventureTemplateInput>),
    id: ID,
  }) as AdventureTemplateInput;
  change(input);
  return defineTemplate(input);
}

const withRows = `${acquaSale}
## Appendice: immagini e musica

### L1. La piazza e l'osteria

visual: a square

mood: quiet

### S1. Ettore Brusa

visual: a warm office

mood: a clock
`;

async function setup({ text = acquaSale, template = openWorld() as AdventureTemplate | null, category = 'adventure' } = {}) {
  const user = await steve();
  const app: FastifyInstance = await startApp();
  const session = await signedIn(app);
  const headers = { ...cookie(session), origin: ORIGIN };
  if (template) {
    await db.query('insert into document_templates (user_id, id, version, body) values ($1, $2, $3, $4)', [
      user.id,
      template.id,
      template.version,
      JSON.stringify(template),
    ]);
  }
  const created = await app.inject({
    method: 'POST',
    url: '/api/projects',
    headers,
    payload: { category, title: "L'acqua sale", ...(template ? { template: { id: template.id, version: template.version } } : {}) },
  });
  expect(created.statusCode).toBe(201);
  const id = created.json().project.id as string;
  const type = (next: string) => withLiveDocument(app.sync, id, user.id, (doc) => setDocumentText(doc, next));
  await type(text);
  const token = (await connect(app, session, 'read_write')).access_token;
  const call = (name: string, args: Record<string, unknown> = {}) => mcpCallTool(app, token, name, { projectId: id, ...args });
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
    db.query<{ id: string; tool: string; target: string; label: string; text: string; before_section: string }>(
      'select id, tool, target, label, text, before_section from snapshots where project_id = $1 order by created_at',
      [id],
    );
  return {
    app,
    token,
    call,
    value,
    type,
    stored,
    snapshots,
    text: async () => readDocument(await stored()),
    undo: (snapshotId: string) => app.inject({ method: 'POST', url: `/api/projects/${id}/snapshots/${snapshotId}/undo`, headers }),
    async untouched() {
      expect(readDocument(await stored())).toBe(text);
      expect(await snapshots()).toEqual([]);
    },
  };
}

afterEach(destroyClients);

const codes = (problems: { code: string }[]) => problems.map((p) => p.code);
const S1 = acquaSale.slice(acquaSale.indexOf('### S1. '), acquaSale.indexOf('\n\n### S2. '));

describe('a challenge as a target', () => {
  it('is in the outline, is read by its id and is replaced with its hash', async () => {
    const s = await setup();
    const { targets } = await s.value('get_outline');
    expect(targets.filter((t: { kind: string }) => t.kind === 'challenge')).toEqual([
      { kind: 'challenge', target: 'S1', title: 'Ettore Brusa', errors: 0, warnings: 0 },
      { kind: 'challenge', target: 'S2', title: 'La galleria', errors: 0, warnings: 0 },
      { kind: 'challenge', target: 'S3', title: 'Berto e la dinamite', errors: 0, warnings: 0 },
    ]);
    const read = await s.value('read_document', { target: 's1' });
    expect(read).toEqual({ target: 'S1', kind: 'challenge', title: 'Ettore Brusa', text: S1, hash: textHash(S1) });

    const markdown = '### S1. Ettore Brusa\n\n**Dove:** L9.';
    const answer = await s.value('replace_section', { target: 'S1', markdown, hash: read.hash });
    expect(codes(answer.problems).sort()).toEqual(['challenge.field.missing', 'challenge.readaloud.missing', 'challenge.where.unknown']);
    expect(await s.text()).toBe(acquaSale.replace(S1, markdown));
    expect((await s.undo(answer.snapshotId)).statusCode).toBe(200);
    expect(await s.text()).toBe(acquaSale);
  });

  it('keeps its id, and its hash guards it', async () => {
    const s = await setup();
    const hash = textHash(S1);
    const refused = await s.call('replace_section', { target: 'S1', markdown: S1.replace('### S1.', '### S7.'), hash });
    expect(refused.error).toMatchObject({
      code: 'invalid_markdown',
      message: 'A challenge keeps its id: the heading must start with ### S1.',
    });
    expect((await s.call('replace_section', { target: 'S1', markdown: S1, hash: textHash('x') })).error?.code).toBe('changed_since_read');
    await s.untouched();
  });

  it('is edited by a passage, and together with a place', async () => {
    const s = await setup();
    const edited = await s.value('edit_section', { target: 'S3', oldText: 'Ustionato, Assordato', newText: 'Ustionato' });
    expect(edited).toMatchObject({ target: 'S3', title: 'Berto e la dinamite', errors: 0 });
    const part = async (target: string, from: string, to: string) => {
      const read = await s.value('read_document', { target });
      return { target, markdown: read.text.replace(from, to), hash: read.hash };
    };
    const sections = [await part('S2', 'Senza fiato, ', ''), await part('L1', 'Rosa, l\'ostessa', 'Rosa')];
    const answer = await s.value('replace_sections', { sections });
    expect(answer.sections.map((x: { target: string }) => x.target)).toEqual(['S2', 'L1']);
    expect(await s.text()).toBe(
      acquaSale.replace('Ustionato, Assordato', 'Ustionato').replace('Senza fiato, ', '').replace("Rosa, l'ostessa", 'Rosa'),
    );
  });

  it('is not movable, and no section goes beside it', async () => {
    const s = await setup();
    expect((await s.call('move_section', { target: 'S1', before: 'Luoghi' })).error).toMatchObject({
      code: 'not_movable',
      field: 'target',
      message: '«S1» is a challenge: only whole sections move.',
    });
    expect((await s.call('move_section', { target: 'Luoghi', after: 'S1' })).error).toMatchObject({ code: 'not_movable', field: 'after' });
    await s.untouched();
  });
});

describe('add_challenge', () => {
  const body = '> [!leggi]\n> Il maresciallo aspetta.\n\n**Dove:** L3.\n\n**Approfondimenti**\n\nCrede a Brusa.';

  it('appends the next challenge to its section and reports its problems', async () => {
    const s = await setup();
    const answer = await s.value('add_challenge', { title: ' Il maresciallo ', markdown: `\n${body}\n\n` });
    const added = `### S4. Il maresciallo\n\n${body}`;
    expect(answer).toMatchObject({ target: 'S4', title: 'Il maresciallo', hash: textHash(added), errors: 0, errorsBefore: 0 });
    expect(answer.problems).toMatchObject([
      { code: 'challenge.field.missing', severity: 'warning', message: 'Challenge S4 has no "Difficoltà e pericolo delle prove" field.' },
    ]);
    expect(await s.text()).toBe(acquaSale.replace('\n\n## Come può finire', `\n\n${added}\n\n## Come può finire`));
    expect(await s.snapshots()).toMatchObject([
      { tool: 'add_challenge', target: 'S4', label: 'S4 · Il maresciallo', text: acquaSale, before_section: '' },
    ]);
  });

  it('writes the first challenge of an empty section, with every problem reported', async () => {
    const s = await setup({ text: '## Luoghi\n\n### L7. La piazza\n\n## Sfide\n\n## Storico e inventato\n\nFine.\n' });
    const answer = await s.value('add_challenge', { title: 'Brusa', markdown: '' });
    expect(answer.target).toBe('S1');
    expect(codes(answer.problems).sort()).toEqual(['challenge.field.missing', 'challenge.field.missing', 'challenge.readaloud.missing']);
    expect(await s.text()).toBe('## Luoghi\n\n### L7. La piazza\n\n## Sfide\n\n### S1. Brusa\n\n## Storico e inventato\n\nFine.\n');
  });

  it('is undone alone, with the blank lines before it', async () => {
    const s = await setup();
    const { snapshotId } = await s.value('add_challenge', { title: 'Il maresciallo', markdown: body });
    await s.type((await s.text()).replace('**Storico.** Negli anni', '**Storico.** Dopo, negli anni'));
    expect((await s.undo(snapshotId)).statusCode).toBe(200);
    expect(await s.text()).toBe(acquaSale.replace('**Storico.** Negli anni', '**Storico.** Dopo, negli anni'));
  });

  it('refuses a template without challenges', async () => {
    const plain = await setup({ template: null, text: '## Scene\n\n### S1. A\n' });
    expect((await plain.call('add_challenge', { title: 'X', markdown: '' })).error).toMatchObject({
      code: 'no_challenge_section',
      message: 'The project’s template «Avventura» has no section for challenges.',
    });
    await plain.untouched();
  });

  it('refuses a document without their section', async () => {
    const s = await setup({ text: '## Luoghi\n\n### L1. La piazza\n' });
    expect((await s.call('add_challenge', { title: 'X', markdown: '' })).error).toMatchObject({
      code: 'no_challenge_section',
      message: 'This document has no «Sfide» section to add a challenge to.',
    });
    await s.untouched();
  });

  it('refuses a campaign', async () => {
    const campaign = await setup({ template: null, category: 'campaign', text: '## Sfide\n' });
    expect((await campaign.call('add_challenge', { title: 'X', markdown: '' })).error).toMatchObject({
      code: 'not_an_adventure',
      message: 'A campaign has no challenges; add_challenge works on adventures and one-shots.',
    });
    await campaign.untouched();
  });

  it('refuses a body with a heading of its own, and a title of two lines', async () => {
    const s = await setup();
    expect((await s.call('add_challenge', { title: 'X', markdown: `${body}\n\n### S9. Y` })).error?.code).toBe('invalid_markdown');
    expect((await s.call('add_challenge', { title: 'Due\nrighe', markdown: '' })).isError).toBe(true);
    await s.untouched();
  });
});

describe('a challenge on the board', () => {
  it('takes image prompts and music by its id when the appendix has its row', async () => {
    const s = await setup({ text: withRows });
    const music = { title: 'Dieci minuti', style: 'slow clock, low strings, dark, tense', lyrics: '[Instrumental]\n[End]' };
    const written = await s.value('set_scene_prompts', { sceneId: 'S1', image: { prompt: 'a warm office --ar 16:9' }, music });
    expect(written.scene).toMatchObject({ sceneId: 'S1' });
    await s.value('add_image_prompt', { category: 'scene', sceneId: 'S1', prompt: 'the drawer --ar 16:9' });
    const board = await s.value('get_board');
    expect(board.scenes.map((x: { sceneId: string }) => x.sceneId)).toEqual(['L1', 'S1']);
    const row = readDocumentBoard(await s.stored(), [openWorld()]).rows.find((r) => r.sceneId === 'S1')!;
    expect(row.prompts.map((p) => p.prompt.prompt)).toEqual(['a warm office --ar 16:9', 'the drawer --ar 16:9']);
    expect(row.music!.title).toBe('Dieci minuti');
    expect((await s.call('set_scene_prompts', { sceneId: 'S2', image: { prompt: 'x' } })).error?.code).toBe('unknown_scene');
  });
});

describe('what the connector says of challenges', () => {
  it('names the tool in the instructions and challenges in the descriptions', async () => {
    const s = await setup();
    const answer = await mcpCall(
      s.app,
      'initialize',
      { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } },
      { token: s.token, era: 'legacy' },
    );
    expect(answer.message.result!.instructions).toContain('add_challenge');
    const tools = new Map((await mcpListTools(s.app, s.token)).map((t) => [t.name, JSON.stringify(t)]));
    for (const name of [
      'get_outline',
      'read_document',
      'replace_section',
      'edit_section',
      'replace_sections',
      'move_section',
      'get_board',
      'set_scene_prompts',
      'add_image_prompt',
      'save_template_version',
      'patch_template',
    ]) {
      expect(tools.get(name), name).toMatch(/challenge/i);
    }
    expect(tools.get('add_challenge')).toContain('get_template');
  });
});

describe('the challenge fields of a stored template', () => {
  it('get uids on a save, and the one with a role cannot go', async () => {
    const s = await setup();
    const patch = (args: Record<string, unknown>) => mcpCallTool(s.app, s.token, 'patch_template', args);
    const first = await patch({
      templateId: ID,
      baseVersion: 1,
      changes: [{ op: 'set', path: ['challengeFields', 'Approfondimenti', 'requirement'], value: 'recommended' }],
      note: 'x',
    });
    expect(first.isError, first.text).toBe(false);
    expect(first.value.changes).toMatchObject([{ what: 'challengeField', label: 'Approfondimenti', detail: 'requirement' }]);
    const row = await db.queryOne<{ body: AdventureTemplate }>('select body from document_templates where id = $1 and version = 2', [ID]);
    expect(row!.body.challengeFields!.every((f) => typeof f.uid === 'string')).toBe(true);
    expect(row!.body.units).toEqual({ scene: 'Luogo', challenge: 'Sfida' });
    const refused = await patch({
      templateId: ID,
      baseVersion: 2,
      changes: [{ op: 'remove', path: ['challengeFields', 'Dove'] }],
      note: 'x',
    });
    expect(refused.error).toMatchObject({ code: 'invalid_template' });
    expect(refused.error!.message).toContain('challenge field «Dove» is locked');
  });
});
