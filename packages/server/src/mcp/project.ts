import type { Template, TemplateRef, TextEdit } from 'promptbook-format';
import {
  addSeedVersion,
  currentSeed,
  FrontMatterError,
  frontMatterEdits,
  LIMITS,
  readDocument,
  readHidden,
  readMeta,
  setStatus,
  setSystem,
  setTitle,
  statuses,
  templateOf,
  type FrontMatterValue,
  type Status,
} from 'promptbook-project';
import type * as Y from 'yjs';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { openLiveDocument } from '../live.js';
import type { ProjectRow } from '../projects.js';
import { insertSnapshot, pruneClaudeSnapshots, snapshotThenWrite } from '../snapshots.js';
import { accountTemplates } from '../templates.js';
import { check } from './edits.js';
import { ToolRefusal } from './errors.js';
import type { ToolKit } from './tools.js';

// A project's details as a tool (claude-document-edits design decisions D1 to
// D4): the title, the status and the front matter's fields in one
// transaction, with a snapshot first only when the text changes.

const KEYS_MAX = 30;

// A seed as a tool takes it: the length the app's New project dialog takes.
export const seedText = z.string().trim().min(1, 'is required').max(10_000);

interface Details {
  title?: string | undefined;
  status?: Status | undefined;
  frontMatter?: Record<string, FrontMatterValue> | undefined;
  seed?: string | undefined;
}

// What a call changes, read against the project's template.
interface Changes {
  // The front matter's keys, the title's included.
  keys: Map<string, FrontMatterValue>;
  // The metadata's system, when the call changes it.
  system: string | undefined;
}

function changesOf(details: Details, template: Template): Changes {
  const keys = new Map<string, FrontMatterValue>();
  let system: string | undefined;
  const title = template.meta.find((k) => k.role === 'title')?.key;
  if (details.title !== undefined && title !== undefined) keys.set(title, details.title);
  for (const [key, value] of Object.entries(details.frontMatter ?? {})) {
    const definition = template.meta.find((k) => k.key === key);
    if (!definition) {
      const valid = template.meta.filter((k) => k.role !== 'title').map((k) => k.key);
      throw new ToolRefusal(
        400,
        'unknown_key',
        `The project’s template has no front matter key «${key}». Valid keys: ${valid.join(', ') || 'none'}.`,
        { keys: valid },
        'frontMatter',
      );
    }
    if (definition.role === 'title') {
      throw new ToolRefusal(400, 'invalid_input', `«${key}» is the project’s title: send it as title.`, undefined, 'frontMatter');
    }
    if (definition.role === 'system') {
      if (Array.isArray(value)) {
        throw new ToolRefusal(400, 'invalid_input', `«${key}» is the game system: send one text, not a list.`, undefined, 'frontMatter');
      }
      system = (value as string | null) ?? '';
    }
    keys.set(key, value);
  }
  return { keys, system };
}

const sameRef = (a: TemplateRef, b: TemplateRef) => a.id === b.id && a.version === b.version;

async function updateProject({ db, sync, caller }: ToolKit, project: ProjectRow, details: Details) {
  const extra = await accountTemplates(db, caller.userId);
  // The seed is the user's once it has text (claude-seed design D2); the same
  // text again is no change.
  const seedFree = (doc: Y.Doc) =>
    details.seed === undefined || currentSeed(doc).trim() === '' || currentSeed(doc) === details.seed;
  // Everything a call can refuse is refused here, before anything changes.
  const plan = (doc: Y.Doc) => {
    if (!seedFree(doc)) {
      throw new ToolRefusal(
        409,
        'seed_exists',
        'The project already has a seed, which only the user changes, in the app. Nothing changed.',
        undefined,
        'seed',
      );
    }
    const meta = readMeta(doc);
    const template = templateOf(meta, extra);
    const { keys, system } = changesOf(details, template);
    let edits: TextEdit[];
    try {
      edits = keys.size > 0 ? frontMatterEdits(readDocument(doc), keys, template.meta.map((k) => k.key)) : [];
    } catch (error) {
      if (!(error instanceof FrontMatterError)) throw error;
      throw new ToolRefusal(409, 'invalid_front_matter', `${error.message} Nothing changed.`);
    }
    return { ref: meta.template, template, system, previousTitle: meta.title, edits };
  };
  const writeMeta = (doc: Y.Doc, system: string | undefined) => {
    if (details.title !== undefined) setTitle(doc, details.title);
    if (details.status !== undefined) setStatus(doc, details.status);
    if (system !== undefined) setSystem(doc, system);
    if (details.seed !== undefined) addSeedVersion(doc, details.seed);
  };

  const live = await openLiveDocument(sync, project.id, caller.userId);
  try {
    let snapshotId: string | null = null;
    // No line to change: only the metadata, with no snapshot.
    let done = await live.transact((doc) => {
      const planned = plan(doc);
      if (planned.edits.length > 0) return null;
      writeMeta(doc, planned.system);
      return planned;
    });
    if (!done) {
      let planned!: ReturnType<typeof plan>;
      const stored = await snapshotThenWrite(db, live, {
        next: () => {
          planned = plan(live.doc);
          return planned.edits;
        },
        still: (doc) => sameRef(readMeta(doc).template, planned.ref) && seedFree(doc),
        also: (doc) => {
          // The title as it was when the write replaced it.
          planned.previousTitle = readMeta(doc).title;
          writeMeta(doc, planned.system);
        },
        snapshot: (text) =>
          insertSnapshot(db, {
            projectId: project.id,
            kind: 'claude',
            label: 'Project details',
            text,
            template: planned.template,
            tool: 'update_project',
            grantId: caller.grantId,
          }),
      });
      done = planned;
      snapshotId = stored.id;
      await pruneClaudeSnapshots(db, project.id);
    }
    const meta = readMeta(live.doc);
    const checked = check(readDocument(live.doc), done.template, readHidden(live.doc), new Date());
    return {
      id: project.id,
      title: meta.title,
      status: meta.status,
      system: meta.system,
      previousTitle: done.previousTitle,
      snapshotId,
      errors: checked?.errors ?? null,
      warnings: checked?.warnings ?? null,
    };
  } finally {
    await live.close();
  }
}

export function registerProjectTools(kit: ToolKit): void {
  const value = z.string().trim().max(LIMITS.text);
  kit.tool(
    'update_project',
    'Change a project’s title, its status, or fields of its document’s front matter, or fill its seed when it has none, any of them in one call. The title is written in the projects list and in the front matter. Front matter fields are the keys of the project’s template (get_template lists them in `meta`): a text, a list of texts, or null to remove the key; the game system’s key (sistema) also sets the project’s system. A seed that already has text is the user’s: it is refused with seed_exists. Every other line of the document stays as it is. When the text changes a snapshot is kept first, and the user can restore it from History. Refused with invalid_front_matter when the front matter cannot be read.',
    { title: 'Update a project’s details', readOnly: false, idempotent: true },
    {
      projectId: kit.schemas.projectId,
      title: kit.schemas
        .requiredText(LIMITS.name)
        .regex(/^[^\r\n]*$/, 'must be one line')
        .optional()
        .describe('The new title.'),
      status: z.enum(statuses).optional(),
      frontMatter: z
        .record(z.string(), z.union([value, z.array(value).max(LIMITS.list), z.null()]))
        .refine((fields) => Object.keys(fields).length <= KEYS_MAX, `must have at most ${KEYS_MAX} keys`)
        .optional()
        .describe('The fields to change, by key; the title goes in title.'),
      seed: seedText
        .optional()
        .describe('The user’s original idea, in the user’s own words, not improved or summed up. Only for a project with no seed.'),
    },
    async (args) => {
      if (args.title === undefined && args.status === undefined && args.seed === undefined && Object.keys(args.frontMatter ?? {}).length === 0) {
        throw new AppError(400, 'invalid_input', 'Send at least one of title, status, frontMatter and seed.');
      }
      return updateProject(kit, await kit.projectOf(args.projectId), args);
    },
  );
}
