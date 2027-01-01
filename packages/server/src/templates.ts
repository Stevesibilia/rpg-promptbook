import { randomInt, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  defaultTemplateRef,
  defineTemplate,
  implicitTemplateRef,
  inheritUids,
  lockViolations,
  resolveTemplate,
  TemplateError,
  type Template,
  type TemplateInput,
  type TemplateRef,
} from 'promptbook-format';
import { readMeta, templateKindOf, templateOf, type Category, type Settings } from 'promptbook-project';
import type * as Y from 'yjs';
import type { Db, Queryable } from './db.js';
import { AppError } from './errors.js';

// The account's document templates (template-editor design decisions 1 to 4):
// one row per version, never updated. Every reader of a project's document
// resolves its template among these and the built-ins.

export interface StoredTemplate {
  id: string;
  version: number;
  body: Template;
  note: string;
  createdAt: string;
}

interface Row {
  id: string;
  version: number;
  body: unknown;
  note: string;
  created_at: Date;
}

// A new template's id: "t-" and ten lower-case base-36 characters. Never a
// built-in's id, which has no such prefix, so resolveTemplate's order (the
// account's first) cannot shadow a built-in.
const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';
export const TEMPLATE_ID = /^t-[0-9a-z]{10}$/;
export const newTemplateId = (): string =>
  `t-${Array.from({ length: 10 }, () => ID_CHARS[randomInt(ID_CHARS.length)]).join('')}`;

// A stored body as a template, or null when it no longer validates (a body
// stored by a later version of the app, say). Never throws.
function readBody(row: Pick<Row, 'id' | 'version' | 'body'>): Template | null {
  try {
    return defineTemplate(row.body as TemplateInput);
  } catch (error) {
    console.warn(`Skipping the stored template ${row.id}@${row.version}: ${(error as Error).message}`);
    return null;
  }
}

const toStored = (row: Row, body: Template): StoredTemplate => ({
  id: row.id,
  version: row.version,
  body,
  note: row.note,
  createdAt: row.created_at.toISOString(),
});

// Every version of every template of the account, by id then version. A
// body that does not validate is left out.
export async function listTemplates(db: Queryable, userId: string): Promise<StoredTemplate[]> {
  const rows = await db.query<Row>(
    'select id, version, body, note, created_at from document_templates where user_id = $1 order by id, version',
    [userId],
  );
  return rows.flatMap((row) => {
    const body = readBody(row);
    return body ? [{ id: row.id, version: row.version, body, note: row.note, createdAt: row.created_at.toISOString() }] : [];
  });
}

// Every version of one of the account's templates, oldest first; none for a
// built-in or an id the account does not hold.
export async function templateVersions(db: Queryable, userId: string, id: string): Promise<StoredTemplate[]> {
  if (!TEMPLATE_ID.test(id)) return [];
  const rows = await db.query<Row>(
    'select id, version, body, note, created_at from document_templates where user_id = $1 and id = $2 order by version',
    [userId, id],
  );
  return rows.flatMap((row) => {
    const body = readBody(row);
    return body ? [toStored(row, body)] : [];
  });
}

// The account's templates as the readers take them (`extra`). With a ref,
// only that one version, for the readers of one project: one row by primary
// key, none when the account does not hold it (a built-in, or a deleted
// template), and the reader then falls back as templateOf does.
export async function accountTemplates(db: Queryable, userId: string, ref?: TemplateRef): Promise<Template[]> {
  const rows = ref
    ? await db.query<Row>('select id, version, body from document_templates where user_id = $1 and id = $2 and version = $3', [
        userId,
        ref.id,
        ref.version,
      ])
    : await db.query<Row>('select id, version, body from document_templates where user_id = $1 order by id, version', [
        userId,
      ]);
  return rows.flatMap((row) => readBody(row) ?? []);
}

// The template a project's document records, among the account's and the
// built-ins, falling back as templateOf does.
export async function templateOfDoc(db: Queryable, userId: string, doc: Y.Doc): Promise<Template> {
  const meta = readMeta(doc);
  return templateOf(meta, await accountTemplates(db, userId, meta.template));
}

// The latest version of one of the account's templates, or null.
export async function latestTemplate(db: Queryable, userId: string, id: string): Promise<Template | null> {
  const row = await db.queryOne<Row>(
    'select id, version, body from document_templates where user_id = $1 and id = $2 order by version desc limit 1',
    [userId, id],
  );
  return row ? readBody(row) : null;
}

// The template a new project starts from (design decision 6): the one asked
// for, which must be the account's or a built-in and of the category's kind
// (else template_unknown); else the kind's default from the settings at its
// latest version; else the kind's built-in.
export async function templateForNewProject(
  db: Queryable,
  userId: string,
  category: Category,
  settings: Pick<Settings, 'defaultTemplates'>,
  ref?: TemplateRef,
): Promise<Template> {
  const kind = templateKindOf(category);
  if (ref) {
    const found = resolveTemplate(ref, await accountTemplates(db, userId, ref));
    if (found?.kind !== kind) {
      throw new AppError(400, 'template_unknown', `template: is not one of your ${kind} templates or a built-in.`);
    }
    return found;
  }
  const builtin = resolveTemplate(defaultTemplateRef(kind))!;
  const id = settings.defaultTemplates[kind];
  // A built-in's id (its latest version, the kind's default), or a value no
  // client writes.
  if (!TEMPLATE_ID.test(id)) return builtin;
  const latest = await latestTemplate(db, userId, id);
  return latest?.kind === kind ? latest : builtin;
}

// The account's projects per "<id>@<version>", built-ins included; a row
// that records no template counts as the built-in it was made with
// (implicitTemplateRef: avventura@1, campagna@1). Projects in the bin
// count too, so restoring one never meets a deleted template
// (template-editor design decision 17).
export async function templateUsage(db: Queryable, userId: string): Promise<Record<string, number>> {
  const adventure = implicitTemplateRef('adventure');
  const campaign = implicitTemplateRef('campaign');
  const rows = await db.query<{ ref: string; count: number }>(
    `select coalesce(template_id, case when category = 'campaign' then $2::text else $3::text end) || '@' ||
            coalesce(template_version, case when category = 'campaign' then $4::int else $5::int end) as ref,
            count(*)::int as count
     from projects where owner_id = $1
     group by ref order by ref`,
    [userId, campaign.id, adventure.id, campaign.version, adventure.version],
  );
  return Object.fromEntries(rows.map((r) => [r.ref, r.count]));
}

const invalidTemplate = (error: unknown) => {
  if (error instanceof TemplateError) return new AppError(400, 'invalid_template', `body: ${error.issues.join('; ')}`);
  return error;
};

// Gives every section, scene or challenge field, callout and meta key without a uid one,
// so an own template's items pair across renames from version 1 (design
// decision 7, amended at build), and the rows a saved version adds pair from
// the next (template-connector design decision 3). A body that is not a
// template yet is copied as it is, for defineTemplate to name what is wrong.
function withUids(template: Template | Record<string, unknown>): TemplateInput {
  const copy = JSON.parse(JSON.stringify(template)) as Record<string, unknown>;
  const fill = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (item && typeof item === 'object' && !Array.isArray(item)) (item as { uid?: unknown }).uid ??= randomUUID();
    }
  };
  fill(copy.sections);
  fill(copy.meta);
  if (copy.kind === 'adventure') {
    fill(copy.sceneFields);
    fill(copy.challengeFields);
    fill(copy.callouts);
  }
  return copy as unknown as TemplateInput;
}

const UNIQUE_VIOLATION = '23505';

// One writer at a time per template, until the transaction ends: a save, a
// delete, and a project created from it (whose insert the delete's count
// must see) wait for each other.
export async function lockTemplate(tx: Queryable, userId: string, id: string): Promise<void> {
  await tx.query("select pg_advisory_xact_lock(hashtextextended('promptbook-template:' || $1 || ':' || $2, 0))", [
    userId,
    id,
  ]);
}

// Inside the transaction that inserts a project: the account's template it
// starts from is locked and still there. A built-in needs no check.
export async function holdTemplate(tx: Queryable, userId: string, template: Template): Promise<void> {
  if (!TEMPLATE_ID.test(template.id)) return;
  await lockTemplate(tx, userId, template.id);
  const row = await tx.queryOne(
    'select 1 from document_templates where user_id = $1 and id = $2 and version = $3',
    [userId, template.id, template.version],
  );
  if (!row) throw new AppError(400, 'template_unknown', 'template: is not one of your templates any more.');
}

// A copy of a built-in or of one of the account's templates, as version 1 of
// a new template with its own id and name.
export async function duplicateTemplate(db: Db, userId: string, from: TemplateRef, name: string): Promise<StoredTemplate> {
  const source = resolveTemplate(from, await accountTemplates(db, userId, from));
  if (!source) throw new AppError(400, 'template_unknown', 'from: is not one of your templates or a built-in.');
  for (let attempt = 0; ; attempt++) {
    const id = newTemplateId();
    let body: Template;
    try {
      body = defineTemplate({ ...withUids(source), id, version: 1, name, copiedFrom: source.name });
    } catch (error) {
      throw invalidTemplate(error);
    }
    try {
      const row = await db.queryOne<Row>(
        `insert into document_templates (user_id, id, version, body) values ($1, $2, 1, $3)
         returning id, version, body, note, created_at`,
        [userId, id, JSON.stringify(body)],
      );
      return toStored(row!, body);
    } catch (error) {
      // An id the account already has: draw another.
      if ((error as { code?: unknown }).code !== UNIQUE_VIOLATION || attempt > 2) throw error;
    }
  }
}

const NOT_FOUND = () => new AppError(404, 'not_found', 'Not found.');
const CONFLICT = () =>
  new AppError(409, 'template_version_conflict', 'baseVersion: is not the latest version; another save came first.');

// The next version of one of the account's templates. `baseVersion` is the
// version the editor started from: any other latest means another save came
// first. The body's id and version are the path's id and the next version;
// its kind is version 1's.
export async function saveTemplateVersion(
  db: Db,
  userId: string,
  id: string,
  { baseVersion, body, note }: { baseVersion: number; body: Record<string, unknown>; note: string },
): Promise<StoredTemplate> {
  if (!TEMPLATE_ID.test(id)) throw NOT_FOUND();
  // Locked, so a delete cannot run between reading the latest version and
  // inserting the next: the save then finds the template gone.
  return db.withTransaction(async (tx) => {
    await lockTemplate(tx, userId, id);
    const head = await tx.queryOne<{ latest: number | null; kind: string | null }>(
      `select max(version) as latest,
              (select body->>'kind' from document_templates where user_id = $1 and id = $2 and version = 1) as kind
       from document_templates where user_id = $1 and id = $2`,
      [userId, id],
    );
    if (!head || head.latest === null) throw NOT_FOUND();
    // Two saves from the same version: the second, waiting on the lock, finds
    // the first's.
    if (baseVersion !== head.latest) throw CONFLICT();
    // The base version as stored, which the locks and the changes are read
    // against; one that no longer validates has nothing to compare.
    const stored = await tx.queryOne<Pick<Row, 'id' | 'version' | 'body'>>(
      'select id, version, body from document_templates where user_id = $1 and id = $2 and version = $3',
      [userId, id, baseVersion],
    );
    const base = stored ? readBody(stored) : null;
    let template: Template;
    try {
      const parsed = defineTemplate({ ...body, id, version: head.latest + 1 } as TemplateInput);
      // A row sent back without its uid keeps the base row's, as the locks
      // pair it; the rows still without one are new.
      template = defineTemplate(withUids(base ? inheritUids(base, parsed) : parsed));
    } catch (error) {
      throw invalidTemplate(error);
    }
    if (template.kind !== head.kind) {
      throw new AppError(400, 'invalid_template', `body: kind must stay ${head.kind ?? 'as version 1 has it'}.`);
    }
    if (base) {
      const violations = lockViolations(base, template);
      if (violations.length > 0) throw new AppError(400, 'invalid_template', `body: ${violations.join('; ')}.`);
      if (sameBody(base, template)) {
        throw new AppError(400, 'no_changes', `body: is the same as version ${baseVersion}.`);
      }
    }
    const row = await tx.queryOne<Row>(
      `insert into document_templates (user_id, id, version, body, note) values ($1, $2, $3, $4, $5)
       returning id, version, body, note, created_at`,
      [userId, id, template.version, JSON.stringify(template), note],
    );
    return toStored(row!, template);
  });
}

// Two versions with the same body, the version number aside. Through JSON,
// so a key left undefined reads as absent.
function sameBody(a: Template, b: Template): boolean {
  const plain = (t: Template) => JSON.parse(JSON.stringify({ ...t, version: 0 })) as unknown;
  return isDeepStrictEqual(plain(a), plain(b));
}

// Deletes every version of one of the account's templates, refused while any
// of its projects uses one, in the bin included (design decision 17).
export async function deleteTemplate(db: Db, userId: string, id: string): Promise<void> {
  if (!TEMPLATE_ID.test(id)) throw NOT_FOUND();
  await db.withTransaction(async (tx) => {
    // A save, or a project being created from it, waits; one that came first
    // has committed, so the count below sees its project.
    await lockTemplate(tx, userId, id);
    const rows = await tx.query('select version from document_templates where user_id = $1 and id = $2', [
      userId,
      id,
    ]);
    if (rows.length === 0) throw NOT_FOUND();
    const used = await tx.queryOne<{ count: number }>(
      'select count(*)::int as count from projects where owner_id = $1 and template_id = $2',
      [userId, id],
    );
    if (used && used.count > 0) {
      throw new AppError(409, 'template_in_use', `The template is used by ${used.count} project${used.count > 1 ? 's' : ''}.`);
    }
    await tx.query('delete from document_templates where user_id = $1 and id = $2', [userId, id]);
  });
}
