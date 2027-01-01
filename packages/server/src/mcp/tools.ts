import type { McpServer } from '@modelcontextprotocol/server';
import { columnMark, defaultTemplateRef, resolveTemplate, scenePartOf, templateColumn, type Template } from 'promptbook-format';
import {
  addInspirationItem,
  addLogEntry,
  addTodo,
  addTopic,
  adventureTemplateOf,
  categories,
  gdrarchiveOf,
  inspirationKinds,
  isWebUrl,
  LIMITS,
  readDocument,
  readHidden,
  readInspiration,
  readLog,
  readMeta,
  readNotes,
  readTodo,
  readTopics,
  sameName,
  saveNote,
  seedVersions,
  statuses,
  targetsOf,
  currentSeed,
  type ResearchTopic,
} from 'promptbook-project';
import type * as Y from 'yjs';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { withLiveDocument } from '../live.js';
import { createProject, getProject, listProjects, loadProjectDoc, type ProjectRow } from '../projects.js';
import { textHash } from '../snapshots.js';
import { accountTemplates, latestTemplate, TEMPLATE_ID, templateOfDoc } from '../templates.js';
import { INSUFFICIENT_SCOPE, RateLimited, toToolError } from './errors.js';
import { registerBoardTools } from './board.js';
import { entryDate, logDate, registerHistoryTools } from './history.js';
import { registerProjectTools, seedText } from './project.js';
import { refOf, registerTemplateTools } from './templates.js';
import { addChallenge, addScene, check, locate, MARKDOWN_MAX, registerEditTools, replaceSection } from './edits.js';
import type { Db } from '../db.js';
import type { ImageStarter } from '../images/start.js';
import type { Sync } from '../sync.js';
import type { McpCaller, McpDeps } from './server.js';

// The project as a set of tools (connector design decision 11). Every tool
// acts as the grant's user, on that user's projects only and never on one in
// the bin. Write tools need read_write. No tool changes a seed that has text
// (claude-seed design D2), ticks or removes a to-do item, or deletes anything:
// those are the user's, in the app. trash_project (claude-history-tools design
// decision 6) only moves a project to the bin, which the user restores it
// from. The exceptions to deleting nothing are remove_image_prompt
// (image-categories design decision 5), which removes an image prompt and
// never a file, and delete_template (template-connector design decision 1),
// which deletes a document template no project uses.

export const TOOL_NAMES = [
  'list_projects',
  'get_project',
  'create_project',
  'update_project',
  'list_templates',
  'get_template',
  'duplicate_template',
  'save_template_version',
  'patch_template',
  'delete_template',
  'update_project_template',
  'get_outline',
  'read_document',
  'replace_section',
  'edit_section',
  'replace_sections',
  'move_section',
  'add_scene',
  'add_challenge',
  'list_todo',
  'add_todo',
  'get_inspiration',
  'add_inspiration_item',
  'list_research',
  'get_research_note',
  'save_research_note',
  'add_research_topic',
  'get_brainstorm_log',
  'add_brainstorm_entry',
  'update_brainstorm_entry',
  'list_snapshots',
  'restore_snapshot',
  'trash_project',
  'get_board',
  'set_scene_prompts',
  'add_image_prompt',
  'update_image_prompt',
  'remove_image_prompt',
  'add_music_prompt',
  'update_music_prompt',
  'remove_music_prompt',
  'generate_image',
  'attach_atelier_image',
] as const;

const READ_LOG_FIRST = 'At the start of a new chat about a project, read its brainstorm log first.';

export const INSTRUCTIONS = [
  'Promptbook holds the prep of tabletop role-playing games: campaigns, adventures and one-shots.',
  `${READ_LOG_FIRST} At the end of a brainstorm, write one entry with add_brainstorm_entry: the ideas, the decisions, the rejected ideas with why, and the open questions.`,
  'To edit the prep document, read the section first with read_document, then send replace_section the hash you read, keeping the heading and its column mark ({principale} or {laterale}) when it has one. For a small change send edit_section only the passage and its new wording; for several sections send them together with replace_sections. The template’s field names (Luogo e momento, [!leggi]…) stay in Italian.',
  'Some templates have challenges («Sfide») beside the scenes or places, each with its own id: add one with add_challenge, and name one by its id in the document and board tools, as you name a scene.',
  'Document templates set a project’s sections, scene and challenge fields and boxes. To change one, read it with get_template, then send patch_template the entries to change with the version you read, or save_template_version the whole template for a large rewrite; built-ins are read-only, so duplicate_template first. Projects keep their version until update_project_template moves them.',
  'For a board’s prompts, read get_board first. Image prompts come in five categories: Scenes (any number per scene), General, PCs, NPCs and Handouts (a name and a prompt each); add them with add_image_prompt, change them with update_image_prompt. Write them with the rules get_board gives in imageRules, the same for every account. A campaign’s board has no scenes: General, PCs, NPCs and Handouts, and General music for the whole campaign. Music is one Suno prompt per scene, written with set_scene_prompts, plus any number of General music prompts for the whole adventure or campaign (a main theme, combat, ambience), written with add_music_prompt and update_music_prompt. generate_image makes images on a prompt and spends the user’s money; attach_atelier_image puts an image already in Atelier on a prompt.',
].join('\n');

// What a scene needs so that adding it adds no error, read from the
// template: a scene missing any of it is written, with the problems reported.
// Tool lists are per connection, not per project: the built-in avventura@1
// (template-registry design decision 8).
const template = adventureTemplateOf({ category: 'adventure', template: defaultTemplateRef('adventure') });
// A block field the scene page places shows its column mark, which is
// optional (template-placement design decision A7).
const fieldText = (f: (typeof template.sceneFields)[number]) => {
  if (f.form === 'inline') return `**${f.label}:** …`;
  const part = scenePartOf(f.role);
  return `**${f.label}**${part ? ` ${columnMark(templateColumn(template, part))}` : ''} followed by a list`;
};
const SCENE_REQUIRED = [
  ...template.callouts
    .filter((c) => (c.allowedIn as readonly string[]).includes('scene') && c.perPlace.min > 0)
    .map((c) => `a > [!${c.type}] box`),
  ...template.sceneFields.filter((f) => f.requirement === 'required').map(fieldText),
  ...(template.tables.reactions.requirement === 'required'
    ? [`a table whose first header is «${template.tables.reactions.firstHeader}»`]
    : []),
];
const SCENE_RECOMMENDED = template.sceneFields.filter((f) => f.requirement === 'recommended').map(fieldText);

// Ids of projects and items: anything else simply finds nothing.
const id = z.string().trim().min(1).max(64);
const projectId = id.describe('The project’s id, from list_projects.');
const text = (max: number) => z.string().max(max);
const requiredText = (max: number) => z.string().trim().min(1, 'is required').max(max);
const list = z.array(text(LIMITS.text)).max(LIMITS.list);
const webUrl = z
  .string()
  .max(LIMITS.url)
  .refine(isWebUrl, 'must be an http or https address');
const rejected = z.array(z.strictObject({ idea: requiredText(LIMITS.text), why: text(LIMITS.text) })).max(LIMITS.list);
const hash = z.string().regex(/^[0-9a-f]{64}$/i, 'must be the 64-character hash read_document answered');

interface Hints {
  title: string;
  readOnly: boolean;
  idempotent: boolean;
  destructive?: boolean;
  // A tool that acts in a world outside Promptbook (connector-board-images
  // design decision 12); false when absent.
  openWorld?: boolean;
}

type ToolName = (typeof TOOL_NAMES)[number];

// What a group of tools in another file needs of registerTools: the wrapper
// every tool runs through, the caller's project and document, and the schemas
// the tools share.
export interface ToolKit {
  tool<Shape extends z.ZodRawShape>(
    name: ToolName,
    description: string,
    hints: Hints,
    shape: Shape,
    run: (args: z.output<z.ZodObject<Shape>>) => Promise<unknown>,
  ): void;
  projectOf(id: string): Promise<ProjectRow>;
  docOf(project: ProjectRow): Promise<Y.Doc>;
  write<T>(project: ProjectRow, fn: (doc: Y.Doc) => T): Promise<T>;
  // The caller's own document templates, the `extra` of every reader.
  templates(): Promise<Template[]>;
  db: Db;
  sync: Sync;
  caller: McpCaller;
  // The generation start shared with the board's Generate; also the config,
  // the file store and the running jobs the image tools need.
  starter: ImageStarter;
  schemas: {
    id: typeof id;
    projectId: typeof projectId;
    requiredText: typeof requiredText;
    text: typeof text;
    list: typeof list;
    rejected: typeof rejected;
    hash: typeof hash;
  };
}

export function registerTools(server: McpServer, caller: McpCaller, { db, sync, log, quota, starter }: McpDeps): void {
  // Every tool runs through here: the scope check, one envelope for the
  // answer, one translation of failures.
  const tool = <Shape extends z.ZodRawShape>(
    name: ToolName,
    description: string,
    hints: Hints,
    shape: Shape,
    run: (args: z.output<z.ZodObject<Shape>>) => Promise<unknown>,
  ): void => {
    server.registerTool(
      name,
      {
        description,
        annotations: {
          title: hints.title,
          readOnlyHint: hints.readOnly,
          destructiveHint: hints.destructive ?? false,
          idempotentHint: hints.idempotent,
          openWorldHint: hints.openWorld ?? false,
        },
        inputSchema: z.strictObject(shape),
      },
      (async (args: unknown) => {
        try {
          if (!hints.readOnly) {
            if (caller.scope !== 'read_write') throw INSUFFICIENT_SCOPE();
            const wait = quota.take(caller.grantId);
            if (wait !== null) throw new RateLimited(wait);
          }
          const result = await run(args as never);
          return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
        } catch (thrown) {
          return toToolError(thrown, log, name);
        }
      }) as never,
    );
  };

  // The caller's project, not in the bin; anything else is not found.
  async function projectOf(id: string): Promise<ProjectRow> {
    const project = await getProject(db, caller.userId, id);
    if (!project || project.deletedAt) {
      throw new AppError(404, 'not_found', 'No project with that id. list_projects shows the ones you can use.');
    }
    return project;
  }

  // The document as open editors have it, or as stored.
  async function docOf(project: ProjectRow): Promise<Y.Doc> {
    const doc = sync.liveDocument(project.id) ?? (await loadProjectDoc(db, project.id));
    if (!doc) throw new AppError(409, 'no_document', 'This project has no stored document yet.');
    return doc;
  }

  // One write through the live document. The writers check their input and
  // the collection caps before changing anything; what they refuse is the
  // caller's to correct.
  function write<T>(project: ProjectRow, fn: (doc: Y.Doc) => T): Promise<T> {
    return withLiveDocument(sync, project.id, caller.userId, (doc) => {
      try {
        return fn(doc);
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError(400, 'invalid_input', error instanceof Error ? error.message : 'The input was refused.');
      }
    });
  }

  const progress = (doc: Y.Doc) => {
    const todo = readTodo(doc);
    return { done: todo.filter((t) => t.done).length, total: todo.length };
  };

  // Projects.

  tool(
    'list_projects',
    `List your Promptbook projects that are not in the bin, newest edit first. ${READ_LOG_FIRST}`,
    { title: 'List projects', readOnly: true, idempotent: true },
    {
      category: z.enum(categories).optional().describe('Only campaigns, adventures or one-shots.'),
      status: z.enum(statuses).optional(),
    },
    async (args) => {
      const projects = await listProjects(db, caller.userId, { bin: false });
      const titles = new Map(projects.map((p) => [p.id, p.title]));
      return projects
        .filter((p) => (!args.category || p.category === args.category) && (!args.status || p.status === args.status))
        .map((p) => ({
          id: p.id,
          title: p.title,
          category: p.category,
          status: p.status,
          campaign: p.campaignId ? { id: p.campaignId, title: titles.get(p.campaignId) ?? null } : null,
          todo: { done: p.todoDone, total: p.todoTotal },
          scenes: p.scenes,
          errors: p.errors,
          warnings: p.warnings,
          editedAt: p.editedAt,
        }));
    },
  );

  tool(
    'get_project',
    `One project: its details, current seed, to-do list and counts. gdrarchive is the gdrarchive campaign the project links to, its own or inherited from its campaign. ${READ_LOG_FIRST}`,
    { title: 'Get a project', readOnly: true, idempotent: true },
    { projectId },
    async (args) => {
      const project = await projectOf(args.projectId);
      const doc = await docOf(project);
      const meta = readMeta(doc);
      const row = project.campaignId ? await getProject(db, caller.userId, project.campaignId) : null;
      const campaign = row && !row.deletedAt && row.category === 'campaign' ? row : null;
      const gdrarchive = gdrarchiveOf(meta.gdrarchive, meta.category, campaign);
      const log = readLog(doc);
      const own = TEMPLATE_ID.test(meta.template.id);
      const used = resolveTemplate(meta.template, own ? await accountTemplates(db, caller.userId, meta.template) : []);
      const latest = own ? await latestTemplate(db, caller.userId, meta.template.id) : null;
      return {
        id: project.id,
        title: meta.title,
        category: meta.category,
        status: meta.status,
        system: meta.system,
        template: {
          id: meta.template.id,
          version: meta.template.version,
          name: used?.name ?? null,
          builtin: !own,
          latestVersion: own ? (latest?.version ?? null) : meta.template.version,
        },
        campaign: campaign ? { id: campaign.id, title: campaign.title } : null,
        gdrarchive: gdrarchive && { url: gdrarchive.url, label: gdrarchive.label, inherited: gdrarchive.from !== null },
        createdAt: meta.createdAt,
        editedAt: project.editedAt,
        seed: currentSeed(doc),
        todo: {
          ...progress(doc),
          items: readTodo(doc).map((t) => ({ text: t.text, done: t.done, note: t.note, due: t.due })),
        },
        counts: {
          scenes: project.scenes,
          words: project.words,
          errors: project.errors,
          warnings: project.warnings,
          inspiration: readInspiration(doc).length,
          topics: readTopics(doc).length,
          notes: readNotes(doc).length,
          logEntries: log.length,
        },
        lastLogEntryAt: log[0]?.at ?? null,
      };
    },
  );

  tool(
    'create_project',
    'Create a project as a draft, with your settings’ skeleton document and to-do list for its category. When it starts from an idea of the user’s, send that idea as its seed. Its document template is the one you name, of the category’s kind (list_templates), or your default for the category when you name none. Returns its id.',
    { title: 'Create a project', readOnly: false, idempotent: false },
    {
      title: requiredText(LIMITS.name),
      category: z.enum(categories),
      campaignId: id.optional().describe('A campaign of yours to put an adventure or a one-shot in.'),
      template: z
        .strictObject({
          id: id.describe('The template’s id, from list_templates.'),
          version: z.int().positive().optional().describe('The version to use; the latest when omitted.'),
        })
        .optional()
        .describe('The document template; your default for the category when omitted.'),
      seed: seedText
        .optional()
        .describe('The user’s original idea, in the user’s own words, not improved or summed up. You cannot change it later.'),
    },
    async (args) => {
      if (args.campaignId !== undefined) {
        const campaign = await getProject(db, caller.userId, args.campaignId);
        if (!campaign || campaign.deletedAt || campaign.category !== 'campaign' || args.category === 'campaign') {
          throw new AppError(400, 'invalid_campaign', 'campaignId: is not one of your campaigns.');
        }
      }
      const project = await createProject(db, caller.userId, {
        title: args.title,
        category: args.category,
        campaignId: args.campaignId ?? null,
        seed: args.seed,
        ...(args.template ? { template: await refOf(kit, args.template) } : {}),
      });
      return { id: project.id, project };
    },
  );

  // The prep document.

  tool(
    'get_outline',
    'The parts of a project’s prep document you can read and replace one at a time: sections, scenes (by id, S3), challenges (by id, on a template that has them), sheets, the pregenerated characters block (Pregenerati) and each pregenerated character (by name) of an adventure or one-shot, with the errors and warnings in each; the ## and ### headings of a campaign, which is not checked. Counts leave out problems the user hid; results still list them, marked hidden (dismissed, or snoozed until a date): leave them alone unless the user asks.',
    { title: 'Get the outline', readOnly: true, idempotent: true },
    { projectId },
    async (args) => {
      const project = await projectOf(args.projectId);
      const doc = await docOf(project);
      const text = readDocument(doc);
      const template = await templateOfDoc(db, caller.userId, doc);
      const checked = check(text, template, readHidden(doc), new Date());
      const targets = targetsOf(text, template).map((t) => {
        if (!checked) return { kind: t.kind, target: t.target, title: t.title };
        const inside = checked.problems.filter(
          (p) => !checked.hidden.has(p) && p.range.start.offset >= t.from && p.range.start.offset <= t.to,
        );
        return {
          kind: t.kind,
          target: t.target,
          title: t.title,
          errors: inside.filter((p) => p.severity === 'error').length,
          warnings: inside.filter((p) => p.severity === 'warning').length,
        };
      });
      return checked
        ? { checked: true, errors: checked.errors, warnings: checked.warnings, targets }
        : { checked: false, targets };
    },
  );

  tool(
    'read_document',
    'Read a project’s prep document in Markdown: the whole of it, or one target from get_outline (a section’s name, a scene’s or a challenge’s id such as S3, a sheet’s name, the pregenerated characters block’s name (Pregenerati) or a pregenerated character’s name; for a campaign a heading’s text). Answers the text and its hash, which replace_section and replace_sections need.',
    { title: 'Read the document', readOnly: true, idempotent: true },
    {
      projectId,
      target: requiredText(LIMITS.name).optional().describe('Omit for the whole document.'),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      const doc = await docOf(project);
      const text = readDocument(doc);
      if (args.target === undefined) return { text, hash: textHash(text) };
      const target = locate(text, await templateOfDoc(db, caller.userId, doc), args.target);
      const span = text.slice(target.from, target.to);
      return { target: target.target, kind: target.kind, title: target.title, text: span, hash: textHash(span) };
    },
  );

  tool(
    'replace_section',
    'Replace one target of a project’s prep document (a section, a scene, a challenge, a sheet, the pregenerated characters block or one pregenerated character; a heading of a campaign), heading included. Read it first with read_document and send the hash you read: if the user changed it since, the call is refused and you read it again. Keep the heading as it is (a scene or a challenge keeps its id; a character keeps its name: to add, remove or rename characters, replace the Pregenerati block); the template’s field names stay in Italian. In an adventure or a one-shot the result reports the errors and warnings before and after, and the problems in the new text: problems are reported, never refused, so fix them in later edits when you can. A snapshot of the text before the edit is kept, and the user can undo it. Counts leave out problems the user hid; results still list them, marked hidden (dismissed, or snoozed until a date): leave them alone unless the user asks.',
    { title: 'Replace a section', readOnly: false, idempotent: false, destructive: true },
    {
      projectId,
      target: requiredText(LIMITS.name).describe('The target as read_document named it.'),
      markdown: z.string().min(1, 'is required').max(MARKDOWN_MAX).describe('The new text, heading included.'),
      hash,
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      return replaceSection(kit, project, args);
    },
  );

  tool(
    'add_scene',
    'Add a scene at the end of the «Scene» section of an adventure or a one-shot, with the next id (S1, S2…). Send the title and the scene’s body without its heading; the template’s field names stay in Italian. ' +
      `The body needs, or the result reports an error: ${SCENE_REQUIRED.join('; ')}. ` +
      'The column mark after a block field’s label ({laterale} for the side column, {principale} for the main one) is optional: it sets where that field prints on this scene’s page, and without it the field prints where the template says. ' +
      'Problems never refuse the scene: it is written and the result lists them; fix them in later edits when you can. ' +
      (SCENE_RECOMMENDED.length ? `Recommended (a warning when missing): ${SCENE_RECOMMENDED.join('; ')}. ` : '') +
      'A snapshot is kept first, and the user can undo it. ' +
      'A project on another template: get_project names it, get_template lists its scene fields. ' +
      'Counts leave out problems the user hid; results still list them, marked hidden (dismissed, or snoozed until a date): leave them alone unless the user asks.',
    { title: 'Add a scene', readOnly: false, idempotent: false },
    {
      projectId,
      title: requiredText(LIMITS.name).regex(/^[^\r\n]*$/, 'must be one line'),
      markdown: z.string().max(MARKDOWN_MAX).describe('The scene’s body, without its ### heading.'),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      return addScene(kit, project, args);
    },
  );

  tool(
    'add_challenge',
    'Add a challenge at the end of the section for challenges («Sfide») of an adventure or a one-shot, with the next id after the template’s challenge prefix. Only a template whose sections include one with the role challenges has them; on any other the call is refused with no_challenge_section. ' +
      'Read the template first with get_template: `challengeFields` lists the fields, with their form and whether they are required, and `callouts` the boxes allowed in `challenge`. The labels stay in Italian, as the template writes them. ' +
      'Send the title and the challenge’s body without its heading. A field is a bold label, **Label:** text or **Label** alone; the paragraphs, lists and tables after it belong to it, up to the next label. Start the body with the read-aloud box, when the template allows one, and the first field: other text before the first field has no place. ' +
      'A scene or a place names a challenge by its id after the template’s reference marker. ' +
      'Problems never refuse the challenge: it is written and the result lists them; fix them in later edits when you can. ' +
      'A snapshot is kept first, and the user can undo it. ' +
      'Counts leave out problems the user hid; results still list them, marked hidden (dismissed, or snoozed until a date): leave them alone unless the user asks.',
    { title: 'Add a challenge', readOnly: false, idempotent: false },
    {
      projectId,
      title: requiredText(LIMITS.name).regex(/^[^\r\n]*$/, 'must be one line'),
      markdown: z.string().max(MARKDOWN_MAX).describe('The challenge’s body, without its ### heading.'),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      return addChallenge(kit, project, args);
    },
  );

  // To-do.

  tool(
    'list_todo',
    'A project’s to-do list, in order, and its progress.',
    { title: 'List the to-do items', readOnly: true, idempotent: true },
    { projectId },
    async (args) => {
      const doc = await docOf(await projectOf(args.projectId));
      return {
        ...progress(doc),
        items: readTodo(doc).map((t) => ({ text: t.text, done: t.done, note: t.note, due: t.due })),
      };
    },
  );

  tool(
    'add_todo',
    'Add items at the end of a project’s to-do list. Only the user ticks or removes items.',
    { title: 'Add to-do items', readOnly: false, idempotent: false },
    { projectId, items: z.array(requiredText(LIMITS.text)).min(1).max(20) },
    async (args) => {
      const project = await projectOf(args.projectId);
      const added = await write(project, (doc) => args.items.map((item) => ({ id: addTodo(doc, item), text: item })));
      return { added };
    },
  );

  // Inspiration.

  tool(
    'get_inspiration',
    'A project’s seed, every version with its date (the current one last), and its sources of inspiration, newest first. The seed is the user’s: read it, never rewrite it. When it is empty, update_project can fill it with the user’s idea.',
    { title: 'Get the inspiration', readOnly: true, idempotent: true },
    { projectId },
    async (args) => {
      const doc = await docOf(await projectOf(args.projectId));
      return { seed: seedVersions(doc), items: readInspiration(doc) };
    },
  );

  tool(
    'add_inspiration_item',
    'Add a source of inspiration to a project: a link or an image (with its address), a quote or a note, and why it matters for this project.',
    { title: 'Add a source of inspiration', readOnly: false, idempotent: false },
    {
      projectId,
      kind: z.enum(inspirationKinds),
      text: requiredText(LIMITS.text).describe('The title of a link or an image, the quote, or the note.'),
      url: webUrl.optional().describe('Required for a link or an image; not for a quote or a note.'),
      why: text(LIMITS.text).describe('Why it matters for this project.'),
    },
    async (args) => {
      const linked = args.kind === 'link' || args.kind === 'image';
      if (linked !== (args.url !== undefined)) {
        throw new AppError(400, 'invalid_input', linked ? 'url: is required for a link or an image.' : 'url: only a link or an image has one.');
      }
      const project = await projectOf(args.projectId);
      const item = await write(project, (doc) =>
        addInspirationItem(doc, { kind: args.kind, text: args.text, url: args.url ?? '', why: args.why, by: 'claude' }),
      );
      return { item };
    },
  );

  // Research.

  tool(
    'list_research',
    'A project’s research topics, oldest first, with their state (open, or noted once a note exists), and the headers of its research notes.',
    { title: 'List the research', readOnly: true, idempotent: true },
    { projectId },
    async (args) => {
      const doc = await docOf(await projectOf(args.projectId));
      return {
        topics: readTopics(doc),
        notes: readNotes(doc).map((n) => ({
          id: n.id,
          topic: n.topic,
          by: n.by,
          at: n.at,
          editedAt: n.editedAt,
          sources: n.sources.length,
        })),
      };
    },
  );

  tool(
    'get_research_note',
    'One research note, by its id or by its topic: summary, facts and sources.',
    { title: 'Get a research note', readOnly: true, idempotent: true },
    {
      projectId,
      noteId: id.optional(),
      topic: requiredText(LIMITS.name).optional(),
    },
    async (args) => {
      if ((args.noteId === undefined) === (args.topic === undefined)) {
        throw new AppError(400, 'invalid_input', 'Send noteId or topic, one of the two.');
      }
      const notes = readNotes(await docOf(await projectOf(args.projectId)));
      const note = notes.find((n) => (args.noteId !== undefined ? n.id === args.noteId : sameName(n.topic, args.topic!)));
      if (!note) throw new AppError(404, 'not_found', 'No research note with that id or topic. list_research shows them.');
      return { note };
    },
  );

  tool(
    'save_research_note',
    'Save what you researched on a topic: a summary, the facts, and the sources with the date you read them. Creates the note, or replaces the summary, facts and sources of the note on the same topic; the topic is then marked noted.',
    { title: 'Save a research note', readOnly: false, idempotent: true },
    {
      projectId,
      topic: requiredText(LIMITS.name),
      summary: text(LIMITS.summary),
      facts: list,
      sources: z
        .array(
          z.strictObject({
            title: requiredText(LIMITS.name),
            url: webUrl,
            accessed: z.union([z.literal(''), z.iso.date()]).describe('YYYY-MM-DD, or empty when not known.'),
          }),
        )
        .max(LIMITS.sources),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      return write(project, (doc) =>
        saveNote(doc, { topic: args.topic, summary: args.summary, facts: args.facts, sources: args.sources, by: 'claude' }),
      );
    },
  );

  tool(
    'add_research_topic',
    'Add topics to research to a project. A topic already there, compared without case or accents, is skipped and named.',
    { title: 'Add research topics', readOnly: false, idempotent: true },
    { projectId, names: z.array(requiredText(LIMITS.name)).min(1).max(20) },
    async (args) => {
      const project = await projectOf(args.projectId);
      return write(project, (doc) => {
        const added: ResearchTopic[] = [];
        const skipped: string[] = [];
        for (const name of args.names) {
          const topic = addTopic(doc, name);
          if (topic) added.push(topic);
          else skipped.push(name);
        }
        return { added, skipped };
      });
    },
  );

  // The brainstorm log.

  tool(
    'get_brainstorm_log',
    `A project’s brainstorm log, newest entry first: what earlier chats decided. ${READ_LOG_FIRST}`,
    { title: 'Get the brainstorm log', readOnly: true, idempotent: true },
    { projectId, limit: z.number().int().min(1).max(50).optional().describe('At most this many entries; 10 when omitted.') },
    async (args) => {
      const entries = readLog(await docOf(await projectOf(args.projectId)));
      return { entries: entries.slice(0, args.limit ?? 10), total: entries.length };
    },
  );

  tool(
    'add_brainstorm_entry',
    'Write one entry at the end of a brainstorm about a project: a title, the ideas, the decisions, the rejected ideas each with why, and the open questions. It is dated now, and the next chat reads it first. Send date only when the entry is from another day, such as when copying an older note into the log.',
    { title: 'Add a brainstorm entry', readOnly: false, idempotent: false },
    {
      projectId,
      title: requiredText(LIMITS.name),
      ideas: list,
      decisions: list,
      rejected,
      questions: list,
      date: logDate.optional(),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      const at = args.date === undefined ? undefined : entryDate(args.date);
      const entry = await write(project, (doc) =>
        addLogEntry(doc, {
          title: args.title,
          ideas: args.ideas,
          decisions: args.decisions,
          rejected: args.rejected,
          questions: args.questions,
          by: 'claude',
          ...(at !== undefined && { at }),
        }),
      );
      return { entry };
    },
  );

  const templates = () => accountTemplates(db, caller.userId);
  const kit: ToolKit = {
    tool,
    projectOf,
    docOf,
    write,
    templates,
    db,
    sync,
    caller,
    starter,
    schemas: { id, projectId, requiredText, text, list, rejected, hash },
  };
  registerProjectTools(kit);
  registerEditTools(kit);
  registerBoardTools(kit);
  registerTemplateTools(kit);
  registerHistoryTools(kit);
}
