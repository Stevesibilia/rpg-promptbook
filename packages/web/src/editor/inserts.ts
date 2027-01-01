import {
  columnMark,
  scenePartOf,
  templateColumn,
  type AdventureTemplate,
  type CalloutDefinition,
  type Model,
  type Scene,
  type SheetKindDefinition,
  type TextEdit,
} from 'promptbook-format';

// Every insert of design decision 8, shared by This scene, the `/` menu and
// the palette so each writes the same text. Labels, callout types, the
// references marker, the reactions table's first header and the scene id
// prefix come from the template.

// Where the read-aloud box goes among the scene fields: after the field with
// the mustHave role, whatever the template calls it (template-registry design
// decision 1).
export const readAloudAfter = (template: AdventureTemplate): string | undefined =>
  template.sceneFields.find((f) => f.role === 'mustHave')?.label;

// The template has no data for the reactions table's second header yet
// (design decision 8); the starting document writes the same one.
import { REACTIONS_THEN } from 'promptbook-project';
import { challengePrefix } from './challenges.js';
export { REACTIONS_THEN };

// What holds the cursor: a scene, or a challenge (challenge-pages design
// decision D9).
export type UnitKind = 'scene' | 'challenge';

export type Insert =
  // A missing field of a scene or a challenge, in template order; `unit` is
  // the scene when left out.
  | { kind: 'field'; label: string; unit?: UnitKind }
  // The read-aloud row of This scene: the box in its template slot.
  | { kind: 'readAloud'; unit?: UnitKind }
  // A callout as its own block after the cursor's block.
  | { kind: 'callout'; callout: CalloutDefinition }
  // The references marker, at the cursor on its own line.
  | { kind: 'sheetRef' }
  // The reactions table after the cursor's block.
  | { kind: 'reactions' }
  // A new scene heading with the next free number, at the cursor's line.
  | { kind: 'scene' }
  // A new challenge heading with the next free number and the fields a
  // challenge needs, at the cursor's line.
  | { kind: 'challenge' }
  // A sheet of a kind of the project's game system, under «Schede».
  | { kind: 'sheet'; sheetKind: SheetKindDefinition };

export interface InsertContext {
  // The text the model was read from.
  text: string;
  model: Model;
  template: AdventureTemplate;
  // The cursor.
  pos: number;
  // The `/` menu's line: the block replaces this range instead of going where
  // the insert would put it.
  at?: { from: number; to: number };
}

export interface Placed {
  edit: TextEdit;
  // The cursor once the edit is applied: where the user types next.
  cursor: number;
  // Set for the references marker: open the sheet names' completion.
  complete?: 'sheets';
}

// The scene or the challenge holding `pos`, from its heading to the end of its
// content.
export function unitAt(model: Model, pos: number): { kind: UnitKind; unit: Scene } | null {
  const holds = (s: Scene) => s.headingRange.start.offset <= pos && pos <= s.range.end.offset;
  const scene = model.scenes.find(holds);
  if (scene) return { kind: 'scene', unit: scene };
  const challenge = model.challenges.find(holds);
  return challenge ? { kind: 'challenge', unit: challenge } : null;
}

// What an insert writes, and where in it the cursor goes.
export function insertText(what: Insert, template: AdventureTemplate, model?: Model): { text: string; cursor: number } {
  const end = (text: string) => ({ text, cursor: text.length });
  switch (what.kind) {
    case 'field': {
      if (what.unit === 'challenge') return end(challengeField(template, what.label));
      const field = template.sceneFields.find((f) => f.label === what.label);
      if (field?.form !== 'block') return end(`**${what.label}:** `);
      // A block field the scene page places carries the template's column
      // (template-placement design decision A7).
      const part = scenePartOf(field.role);
      const mark = part ? ` ${columnMark(templateColumn(template, part))}` : '';
      return end(`**${what.label}**${mark}\n\n- `);
    }
    case 'readAloud': {
      const callout = readAloudOf(template, what.unit);
      return callout ? insertText({ kind: 'callout', callout }, template) : end('');
    }
    case 'callout': {
      const { type, meta, title } = what.callout;
      const header = `> [!${meta ? `${type}|${meta}` : type}]`;
      // A callout with a title takes the cursor on its header line.
      return title === 'none' ? end(`${header}\n> `) : { text: `${header} \n> `, cursor: header.length + 1 };
    }
    case 'sheetRef':
      return end(`${template.references.marker} `);
    case 'reactions': {
      const head = `| ${template.tables.reactions.firstHeader}… | ${REACTIONS_THEN} |\n| --- | --- |\n| `;
      return { text: `${head} |  |`, cursor: head.length };
    }
    case 'scene':
      return end(`### ${template.ids.scene}${model ? nextSceneNumber(model, template) : 1}. `);
    case 'challenge': {
      const heading = `### ${challengePrefix(template) ?? ''}${model ? nextChallengeNumber(model, template) : 1}. `;
      const fields = (template.challengeFields ?? []).filter((f) => f.requirement !== 'optional');
      return { text: [heading, ...fields.map((f) => challengeField(template, f.label))].join('\n\n'), cursor: heading.length };
    }
    case 'sheet':
      return { text: sheetText(what.sheetKind, template), cursor: '### '.length };
  }
}

// An empty challenge field. It takes no column mark: a mark does nothing in a
// challenge (challenge-pages design decision D4).
function challengeField(template: AdventureTemplate, label: string): string {
  const field = template.challengeFields?.find((f) => f.label === label);
  return field?.form === 'block' ? `**${label}**\n\n- ` : `**${label}:** `;
}

// A sheet of a kind (design D9): the heading to name, the type key, then the
// kind's required and recommended keys in its order, each waiting for its
// value.
export function sheetText(kind: SheetKindDefinition, template: AdventureTemplate): string {
  const typeKey = template.sheets.keys.find((k) => k.role === 'type')?.key ?? 'Tipo';
  const keys = kind.fields.filter((f) => f.requirement !== 'optional').map((f) => `- **${f.key}:** `);
  return ['### ', '', `- **${typeKey}:** ${kind.name}`, ...keys].join('\n');
}

// The template's read-aloud box; a template may have none (template-editor
// design decision 12). In a challenge, the one allowed there.
export function readAloudOf(template: AdventureTemplate, unit: UnitKind = 'scene'): CalloutDefinition | undefined {
  return template.callouts.find((c) => c.role === 'readAloud' && (unit === 'scene' || c.allowedIn.includes(unit)));
}

// One more than the highest scene number in use.
export const nextSceneNumber = (model: Model, template: AdventureTemplate): number =>
  nextNumber(model.scenes, template.ids.scene);

// One more than the highest challenge number in use.
export const nextChallengeNumber = (model: Model, template: AdventureTemplate): number =>
  nextNumber(model.challenges, challengePrefix(template) ?? '');

function nextNumber(units: readonly Scene[], prefix: string): number {
  let highest = 0;
  for (const { id } of units) {
    if (!id?.startsWith(prefix)) continue;
    const n = Number(id.slice(prefix.length));
    if (Number.isInteger(n) && n > highest) highest = n;
  }
  return highest + 1;
}

// Where an insert goes and what it writes; null when it needs a scene or a
// challenge and the cursor is in none, and for a challenge's insert outside
// the challenges.
export function placeInsert(what: Insert, ctx: InsertContext): Placed | null {
  const { text, model, template, pos, at } = ctx;
  // Nothing to write for a box the template does not have.
  if (what.kind === 'readAloud' && !readAloudOf(template, what.unit)) return null;
  // Listed from an older analysis, the challenge or its section may be gone.
  if (what.kind === 'challenge' && !inChallenges(model, template, pos)) return null;
  const held = unitAt(model, pos);
  if ((what.kind === 'field' || what.kind === 'readAloud') && what.unit === 'challenge' && held?.kind !== 'challenge') return null;
  const { text: block, cursor } = insertText(what, template, model);
  const lines = linesOf(text);

  if (at) {
    const gap = around(lines, at.from, at.to);
    return finish(text, gap, block, cursor, what);
  }

  switch (what.kind) {
    case 'field':
    case 'readAloud': {
      if (!held || held.kind !== (what.unit ?? 'scene')) return null;
      const label = what.kind === 'field' ? what.label : null;
      const gap =
        held.kind === 'challenge'
          ? challengeGap(lines, held.unit, template, label)
          : after(lines, slotAnchor(held.unit, template, label));
      return finish(text, gap, block, cursor, what);
    }
    case 'callout':
    case 'reactions':
    case 'sheet':
      return finish(text, afterBlockAt(lines, pos), block, cursor, what);
    case 'sheetRef': {
      const line = lines.at(pos);
      // On the cursor's line when it is empty, else on a new line after it.
      if (line.blank)
        return {
          edit: { from: line.from, to: line.to, insert: block },
          cursor: line.from + cursor,
          complete: 'sheets',
        };
      return {
        edit: { from: line.to, to: line.to, insert: `\n${block}` },
        cursor: line.to + 1 + cursor,
        complete: 'sheets',
      };
    }
    case 'scene':
    case 'challenge': {
      const line = lines.at(pos);
      return finish(text, around(lines, line.from, line.to), block, cursor, what);
    }
  }
}

// The template order of a scene, with the read-aloud box as a slot of its
// own; `null` stands for that slot.
function slots(template: AdventureTemplate): (string | null)[] {
  const labels = template.sceneFields.map((f) => f.label);
  const after = readAloudAfter(template);
  const i = after === undefined ? -1 : labels.indexOf(after);
  return i < 0 ? [...labels, null] : [...labels.slice(0, i + 1), null, ...labels.slice(i + 1)];
}

// Where a missing field (or the read-aloud box, for `null`) goes: the end of
// the last present one that comes before it in template order, or the end
// of the heading line.
function slotAnchor(scene: Scene, template: AdventureTemplate, label: string | null): number {
  const order = slots(template);
  const target = order.indexOf(label);
  const endOf = (slot: string | null): number | null => {
    if (slot === null) {
      const last = scene.readAlouds.at(-1);
      const box = last ? scene.boxes.find((b) => b.id === last) : undefined;
      return box ? box.range.end.offset : null;
    }
    const field = scene.fields.find((f) => f.known && f.label === slot);
    return field ? field.range.end.offset : null;
  };
  for (let i = target - 1; i >= 0; i--) {
    const end = endOf(order[i]!);
    if (end !== null) return end;
  }
  return scene.headingRange.end.offset;
}

// Whether `pos` is in the section with the role challenges.
function inChallenges(model: Model, template: AdventureTemplate, pos: number): boolean {
  if (challengePrefix(template) === null) return false;
  const section = model.sections.find((s) => s.role === 'challenges');
  return !!section && section.headingRange.start.offset <= pos && pos <= section.range.end.offset;
}

// Where a missing field of a challenge goes: the end of the last present one
// that comes before it in the template. Without one it goes before the first
// field, after what opens the challenge: a field takes whatever follows it up
// to the next label, so written any higher it would take text that is not its
// own. The read-aloud box (`null`) goes first, after the heading.
function challengeGap(lines: Lines, challenge: Scene, template: AdventureTemplate, label: string | null): Gap {
  if (label === null) return after(lines, challenge.headingRange.end.offset);
  const order = (template.challengeFields ?? []).map((f) => f.label);
  for (const earlier of order.slice(0, Math.max(0, order.indexOf(label))).reverse()) {
    const field = challenge.fields.find((f) => f.label === earlier);
    if (field) return after(lines, field.range.end.offset);
  }
  const first = challenge.fields[0];
  return first ? before(lines, first.range.start.offset) : after(lines, challenge.range.end.offset);
}

interface Line {
  from: number;
  to: number;
  blank: boolean;
}

function linesOf(text: string) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  const line = (n: number): Line => {
    const from = starts[n]!;
    const to = n + 1 < starts.length ? starts[n + 1]! - 1 : text.length;
    return { from, to, blank: text.slice(from, to).trim() === '' };
  };
  const indexAt = (pos: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  return { count: starts.length, line, indexAt, at: (pos: number) => line(indexAt(pos)), length: text.length };
}

type Lines = ReturnType<typeof linesOf>;

// The whitespace between two pieces of content: from the end of the last
// non-blank line before it (0 at the top) to the start of the first
// non-blank line after it (the end at the bottom).
interface Gap {
  before: number;
  after: number;
}

// The gap around the lines from `from` to `to`, which it replaces.
function around(lines: Lines, from: number, to: number): Gap {
  let first = lines.indexAt(from) - 1;
  while (first >= 0 && lines.line(first).blank) first--;
  let last = lines.indexAt(to) + 1;
  while (last < lines.count && lines.line(last).blank) last++;
  return {
    before: first >= 0 ? lines.line(first).to : 0,
    after: last < lines.count ? lines.line(last).from : lines.length,
  };
}

// The gap after the line holding `pos`.
function after(lines: Lines, pos: number): Gap {
  const n = lines.indexAt(pos);
  let next = n + 1;
  while (next < lines.count && lines.line(next).blank) next++;
  return { before: lines.line(n).to, after: next < lines.count ? lines.line(next).from : lines.length };
}

// The gap before the line holding `pos`.
function before(lines: Lines, pos: number): Gap {
  const n = lines.indexAt(pos);
  let previous = n - 1;
  while (previous >= 0 && lines.line(previous).blank) previous--;
  return { before: previous >= 0 ? lines.line(previous).to : 0, after: lines.line(n).from };
}

// The gap after the cursor's block, the run of non-blank lines holding it;
// on a blank line, the gap that line is in.
function afterBlockAt(lines: Lines, pos: number): Gap {
  let n = lines.indexAt(pos);
  if (lines.line(n).blank) return around(lines, lines.line(n).from, lines.line(n).to);
  while (n + 1 < lines.count && !lines.line(n + 1).blank) n++;
  return after(lines, lines.line(n).to);
}

// Fills a gap with the block and exactly one blank line on each side (none
// at the top, the text's own final newline at the bottom), as one edit
// spanning only what changes.
function finish(text: string, { before, after }: Gap, block: string, cursor: number, what: Insert): Placed {
  const old = text.slice(before, after);
  const head = before > 0 ? '\n\n' : '';
  const tail = after < text.length ? '\n\n' : old.includes('\n') ? '\n' : '';
  const insert = head + block + tail;
  let start = 0;
  while (start < old.length && start < insert.length && old[start] === insert[start]) start++;
  let end = 0;
  while (
    end < old.length - start &&
    end < insert.length - start &&
    old[old.length - 1 - end] === insert[insert.length - 1 - end]
  )
    end++;
  return {
    edit: { from: before + start, to: after - end, insert: insert.slice(start, insert.length - end) },
    cursor: before + head.length + cursor,
    ...(what.kind === 'sheetRef' ? { complete: 'sheets' as const } : {}),
  };
}
