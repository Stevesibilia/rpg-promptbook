import {
  parseAdventure,
  type AdventureTemplate,
  type Model,
  type Problem,
  type Template,
  type TemplateRef,
  type TextEdit,
} from 'promptbook-format';
import {
  findTarget,
  LIMITS,
  partitionProblems,
  pickTarget,
  readHidden,
  readMeta,
  targetsOf,
  templateOf,
  type FoundTarget,
  type HiddenEntry,
  type Target,
} from 'promptbook-project';
import { z } from 'zod';
import type { Db } from '../db.js';
import { AppError } from '../errors.js';
import { editedText, openLiveDocument } from '../live.js';
import type { ProjectRow } from '../projects.js';
import { insertSnapshot, pruneClaudeSnapshots, snapshotThenWrite, textHash } from '../snapshots.js';
import type { Sync } from '../sync.js';
import { accountTemplates } from '../templates.js';
import { ToolRefusal } from './errors.js';
import type { ToolKit } from './tools.js';

// Claude's edits of the prep document by target (connector design decisions 5
// and 13, claude-document-edits design decisions D5 to D7): never over text
// Claude has not read, always after a snapshot of the text it replaces, always
// through the live document; the checks are reported, never a reason to
// refuse (#27).

export const MARKDOWN_MAX = 100_000;

// Whose edit it is and what it is written through; a ToolKit is one.
interface Caller {
  db: Db;
  sync: Sync;
  caller: { userId: string; grantId: string };
}

// A problem as a model reads it. One the user hid is still listed, marked:
// `hidden` says how, and `until` when it is a snooze (hide-problems design
// decision 6).
export interface ProblemOut {
  code: string;
  severity: Problem['severity'];
  message: string;
  line: number;
  hidden?: 'dismissed' | 'snoozed';
  until?: string;
}

const problemOut = (p: Problem, hidden: ReadonlyMap<Problem, HiddenEntry>): ProblemOut => {
  const entry = hidden.get(p);
  return {
    code: p.code,
    severity: p.severity,
    message: p.message,
    line: p.range.start.line,
    ...(entry && { hidden: entry.how }),
    ...(entry?.how === 'snoozed' && entry.until !== null && { until: entry.until }),
  };
};

export interface Check {
  // Of the problems the user has not hidden.
  errors: number;
  warnings: number;
  // Every problem, hidden ones too.
  problems: Problem[];
  // The active entry of each hidden problem.
  hidden: ReadonlyMap<Problem, HiddenEntry>;
}

// The checks of an adventure or a one-shot, with the project's template; null
// for a campaign, which is never parsed. The counts leave out the problems
// the user hid.
export function check(
  text: string,
  template: Template,
  hidden: ReadonlyMap<string, HiddenEntry>,
  now: Date,
): Check | null {
  if (template.kind === 'campaign') return null;
  const { problems } = parseAdventure(text, { template });
  const parts = partitionProblems(problems, text, hidden, now);
  return {
    errors: parts.shown.filter((p) => p.severity === 'error').length,
    warnings: parts.shown.filter((p) => p.severity === 'warning').length,
    problems,
    hidden: new Map(parts.hidden.map((h) => [h.problem, h.entry])),
  };
}

const inSpan = (from: number, to: number) => (p: Problem) => p.range.start.offset >= from && p.range.start.offset <= to;

export const CHANGED_SINCE_READ = () =>
  new AppError(409, 'changed_since_read', 'The section changed since you read it; read it again.');

const targetList = (targets: Target[]) => targets.map((t) => ({ kind: t.kind, target: t.target, title: t.title }));

// The one target a name finds, or the refusal that lists the valid ones.
export const locate = (text: string, template: Template, name: string): Target =>
  oneTarget(findTarget(text, template, name), name);

function oneTarget(found: FoundTarget, name: string): Target {
  if (found.ok) return found.target;
  const names = found.targets.map((t) => t.target).join(', ');
  if (found.error === 'unknown_target') {
    throw new ToolRefusal(
      404,
      'unknown_target',
      `There is no target «${name}» in this document. Valid targets: ${names || 'none'}.`,
      { targets: targetList(found.targets) },
      'target',
    );
  }
  throw new ToolRefusal(
    409,
    'ambiguous_target',
    `«${name}» names more than one target: ${names}. Use get_outline and name one exactly.`,
    { targets: targetList(found.targets) },
    'target',
  );
}

const isSpace = (char: string | undefined) => char === ' ' || char === '\t' || char === '\r' || char === '\n';

// Trailing blank lines and spaces dropped: a span never has them, so the
// separator after the target stays as it was. Scans, never a regex: one
// anchored at the end is quadratic on a long run of spaces.
function withoutTrailingBlanks(markdown: string): string {
  let end = markdown.length;
  while (end > 0 && isSpace(markdown[end - 1])) end--;
  return markdown.slice(0, end);
}

// Leading blank lines dropped; the spaces that indent the first line kept.
function withoutLeadingBlankLines(markdown: string): string {
  let start = 0;
  for (let i = 0; i < markdown.length && isSpace(markdown[i]); i++) {
    if (markdown[i] === '\n') start = i + 1;
  }
  return markdown.slice(start);
}

// A heading line is short; a longer one is refused before any regex sees it.
export const HEADING_LINE_MAX = 300;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

function invalidMarkdown(message: string, field = 'markdown'): ToolRefusal {
  return new ToolRefusal(400, 'invalid_markdown', message, undefined, field);
}

// The new text must open with a heading of the target's level, and for a
// scene or a challenge with the same id.
function checkHeading(markdown: string, target: Target, field?: string): void {
  const newline = markdown.indexOf('\n');
  const line = (newline === -1 ? markdown : markdown.slice(0, newline)).replace(/\r$/, '');
  if (line.length > HEADING_LINE_MAX) {
    throw invalidMarkdown(`The heading line is longer than ${HEADING_LINE_MAX} characters.`, field);
  }
  const heading = HEADING.exec(line);
  if (!heading || heading[1]!.length !== target.level) {
    throw invalidMarkdown(
      `The markdown must start with the target's heading, a level ${target.level} heading (${'#'.repeat(target.level)} …).`,
      field,
    );
  }
  // One without an id is named by its heading, which is also its title.
  if ((target.kind === 'scene' || target.kind === 'challenge') && target.target !== target.title) {
    const same = new RegExp(`^${escapeRegExp(target.target)}(?![\\p{L}\\p{N}])`, 'iu').test(heading[2]!);
    if (!same) {
      throw invalidMarkdown(`A ${target.kind} keeps its id: the heading must start with ### ${target.target}.`, field);
    }
  }
}

// What the checks say before and after an edit. Problems never refuse it:
// they are reported, and the caller fixes them in later edits.
interface Report {
  errorsBefore: number | null;
  warningsBefore: number | null;
  errors: number | null;
  warnings: number | null;
  problems: ProblemOut[];
}

// The counts before and after, and a way to list the problems of the text
// after that a test picks.
function compare(before: string, after: string, { template, hidden, now }: PlanContext) {
  const old = check(before, template, hidden, now);
  const next = check(after, template, hidden, now);
  const counts: Omit<Report, 'problems'> = {
    errorsBefore: old?.errors ?? null,
    warningsBefore: old?.warnings ?? null,
    errors: next?.errors ?? null,
    warnings: next?.warnings ?? null,
  };
  const problems = (wanted: (p: Problem) => boolean): ProblemOut[] =>
    next ? next.problems.filter(wanted).map((p) => problemOut(p, next.hidden)) : [];
  return { counts, problems };
}

function report(before: string, after: string, from: number, to: number, context: PlanContext): Report {
  const { counts, problems } = compare(before, after, context);
  return { ...counts, problems: problems(inSpan(from, to)) };
}

// After the edit, the target must read as exactly the text written, so its
// hash is the one undo checks: a new heading inside it, or a renamed one,
// would leave the edit unfindable.
function spanAfter(found: FoundTarget, from: number, to: number, field?: string): Target {
  if (!found.ok || found.target.from !== from || found.target.to !== to) {
    throw invalidMarkdown(
      'The markdown must be exactly one target: keep its heading as it is, and add no heading of the same or a higher level inside it.',
      field,
    );
  }
  return found.target;
}

export interface EditResult extends Report {
  target: string;
  title: string;
  hash: string;
  snapshotId: string;
}

// What a plan reads besides the text: the project's template, the hides as
// the open clients have them, and one clock for the whole plan.
interface PlanContext {
  template: Template;
  hidden: ReadonlyMap<string, HiddenEntry>;
  now: Date;
}

interface Planned<Result> {
  // The text to write, or its edits when they change distant parts (D11).
  write: string | TextEdit[];
  label: string;
  // The one target edited, which the user can undo; absent when the edit has
  // no single one.
  undo?: { target: string; beforeSection: string; afterHash: string };
  result: Result;
}

interface Edit<Result> {
  tool: 'replace_section' | 'add_scene' | 'add_challenge' | 'edit_section' | 'replace_sections' | 'move_section';
  // Runs on the live text and refuses by throwing.
  plan: (text: string, context: PlanContext) => Planned<Result>;
  // One attempt: a text that moved after the plan was made is
  // changed_since_read. Without it the plan is made again on the new text,
  // with every check in it.
  once?: boolean;
}

const sameRef = (a: TemplateRef, b: TemplateRef) => a.id === b.id && a.version === b.version;

// Snapshots the text the plan replaces and writes the planned text in one
// transaction.
async function apply<Result>(
  { db, sync, caller }: Caller,
  project: ProjectRow,
  { tool, plan, once = false }: Edit<Result>,
): Promise<Result & { snapshotId: string }> {
  // The account's templates, fetched before the write: the plan runs inside
  // it, on the live text and meta.
  const extra = await accountTemplates(db, caller.userId);
  const live = await openLiveDocument(sync, project.id, caller.userId);
  try {
    let planned!: Planned<Result>;
    let template!: Template;
    let ref!: TemplateRef;
    const stored = await snapshotThenWrite(db, live, {
      ...(once && { attempts: 1, moved: CHANGED_SINCE_READ }),
      next: (text) => {
        const meta = readMeta(live.doc);
        ref = meta.template;
        template = templateOf(meta, extra);
        planned = plan(text, { template, hidden: readHidden(live.doc), now: new Date() });
        return planned.write;
      },
      still: (doc) => sameRef(readMeta(doc).template, ref),
      snapshot: (text) =>
        insertSnapshot(db, {
          projectId: project.id,
          kind: 'claude',
          label: planned.label,
          text,
          template,
          tool,
          ...planned.undo,
          grantId: caller.grantId,
        }),
    });
    await pruneClaudeSnapshots(db, project.id);
    return { ...planned.result, snapshotId: stored.id };
  } finally {
    await live.close();
  }
}

const labelOf = (target: string, title: string) => (title && title !== target ? `${target} · ${title}` : target);

// The document with one target's text replaced, as replace_section and
// edit_section write it.
function planReplace(
  text: string,
  target: Target,
  markdown: string,
  context: PlanContext,
  field?: string,
): Planned<Omit<EditResult, 'snapshotId'>> {
  checkHeading(markdown, target, field);
  const next = text.slice(0, target.from) + markdown + text.slice(target.to);
  const end = target.from + markdown.length;
  const after = spanAfter(findTarget(next, context.template, target.target), target.from, end, field);
  const afterHash = textHash(markdown);
  return {
    write: next,
    label: labelOf(target.target, after.title),
    undo: { target: target.target, beforeSection: text.slice(target.from, target.to), afterHash },
    result: { target: target.target, title: after.title, hash: afterHash, ...report(text, next, target.from, end, context) },
  };
}

export function replaceSection(
  caller: Caller,
  project: ProjectRow,
  input: { target: string; markdown: string; hash: string },
): Promise<EditResult> {
  const markdown = withoutTrailingBlanks(input.markdown);
  return apply(caller, project, {
    tool: 'replace_section',
    once: true,
    plan: (text, context) => {
      const target = locate(text, context.template, input.target);
      // The caller's hash, checked against the live text every time.
      if (textHash(text.slice(target.from, target.to)) !== input.hash.toLowerCase()) throw CHANGED_SINCE_READ();
      return planReplace(text, target, markdown, context);
    },
  });
}

// Where `part` occurs in `text`, overlapping matches counted: how many times,
// and the first place. Knuth-Morris-Pratt: searching again from each match
// is quadratic on a text that repeats itself.
export function occurrences(text: string, part: string): { count: number; first: number } {
  const back = new Int32Array(part.length);
  for (let i = 1, k = 0; i < part.length; i++) {
    while (k > 0 && part.charCodeAt(i) !== part.charCodeAt(k)) k = back[k - 1]!;
    if (part.charCodeAt(i) === part.charCodeAt(k)) k++;
    back[i] = k;
  }
  let count = 0;
  let first = -1;
  for (let i = 0, k = 0; i < text.length; i++) {
    while (k > 0 && text.charCodeAt(i) !== part.charCodeAt(k)) k = back[k - 1]!;
    if (text.charCodeAt(i) === part.charCodeAt(k)) k++;
    if (k === part.length) {
      if (count++ === 0) first = i - k + 1;
      k = back[k - 1]!;
    }
  }
  return { count, first };
}

const NO_CHANGES = (message: string) => new AppError(409, 'no_changes', message);

// One passage of a target (D5). The old text is the guard, so no hash.
export function editSection(
  caller: Caller,
  project: ProjectRow,
  input: { target: string; oldText: string; newText: string },
): Promise<EditResult> {
  const { oldText, newText } = input;
  return apply(caller, project, {
    tool: 'edit_section',
    plan: (text, context) => {
      if (oldText === newText) throw NO_CHANGES('oldText and newText are the same.');
      const target = locate(text, context.template, input.target);
      const before = text.slice(target.from, target.to);
      const { count, first } = occurrences(before, oldText);
      if (count === 0) {
        throw new ToolRefusal(
          409,
          'text_not_found',
          `The old text is not in «${target.target}». Read it again with read_document and copy the passage exactly.`,
          undefined,
          'oldText',
        );
      }
      if (count > 1) {
        throw new ToolRefusal(
          409,
          'text_not_unique',
          `The old text is in «${target.target}» ${count} times. Send a longer passage that is there once.`,
          { count },
          'oldText',
        );
      }
      const markdown = withoutTrailingBlanks(before.slice(0, first) + newText + before.slice(first + oldText.length));
      if (markdown === before) throw NO_CHANGES('The edit leaves the target as it is.');
      return planReplace(text, target, markdown, context, 'newText');
    },
  });
}

export const SECTIONS_MAX = 20;
// All the texts of one call together: under the 1 MB limit of a body.
export const SECTIONS_MARKDOWN_MAX = 200_000;

export interface SectionsResult extends Omit<Report, 'problems'> {
  snapshotId: string;
  sections: { target: string; title: string; hash: string; problems: ProblemOut[] }[];
}

// A refusal about one of several targets: its message names the target and
// its field the item.
function named<T>(name: string, index: number, run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const { details, field } = error instanceof ToolRefusal ? error : {};
    const at = `sections[${index}]${field === undefined ? '' : `.${field}`}`;
    throw new ToolRefusal(error.status, error.code, `«${name}»: ${error.message}`, details, at);
  }
}

// Several targets in one write (D6): every target found and every hash
// checked on the same text first, and all of them written or none.
export function replaceSections(
  caller: Caller,
  project: ProjectRow,
  input: { target: string; markdown: string; hash: string }[],
): Promise<SectionsResult> {
  const wanted = input.map((item, index) => ({ ...item, index, markdown: withoutTrailingBlanks(item.markdown) }));
  return apply(caller, project, {
    tool: 'replace_sections',
    plan: (text, context) => {
      const { template } = context;
      const targets = targetsOf(text, template);
      const edits = wanted.map((item) =>
        named(item.target, item.index, () => {
          const target = oneTarget(pickTarget(targets, template, item.target), item.target);
          if (textHash(text.slice(target.from, target.to)) !== item.hash.toLowerCase()) throw CHANGED_SINCE_READ();
          return { ...item, target };
        }),
      );
      const inOrder = [...edits].sort((a, b) => a.target.from - b.target.from || b.target.to - a.target.to);
      inOrder.forEach(({ target }, i) => {
        const previous = inOrder[i - 1]?.target;
        if (!previous || target.from >= previous.to) return;
        const what =
          previous.from === target.from ? `«${target.target}» is there twice` : `«${target.target}» is inside «${previous.target}»`;
        throw new ToolRefusal(
          400,
          'overlapping_targets',
          `The targets overlap: ${what}. Send each part of the document once.`,
          { targets: [previous.target, target.target] },
          'sections',
        );
      });
      for (const { target, markdown, index } of edits) named(target.target, index, () => checkHeading(markdown, target));

      // Where each new text starts: the earlier ones moved it.
      const starts = new Map<number, number>();
      let moved = 0;
      for (const { target, markdown, index } of inOrder) {
        starts.set(index, target.from + moved);
        moved += markdown.length - (target.to - target.from);
      }
      const write = inOrder.map(({ target, markdown }) => ({ from: target.from, to: target.to, insert: markdown }));
      const next = editedText(text, write);
      const after = targetsOf(next, template);
      const { counts, problems } = compare(text, next, context);
      const sections = edits.map(({ target, markdown, index }) => {
        const from = starts.get(index)!;
        const end = from + markdown.length;
        const { title } = named(target.target, index, () => spanAfter(pickTarget(after, template, target.target), from, end));
        return { target: target.target, title, hash: textHash(markdown), problems: problems(inSpan(from, end)) };
      });
      const names = inOrder.map(({ target }) => target.target).join(', ');
      return {
        write,
        label: `${edits.length} ${edits.length === 1 ? 'section' : 'sections'}: ${names}`,
        result: { ...counts, sections },
      };
    },
  });
}

// What add_scene and add_challenge add, and where.
interface Unit {
  tool: 'add_scene' | 'add_challenge';
  kind: 'scene' | 'challenge';
  role: 'scenes' | 'challenges';
  units: (model: Model) => Model['scenes'];
  prefix: (template: AdventureTemplate) => string | undefined;
  // The refusal of a document without the section, or whose template has none.
  noSection: (template: AdventureTemplate) => AppError;
}

const SCENE: Unit = {
  tool: 'add_scene',
  kind: 'scene',
  role: 'scenes',
  units: (model) => model.scenes,
  prefix: (template) => template.ids.scene,
  noSection: () => new AppError(409, 'no_scene_section', 'This document has no «Scene» section to add a scene to.'),
};

const CHALLENGE: Unit = {
  tool: 'add_challenge',
  kind: 'challenge',
  role: 'challenges',
  units: (model) => model.challenges,
  prefix: (template) => template.ids.challenge,
  noSection: (template) => {
    const section = template.sections.find((s) => s.role === 'challenges');
    return new AppError(
      409,
      'no_challenge_section',
      section
        ? `This document has no «${section.name}» section to add a challenge to.`
        : `The project’s template «${template.name}» has no section for challenges.`,
    );
  },
};

type NewUnit = { title: string; markdown: string };

export const addScene = (caller: Caller, project: ProjectRow, input: NewUnit) => addUnit(caller, project, input, SCENE);

export const addChallenge = (caller: Caller, project: ProjectRow, input: NewUnit) =>
  addUnit(caller, project, input, CHALLENGE);

function addUnit(caller: Caller, project: ProjectRow, input: NewUnit, unit: Unit): Promise<EditResult> {
  const notAnAdventure = () =>
    new AppError(400, 'not_an_adventure', `A campaign has no ${unit.role}; ${unit.tool} works on adventures and one-shots.`);
  if (project.category === 'campaign') throw notAnAdventure();
  const body = withoutLeadingBlankLines(withoutTrailingBlanks(input.markdown));
  const title = input.title.trim();
  const plan = (text: string, context: PlanContext): Planned<Omit<EditResult, 'snapshotId'>> => {
    const { template } = context;
    if (template.kind !== 'adventure') throw notAnAdventure();
    const { model } = parseAdventure(text, { template });
    const section = model.sections.find((s) => s.role === unit.role);
    const prefix = unit.prefix(template);
    if (!section || prefix === undefined) throw unit.noSection(template);
    const numbered = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, 'i');
    const highest = Math.max(0, ...unit.units(model).map((s) => Number(numbered.exec(s.id ?? '')?.[1] ?? 0)));
    const id = `${prefix}${highest + 1}`;
    // After the last one, or at the end of their section.
    const targets = targetsOf(text, template);
    const place =
      targets.filter((t) => t.kind === unit.kind).at(-1) ??
      targets.find((t) => t.kind === 'section' && t.target === section.id);
    if (!place) throw new Error(`The «${section.id}» section has no span`);
    const at = place.to;
    const added = `### ${id}. ${title}${body ? `\n\n${body}` : ''}`;
    const next = `${text.slice(0, at)}\n\n${added}${text.slice(at)}`;
    const from = at + 2;
    const end = from + added.length;
    const after = spanAfter(findTarget(next, template, id), from, end);
    const reported = report(text, next, from, end, context);
    const afterHash = textHash(added);
    return {
      write: next,
      label: labelOf(id, after.title),
      undo: { target: id, beforeSection: '', afterHash },
      result: {
        target: id,
        title: after.title,
        hash: afterHash,
        ...reported,
      },
    };
  };
  return apply(caller, project, { tool: unit.tool, once: true, plan });
}

// A text without its trailing blank lines, as a target's span ends: the
// spaces that end its last line stay.
function withoutTrailingBlankLines(text: string): string {
  let end = text.length;
  for (let i = end; i > 0 && isSpace(text[i - 1]); i--) {
    if (text[i - 1] === '\n') end = i - (text[i - 2] === '\r' ? 2 : 1);
  }
  // Nothing but blanks: nothing to keep.
  return withoutTrailingBlanks(text.slice(0, end)) === '' ? '' : text.slice(0, end);
}

// The edits that put a block where it goes: one insertion and one removal,
// each with the blank lines around it made one, and the text between the two
// places left alone. `at` is outside the block, and not only blanks are
// between them. The document ends as it did.
function moveEdits(text: string, block: { from: number; to: number }, at: number): TextEdit[] {
  const eol = /\r?\n/.exec(text)?.[0] ?? '\n';
  const sep = eol + eol;
  const up = at <= block.from;
  const moved = text.slice(block.from, block.to);
  // What stays, without the blank lines around it: before both places,
  // between them, and after both.
  const [low, high] = up ? [at, block.from] : [block.from, at];
  const before = withoutTrailingBlankLines(text.slice(0, low));
  const between = text.slice(up ? low : block.to, high);
  const betweenFrom = high - withoutLeadingBlankLines(between).length;
  const betweenTo = high - between.length + withoutTrailingBlankLines(between).length;
  const rest = withoutLeadingBlankLines(text.slice(up ? block.to : high));
  const last = withoutTrailingBlanks(rest) === '';
  const lead = before ? sep : '';
  const trail = last ? text.slice(withoutTrailingBlankLines(text).length) : sep;
  return [
    { from: before.length, to: betweenFrom, insert: up ? lead + moved + sep : lead },
    { from: betweenTo, to: last ? text.length : text.length - rest.length, insert: up ? trail : sep + moved + trail },
  ];
}

const overlaps = (a: Target, b: Target) => a.from < b.to && b.from < a.to;

// What a move must leave as it was: every target with its text, but for the
// headings above the moved one, whose text holds it or held it.
const contents = (text: string, targets: Target[], level: number) =>
  targets
    .map((t) => JSON.stringify([t.kind, t.target, t.title, t.level, t.level < level ? null : text.slice(t.from, t.to)]))
    .sort();

// Problems about the order of the whole document, wherever they stand.
const ORDER_PROBLEMS = new Set(['section.order', 'section.synopsis.first']);

// A section, or a campaign's heading, moved before or after another one
// (D7), its text unchanged. The template's order stays the one the checks
// expect.
export function moveSection(
  caller: Caller,
  project: ProjectRow,
  input: { target: string; before?: string | undefined; after?: string | undefined },
): Promise<EditResult> {
  const { before, after } = input;
  if ((before === undefined) === (after === undefined)) {
    throw new AppError(400, 'invalid_input', 'Send before or after, one of the two.');
  }
  const side = before !== undefined ? 'before' : 'after';
  return apply(caller, project, {
    tool: 'move_section',
    plan: (text, context) => {
      const { template } = context;
      const targets = targetsOf(text, template);
      const find = (name: string, field: string) => {
        const target = oneTarget(pickTarget(targets, template, name), name);
        if (target.kind === 'section' || target.kind === 'heading') return target;
        throw new ToolRefusal(
          409,
          'not_movable',
          `«${target.target}» is a ${target.kind}: only whole sections move.${target.kind === 'scene' ? ' The user moves scenes in the app.' : ''}`,
          undefined,
          field,
        );
      };
      const moved = find(input.target, 'target');
      const anchor = find((before ?? after)!, side);
      if (moved.kind === 'heading' && moved.level !== anchor.level) {
        throw new ToolRefusal(
          409,
          'not_movable',
          `«${moved.target}» is a level ${moved.level} heading and «${anchor.target}» a level ${anchor.level} one: a heading moves next to one of the same level.`,
          undefined,
          side,
        );
      }
      const at = side === 'before' ? anchor.from : anchor.to;
      const block = text.slice(moved.from, moved.to);
      const gap = at <= moved.from ? text.slice(at, moved.from) : text.slice(moved.to, at);
      if (overlaps(moved, anchor) || withoutTrailingBlanks(gap) === '') {
        throw NO_CHANGES(`«${moved.target}» is already there.`);
      }
      const write = moveEdits(text, moved, at);
      const next = editedText(text, write);
      const targetsAfter = targetsOf(next, template);
      const old = contents(text, targets, moved.level);
      const now = contents(next, targetsAfter, moved.level);
      const found = pickTarget(targetsAfter, template, moved.target);
      if (!found.ok || old.length !== now.length || old.some((item, i) => item !== now[i])) {
        throw invalidMarkdown(
          'Moved there, this text would change how other parts of the document read: a code fence left open, for example. Fix the text first.',
          'target',
        );
      }
      const { from, to } = found.target;
      const { counts, problems } = compare(text, next, context);
      const inMoved = inSpan(from, to);
      return {
        write,
        label: `Moved ${moved.title}`,
        result: {
          target: moved.target,
          title: moved.title,
          hash: textHash(block),
          ...counts,
          problems: problems((p) => inMoved(p) || ORDER_PROBLEMS.has(p.code)),
        },
      };
    },
  });
}

const HIDDEN_COUNTS =
  'Counts leave out problems the user hid; results still list them, marked hidden (dismissed, or snoozed until a date): leave them alone unless the user asks.';

export function registerEditTools(kit: ToolKit): void {
  const { projectId, requiredText, hash } = kit.schemas;
  const target = requiredText(LIMITS.name).describe('The target as read_document named it.');
  const markdown = z.string().min(1, 'is required').max(MARKDOWN_MAX).describe('The new text, heading included.');

  kit.tool(
    'edit_section',
    'Replace one passage of one target of a project’s prep document (a section, a scene, a challenge, a sheet, the pregenerated characters block or one pregenerated character; a heading of a campaign), for a small change: no hash, and the rest of the target is not sent. oldText must be in the target exactly once, copied character by character from read_document, line breaks included: otherwise the call is refused with text_not_found or text_not_unique, and a longer passage makes it unique. newText may be empty, to delete the passage. The heading stays, as in replace_section. In an adventure or a one-shot the result reports the errors and warnings before and after, and the problems in the target: problems are reported, never refused. A snapshot is kept first, and the user can undo the edit. ' +
      HIDDEN_COUNTS,
    { title: 'Edit a passage', readOnly: false, idempotent: false },
    {
      projectId,
      target,
      oldText: z.string().min(1, 'is required').max(MARKDOWN_MAX).describe('The passage to replace, exactly as it is.'),
      newText: z.string().max(MARKDOWN_MAX).describe('What to write in its place.'),
    },
    async (args) => editSection(kit, await kit.projectOf(args.projectId), args),
  );

  kit.tool(
    'replace_sections',
    `Replace several targets of a project’s prep document in one call, 1 to ${SECTIONS_MAX}, each as replace_section does: its whole new text, heading included, and the hash you read. All are written, or none: when one is refused the message names it and nothing changes. Targets that overlap (the Pregenerati block and one of its characters, a section and one of its scenes or challenges) are refused with overlapping_targets. The texts together take at most ${SECTIONS_MARKDOWN_MAX} characters. The result has the counts before and after, and each target’s new hash and problems. One snapshot is kept first for the whole call, and the user can restore it from History. ${HIDDEN_COUNTS}`,
    { title: 'Replace several sections', readOnly: false, idempotent: false, destructive: true },
    {
      projectId,
      sections: z
        .array(z.strictObject({ target, markdown, hash }))
        .min(1)
        .max(SECTIONS_MAX)
        .refine(
          (sections) => sections.reduce((n, item) => n + item.markdown.length, 0) <= SECTIONS_MARKDOWN_MAX,
          `the texts must be at most ${SECTIONS_MARKDOWN_MAX} characters together`,
        ),
    },
    async (args) => replaceSections(kit, await kit.projectOf(args.projectId), args.sections),
  );

  kit.tool(
    'move_section',
    'Move a whole section of an adventure or a one-shot before or after another section, or a heading of a campaign (##, or ### with what is under it) before or after one of the same level, with its text unchanged. Send before or after, one of the two. Scenes, challenges, sheets and pregenerated characters are refused with not_movable: scenes keep their ids, and the user moves them in the app. The project’s template decides the order of the sections: one out of that order is moved all the same and reported as a section.order error; to change the order for good, change it in the template. The result has the counts before and after, the problems in the moved section and any problem of order. A snapshot is kept first, and the user can restore it from History. ' +
      HIDDEN_COUNTS,
    { title: 'Move a section', readOnly: false, idempotent: false },
    {
      projectId,
      target: requiredText(LIMITS.name).describe('The section to move, as get_outline names it.'),
      before: requiredText(LIMITS.name).optional().describe('The section to put it before.'),
      after: requiredText(LIMITS.name).optional().describe('The section to put it after.'),
    },
    async (args) => moveSection(kit, await kit.projectOf(args.projectId), args),
  );
}
