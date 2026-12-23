import { readHidden } from 'promptbook-project';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { getSnapshot, listSnapshots, restoreSnapshot, snapshotKinds } from '../snapshots.js';
import { templateOfDoc } from '../templates.js';
import { check } from './edits.js';
import type { ToolKit } from './tools.js';

// A project's history and its end as tools (claude-history-tools design):
// Claude lists and restores snapshots as History does in the app.

const SNAPSHOTS_LIMIT = 20;

export function registerHistoryTools({ tool, projectOf, docOf, db, sync, caller, schemas }: ToolKit): void {
  const { id, projectId } = schemas;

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
}
