import { LIMITS, readHidden, readLog, updateLogEntry, type LogEntry, type LogEntryPatch } from 'promptbook-project';
import type * as Y from 'yjs';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { BIN_DAYS, binProject } from '../projects.js';
import { getSnapshot, listSnapshots, restoreSnapshot, snapshotKinds } from '../snapshots.js';
import { templateOfDoc } from '../templates.js';
import { check } from './edits.js';
import type { ToolKit } from './tools.js';

// A project's history and its end as tools (claude-history-tools design):
// Claude lists and restores snapshots as History does in the app, corrects
// the brainstorm entries it wrote, and moves a project to the bin.

const SNAPSHOTS_LIMIT = 20;
const DAY_MS = 86_400_000;

// A brainstorm entry's date as a tool takes it.
export const logDate = z
  .string()
  .max(40)
  .describe('YYYY-MM-DD, or an ISO 8601 date-time with its offset. Not in the future.');

// The date as the log stores it: a day alone is noon UTC, so that it reads as
// the same day in the owner's time zone.
export function entryDate(value: string): string {
  const day = z.iso.date().safeParse(value).success;
  if (!day && !z.iso.datetime({ offset: true }).safeParse(value).success) {
    throw new AppError(400, 'invalid_input', 'date: must be YYYY-MM-DD or an ISO 8601 date-time with its offset.');
  }
  const at = new Date(day ? `${value}T12:00:00.000Z` : value);
  if (at.getTime() > Date.now() + DAY_MS) throw new AppError(400, 'invalid_input', 'date: is in the future.');
  return at.toISOString();
}

// Refuses unless the entry is there and Claude wrote it.
function claudesEntry(doc: Y.Doc, entryId: string): void {
  const found = readLog(doc).find((e) => e.id === entryId);
  if (!found) throw new AppError(404, 'not_found', 'No brainstorm entry with that id. get_brainstorm_log shows them.');
  if (found.by !== 'claude') {
    throw new AppError(409, 'not_claudes_entry', 'The user wrote that entry: it cannot be changed from here.');
  }
}

export function registerHistoryTools({ tool, projectOf, docOf, write, db, sync, caller, schemas }: ToolKit): void {
  const { id, projectId, requiredText, list, rejected } = schemas;

  // The brainstorm log.

  tool(
    'update_brainstorm_entry',
    'Correct a brainstorm entry you wrote, its date included: send the fields to change, and the others stay. A list sent replaces the whole list. An entry the user wrote cannot be changed.',
    { title: 'Correct a brainstorm entry', readOnly: false, idempotent: true },
    {
      projectId,
      entryId: id.describe('The entry’s id, from get_brainstorm_log.'),
      title: requiredText(LIMITS.name).optional(),
      ideas: list.optional(),
      decisions: list.optional(),
      rejected: rejected.optional(),
      questions: list.optional(),
      date: logDate.optional(),
    },
    async (args) => {
      const { projectId: project, entryId, date, ...fields } = args;
      const patch: LogEntryPatch = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
      if (date !== undefined) patch.at = entryDate(date);
      if (Object.keys(patch).length === 0) {
        throw new AppError(400, 'invalid_input', 'Send at least one of title, ideas, decisions, rejected, questions, date.');
      }
      const row = await projectOf(project);
      // Checked before the live document is opened, since closing it stores it
      // and moves the project's edit time, and again inside the write.
      claudesEntry(await docOf(row), entryId);
      const entry = await write(row, (doc): LogEntry => {
        claudesEntry(doc, entryId);
        updateLogEntry(doc, entryId, patch);
        return readLog(doc).find((e) => e.id === entryId)!;
      });
      return { entry };
    },
  );

  // Snapshots.

  tool(
    'list_snapshots',
    'The snapshots of a project’s prep document, newest first, without their texts: the ones kept before each of your edits (claude) and before each restore (restore), both for 30 days, and the ones the user saved by hand (user).',
    { title: 'List the snapshots', readOnly: true, idempotent: true },
    {
      projectId,
      kind: z.enum(snapshotKinds).optional().describe('Only the snapshots of one kind.'),
      limit: z.number().int().min(1).max(50).optional().describe(`At most this many; ${SNAPSHOTS_LIMIT} when omitted.`),
    },
    async (args) => {
      const project = await projectOf(args.projectId);
      return { snapshots: await listSnapshots(db, project.id, { kind: args.kind, limit: args.limit ?? SNAPSHOTS_LIMIT }) };
    },
  );

  tool(
    'restore_snapshot',
    'Put a snapshot’s text back as the project’s prep document. It replaces the whole document, the user’s own edits made since the snapshot included; the template and the board do not change. Before calling it, tell the user which snapshot you will restore (from list_snapshots). The text it replaces is kept first as a snapshot, whose id is answered: restore that one to take the restore back.',
    { title: 'Restore a snapshot', readOnly: false, idempotent: false, destructive: true },
    { projectId, snapshotId: id.describe('The snapshot’s id, from list_snapshots.') },
    async (args) => {
      const project = await projectOf(args.projectId);
      const source = await getSnapshot(db, project.id, args.snapshotId);
      if (!source) {
        throw new AppError(404, 'not_found', 'No snapshot with that id in this project. list_snapshots shows them.');
      }
      // Everything that can fail is read before the write: a restore changes
      // neither the template nor the hides.
      const doc = await docOf(project);
      const template = await templateOfDoc(db, caller.userId, doc);
      const checked = check(source.text, template, readHidden(doc), new Date());
      const replaced = await restoreSnapshot(db, sync, project, caller.userId, source.id);
      return {
        restored: { id: source.id, label: source.label, createdAt: source.createdAt },
        snapshotId: replaced.id,
        errors: checked?.errors ?? null,
        warnings: checked?.warnings ?? null,
      };
    },
  );

  // The bin. No tool restores from it or empties it: those are the user's.

  tool(
    'trash_project',
    `Move a project to the bin. Only when the user asks to bin this project by name; never to tidy up on your own. The user can restore it from the app’s bin within ${BIN_DAYS} days; nothing here restores it. A campaign’s adventures stay and stand alone.`,
    { title: 'Move a project to the bin', readOnly: false, idempotent: false, destructive: true },
    { projectId },
    async (args) => {
      // As DELETE /api/projects/:id: to the bin, then whoever has it open is
      // told and disconnected.
      const project = await projectOf(args.projectId);
      if (!(await binProject(db, caller.userId, project.id))) {
        throw new AppError(404, 'not_found', 'No project with that id. list_projects shows the ones you can use.');
      }
      sync.closeProject(project.id);
      return { id: project.id, title: project.title, keptDays: BIN_DAYS };
    },
  );
}
