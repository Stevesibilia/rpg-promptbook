// What the template reads: the model's parts in the order the PDF prints
// them, each block with its source offset and its Markdown. The template
// stays declarative; every decision about what goes where is made here.

import {
  builtinSystems,
  columnOf,
  findSystem,
  nightPartOf,
  replaceTokenCounts,
  SCENE_PARTS,
  sectionPdf,
  type AdventureTemplate,
  type Block,
  type JsonValue,
  type Model,
  type NightPart,
  type Reference,
  type Scene,
  type SceneField,
  type SceneFieldRole,
  type ScenePart,
  type Section,
  type SectionRole,
  type Sheet,
  type SheetKindField,
  type SystemDefinition,
} from 'promptbook-format';
import { tabOf } from './campaign.js';
import { licenceShort, licenceUrl } from './licence.js';

export interface LayoutOptions {
  paper: 'a4' | 'us-letter';
  // Tints become white; text, rules and borders stay.
  inkSaver: boolean;
  // False leaves out the Pregenerati part.
  pregenerated: boolean;
  // The layout template: the adventure's, or the campaign's (toCampaignLayoutInput
  // sets it).
  template: 'avventura@1' | 'campagna@1';
}

export const defaultLayoutOptions: LayoutOptions = {
  paper: 'a4',
  inkSaver: false,
  pregenerated: true,
  template: 'avventura@1',
};

export interface LayoutBox {
  role: 'readAloud' | 'handout' | 'box' | 'quote';
  // What the box prints above its content: "Da leggere", "Documento da consegnare".
  label: string | null;
  title: string | null;
  side: boolean;
}

export interface LayoutBlock {
  from: number;
  kind: Block['kind'];
  markdown: string;
  // Set on callouts and quotes; their markdown is the content.
  box: LayoutBox | null;
}

export interface LayoutPart {
  // The heading the PDF prints: the template section's (template-editor
  // design decision 20).
  title: string;
  from: number;
  blocks: LayoutBlock[];
}

export interface LayoutField {
  label: string;
  from: number;
  blocks: LayoutBlock[];
}

// A row of a threat box, drawn by its block (design D6). Text rows hold
// Markdown; keys are plain.
export type LayoutThreatRow =
  // text, choice (with the row's other columns when the kind asks), a flag
  // shown as a row, and any field its block cannot read, as written.
  | { block: 'text'; key: string; text: string }
  // line: a write-in line before the number, «PF ___ / 22».
  | { block: 'number'; key: string; text: string; line: boolean }
  // Every label of the kind, in its order; null when not written.
  | { block: 'stats'; key: string; stats: { label: string; value: string | null }[] }
  // Boxes in groups of `group` (the count when the kind sets none); marked:
  // 1-based; values: each box carries its number.
  | { block: 'boxes'; key: string; count: number; group: number; marked: number[]; values: boolean }
  // fixed: one clock named by the key; else one clock per written item.
  | { block: 'clocks'; key: string; fixed: boolean; clocks: { label: string; size: number }[] }
  | { block: 'list'; key: string; style: 'line' | 'check'; items: string[] }
  // Up to two items print as «Name: first sentence»; more print their names
  // on one line after the key (names set, items empty).
  | { block: 'list'; key: string; style: 'paras'; names: string | null; items: { name: string; text: string }[] }
  // tokens: the number the column's table gives the cell, null for none.
  | { block: 'rows'; key: string; columns: string[]; rows: { text: string; tokens: number | null }[][] }
  | { block: 'lines'; key: string; labels: string[] };

export interface LayoutThreat {
  name: string;
  // The kind's name and its subtitle fields: «Minaccia Straordinaria · branco».
  subtitle: string;
  quotes: string[];
  rows: LayoutThreatRow[];
  // The label of the sheet, for «scheda completa, p. N»; null when the sheets
  // do not print.
  sheet: string | null;
}

export interface LayoutScene {
  id: string;
  title: string;
  // Its edge tab, as an index into `tabs`; null for a scene without an id.
  tab: number | null;
  from: number;
  // The offset where the scene's source ends.
  to: number;
  // The word the header prints for the page, «Luogo»; null prints none.
  unit: string | null;
  place: LayoutField | null;
  inPlay: LayoutField | null;
  // The four fields that print in a column, the main or the side one: the
  // column of the field's mark, else the template's (design A5, A6).
  mustHave: LayoutField | null;
  happens: LayoutField | null;
  cast: LayoutField | null;
  clues: LayoutField | null;
  // The names of those fields in each column, in the order mustHave, happens,
  // cast, clues; a field the scene does not have is in neither.
  main: ScenePart[];
  side: ScenePart[];
  // The side column, after its fields.
  threats: LayoutThreat[];
  sideBoxes: LayoutBlock[];
  // The main column: every read-aloud of the scene, in the order written, then
  // its fields, then the rest.
  readAlouds: LayoutBlock[];
  handouts: LayoutBlock[];
  boxes: LayoutBlock[];
  tests: LayoutField | null;
  reactions: LayoutBlock | null;
  tables: LayoutBlock[];
  derail: LayoutField | null;
  // Under both columns.
  situation: LayoutField | null;
  decides: LayoutField | null;
  // Bold labels the template does not know, in their order.
  others: LayoutField[];
}

export interface LayoutChallengeField extends LayoutField {
  // A block field prints its label as a heading over its blocks; an inline one
  // prints it before its text, its first block when it has one.
  form: SceneField['form'];
}

// A challenge, on a page of its own like a scene (challenge-pages design
// decision 7).
export interface LayoutChallenge {
  id: string;
  title: string;
  // The Typst label its references link to; null without an id, and on a
  // challenge that repeats the id of one before it.
  label: string | null;
  tab: number | null;
  from: number;
  to: number;
  unit: string | null;
  // Full width, under the header.
  readAlouds: LayoutBlock[];
  // The side column: the field with the role `where`, then the side boxes.
  where: LayoutField | null;
  sideBoxes: LayoutBlock[];
  // The main column: every other field, known or not, in the order written,
  // then the boxes.
  fields: LayoutChallengeField[];
  handouts: LayoutBlock[];
  boxes: LayoutBlock[];
}

export interface LayoutSheet {
  // The Typst label of the sheet: "sheet-tenente-donato".
  label: string;
  title: string;
  from: number;
  blocks: LayoutBlock[];
  // Boxes and clocks shown only in the full sheet, drawn after its text (D7).
  trackers: LayoutThreatRow[];
}

export interface LayoutPregenerated {
  title: string;
  from: number;
  blocks: LayoutBlock[];
  characters: { name: string; from: number; blocks: LayoutBlock[] }[];
}

export interface LayoutOwnSection extends LayoutPart {
  newPage: boolean;
  // Empty unless the section prints with a side column.
  sideBoxes: LayoutBlock[];
}

// What a piece prints: a part of the input by its name, or nothing of its own
// («page»: a page's opening, or only sections without a role).
export type LayoutPieceKind =
  | 'opening'
  | 'night'
  | 'start'
  | 'rules'
  | 'scenes'
  | 'challenges'
  | 'clues'
  | 'npcs'
  | 'sheets'
  | 'pregenerated'
  | 'before'
  | 'page';

export interface LayoutPiece {
  kind: LayoutPieceKind;
  // Set when the piece opens a part of the PDF: the position the review
  // names, on a new page or where the piece before it ends.
  part: { from: number; id: string; label: string; newPage: boolean } | null;
  // The edge tab, as an index into `tabs`, and the footer's section from here
  // on; null keeps those of the piece before it.
  mark: { tab: number | null; section: string } | null;
  // The sections without a role that print at the end of the piece.
  own: LayoutOwnSection[];
}

export interface LayoutInput {
  options: LayoutOptions;
  // Set when the document's game system names a token mark: the numbers of
  // tokens in the texts end with TOKEN, which the template draws.
  tokens?: true;
  title: string;
  subtitle: string | null;
  author: string | null;
  copyright: string | null;
  licence: { short: string; full: string; url: string | null } | null;
  // The edge tabs, in the printed order: the opening's (`linguetta`, else
  // "Apertura"), "S1"…"Sn" for the scenes and the challenges, and the
  // references', named after the sheets section ("Schede").
  tabs: string[];
  // What prints, in order: the opening, then the document's order.
  pieces: LayoutPiece[];
  cover: {
    from: number;
    // The line above the title, and the lines under it.
    over: LayoutBlock[];
    meta: LayoutBlock[];
    synopsis: LayoutPart | null;
    backstory: LayoutPart | null;
  };
  night: {
    from: number;
    // «A colpo d'occhio» prints even when the document lacks it, unless the
    // night has nothing else to print; null too when the template has no
    // overview, and the page then starts with its first part.
    overviewTitle: string | null;
    overview: LayoutPart | null;
    // The night parts, each printed in its column (design A5, A6).
    revelations: LayoutPart | null;
    reminders: LayoutPart | null;
    clock: LayoutPart | null;
    truths: LayoutPart | null;
    // The names of the parts in the main column, in the order of the text,
    // and in the side column, «Da non perdere stasera» first, then the order
    // of the text. A part that does not print is in neither.
    main: NightPart[];
    side: NightPart[];
    // The overview's side boxes, at the end of the side column.
    sideBoxes: LayoutBlock[];
  };
  start: {
    from: number;
    strongStart: LayoutPart | null;
    sceneMap: LayoutPart | null;
  };
  // The side column holds the side boxes; without any, the rules print full
  // width.
  rules: (LayoutPart & { sideBoxes: LayoutBlock[] }) | null;
  scenes: LayoutScene[];
  challenges: LayoutChallenge[];
  references: {
    clues: LayoutPart | null;
    npcs: LayoutPart | null;
    sheetsTitle: string;
    sheets: LayoutSheet[];
    pregenerated: LayoutPregenerated | null;
    before: LayoutPart | null;
  };
}

export interface LayoutProject {
  // The project's name: the title when the front matter has none.
  title: string;
}

// The front matter keys printed above the title, and under it. The others are
// the title, the footer's, or lists that are not printed.
const OVER = ['sistema', 'formato', 'durata', 'giocatori'];
const UNDER = ['ambientazione', 'tempi', 'campagna', 'arco'];

// The scene fields the PDF places, found by their role in the template; the
// others print after them, in their order.
const PLACED: readonly SceneFieldRole[] = [
  'place',
  'inPlay',
  'mustHave',
  'cast',
  'happens',
  'clues',
  'tests',
  'derail',
  'situation',
  'decides',
];
const roleField = (template: AdventureTemplate, role: SceneFieldRole) =>
  template.sceneFields.find((f) => f.role === role)?.label;

export const text = (value: JsonValue | undefined): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const capitalised = (key: string) => key.charAt(0).toUpperCase() + key.slice(1);

export const sheetLabel = (id: string) => `sheet-${id}`;

// An id is the template's prefix, any text, and a number: only its letters and
// digits go in the label, which a Markdown link has to hold.
export const challengeLabel = (id: string) => `challenge-${id.replace(/[^\p{L}\p{N}]+/gu, '-')}`;

// Which of the references' targets print: the others are not linked.
interface Linked {
  sheets: boolean;
  challenges: boolean;
}
const ALL_LINKED: Linked = { sheets: true, challenges: true };

function boxOf(template: AdventureTemplate, block: Block): LayoutBox | null {
  if (block.kind === 'quote') return { role: 'quote', label: null, title: null, side: false };
  if (block.kind !== 'callout') return null;
  const definition =
    template.callouts.find((c) => c.type === block.type && (c.meta ?? null) === block.meta) ??
    template.callouts.find((c) => c.type === block.type && !c.meta);
  const role = definition?.role ?? 'box';
  return {
    role,
    label: role === 'readAloud' || role === 'handout' ? (definition?.label ?? null) : null,
    title: block.title,
    side: definition?.column === 'side',
  };
}

function blockOf(template: AdventureTemplate, block: Block, references: Reference[] = [], linked = ALL_LINKED): LayoutBlock {
  const from = block.range.start.offset;
  const boxed = boxOf(template, block);
  const markdown = block.kind === 'callout' || block.kind === 'quote' ? block.content : block.text;
  // A box's content does not start where the block does: its references are
  // found again in the content by their text.
  const text = boxed
    ? linkByText(template, markdown, references, linked)
    : linkReferences(template, markdown, from, references, linked);
  return { from, kind: block.kind, markdown: text, box: boxed };
}

// "→ Schede: Tenente Donato" becomes a link to the sheet's label, which the
// template prints as «→ Tenente Donato, p. 12», or plain «→ Tenente Donato»
// when the sheets do not print. "→ Sfide: S1, S3" becomes «→ S1, S3», each id
// linked to its challenge. Null for an unresolved reference, which stays as
// written.
function link(reference: Reference, linked: Linked): string | null {
  if (reference.sheet) {
    return linked.sheets ? `→ [${reference.target}](#${sheetLabel(reference.sheet)})` : `→ ${reference.target}`;
  }
  if (!reference.challenges) return null;
  return `→ ${reference.challenges.map((id) => (linked.challenges ? `[${id}](#${challengeLabel(id)})` : id)).join(', ')}`;
}

function linkReferences(
  template: AdventureTemplate,
  markdown: string,
  from: number,
  references: Reference[],
  linked: Linked,
): string {
  const inside = references
    .filter((r) => r.range.start.offset >= from && r.range.end.offset <= from + markdown.length)
    .sort((a, b) => b.range.start.offset - a.range.start.offset);
  let out = markdown;
  for (const reference of inside) {
    const start = reference.range.start.offset - from;
    const end = reference.range.end.offset - from;
    const printed = link(reference, linked);
    if (printed === null || !out.slice(start).startsWith(template.references.marker)) continue;
    out = out.slice(0, start) + printed + out.slice(end);
  }
  return out;
}

// The references of a text whose offset is not known. Each target is read
// whole, as the parser reads it, so «S1» is never found inside «S1, S3» or
// «S10».
function linkByText(template: AdventureTemplate, markdown: string, references: Reference[], linked: Linked): string {
  const written = new RegExp(
    `${escape(template.references.marker)}[ \\t]*([^\\n;)]*?)(?=[;)]|\\.(?:\\s|$)|\\n|$)`,
    'g',
  );
  return markdown.replace(written, (whole, target: string) => {
    const reference = references.find((r) => r.target === target.trim());
    return (reference && link(reference, linked)) ?? whole;
  });
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The heading of the template's section with this role, as the document
// writes it.
function headingOf(template: AdventureTemplate, role: Section['role'] | undefined, fallback: string): string {
  const section = role ? template.sections.find((s) => s.role === role) : undefined;
  return section ? (section.heading ?? section.name) : fallback;
}

function partOf(
  template: AdventureTemplate,
  section: Section | undefined,
  blocks: Block[] = section?.blocks ?? [],
  title: string = headingOf(template, section?.role, section?.heading ?? ''),
): LayoutPart | null {
  if (!section) return null;
  return { title, from: section.range.start.offset, blocks: blocks.map((b) => blockOf(template, b)) };
}

function field(template: AdventureTemplate, scene: Scene, found: SceneField | undefined, linked: Linked): LayoutField | null {
  if (!found) return null;
  const from = found.range.start.offset;
  if (found.form === 'inline') {
    // The text after the label ends where the field does.
    const textFrom = found.range.end.offset - found.text.length;
    const markdown = linkReferences(template, found.text, textFrom, scene.references, linked);
    return { label: found.label, from, blocks: [{ from, kind: 'paragraph', markdown, box: null }] };
  }
  return { label: found.label, from, blocks: found.blocks.map((b) => blockOf(template, b, scene.references, linked)) };
}

// A challenge's field: the text of an inline one, then whatever follows it. Its
// range ends after those blocks, so the references in the text are found by
// their own text.
function challengeField(template: AdventureTemplate, challenge: Scene, found: SceneField, linked: Linked): LayoutChallengeField {
  const from = found.range.start.offset;
  const blocks = found.blocks.map((b) => blockOf(template, b, challenge.references, linked));
  if (found.text) {
    const markdown = linkByText(template, found.text, challenge.references, linked);
    blocks.unshift({ from, kind: 'paragraph', markdown, box: null });
  }
  return { label: found.label, from, form: found.form, blocks };
}

// The first sentence, for the short sheet in the side column.
function firstSentence(value: string): string {
  return /^(.+?[.!?])(\s|$)/.exec(value)?.[1] ?? value;
}

// A field as its block draws it; one the block cannot read prints as written.
function threatRow(field: SheetKindField): LayoutThreatRow | null {
  const { key, value, definition } = field;
  const asText = (text: string): LayoutThreatRow | null => (text.trim() ? { block: 'text', key, text: text.trim() } : null);
  if (!value) return asText(field.text);
  switch (value.block) {
    case 'text':
      return asText(value.text);
    case 'number':
      return { block: 'number', key, text: value.text, line: definition.block === 'number' && definition.line === true };
    case 'choice': {
      const also = definition.block === 'choice' && definition.also === true;
      const more = value.columns
        .slice(1)
        .map((column, i) => (value.row[i + 1] ? `${column} ${value.row[i + 1]}` : ''))
        .filter(Boolean);
      return asText(also && more.length ? `${field.text.trim()} (${more.join(' · ')})` : field.text);
    }
    case 'stats':
      return { block: 'stats', key, stats: value.stats };
    case 'boxes': {
      const options = definition.block === 'boxes' ? definition : null;
      return {
        block: 'boxes',
        key,
        count: value.count,
        group: options?.group ?? Math.max(value.count, 1),
        marked: value.marked,
        values: options?.values === true,
      };
    }
    case 'clock':
      if (!value.clocks.length) return null;
      return {
        block: 'clocks',
        key,
        fixed: definition.block === 'clock' && definition.count.from === 'fixed',
        clocks: value.clocks.map((c) => ({ label: c.label ?? key, size: c.size })),
      };
    case 'list': {
      if (value.style !== 'paras') return value.items.length ? { block: 'list', key, style: value.style, items: value.items } : null;
      if (!value.items.length) return null;
      const many = value.items.length > 2;
      return {
        block: 'list',
        key,
        style: 'paras',
        names: many ? value.items.map((t) => t.name).join(' · ') : null,
        items: many ? [] : value.items.map((t) => ({ name: t.name, text: firstSentence(t.text) })),
      };
    }
    case 'rows': {
      const columns = definition.block === 'rows' ? definition.columns.map((c) => c.name) : [];
      const rows = value.rows.map((r) => columns.map((_, i) => r.cells[i] ?? { text: '', tokens: null }));
      return rows.length ? { block: 'rows', key, columns, rows } : null;
    }
    case 'lines':
      return { block: 'lines', key, labels: value.labels };
    case 'flag': {
      const word = definition.block === 'flag' ? definition.word : key;
      return value.on ? { block: 'text', key, text: word } : null;
    }
  }
}

// What a subtitle or a quote field prints.
function shortText(field: SheetKindField): string {
  const { value } = field;
  if (value?.block === 'flag') return value.on && field.definition.block === 'flag' ? field.definition.word : '';
  if (value?.block === 'list') return value.items.map((i) => (typeof i === 'string' ? i : i.name)).join(', ');
  return field.text.trim();
}

// The box of a sheet with a kind and no required field missing (D6).
function threat(sheet: Sheet, sheets: boolean): LayoutThreat | null {
  const kind = sheet.kind;
  if (!kind || kind.missing.length) return null;
  let subtitle = kind.kind;
  for (const field of kind.fields.filter((f) => f.show === 'sub')) {
    const part = shortText(field);
    if (part) subtitle += (field.definition.afterType ? ' ' : ' · ') + part;
  }
  return {
    name: sheet.name,
    subtitle,
    quotes: kind.fields
      .filter((f) => f.show === 'quote')
      .map(shortText)
      .filter(Boolean),
    rows: kind.fields
      .filter((f) => f.show === 'row')
      .map(threatRow)
      .filter((r): r is LayoutThreatRow => r !== null),
    sheet: sheets ? sheetLabel(sheet.id) : null,
  };
}

// The boxes and clocks a kind shows only in the full sheet (D7).
function trackers(sheet: Sheet): LayoutThreatRow[] {
  return (sheet.kind?.fields ?? [])
    .filter((f) => f.show === 'none' && (f.block === 'boxes' || f.block === 'clock') && f.value)
    .map(threatRow)
    .filter((r): r is LayoutThreatRow => r !== null);
}

function scene(template: AdventureTemplate, model: Model, found: Scene, linked: Linked, tab: number | null): LayoutScene {
  const byRole = (role: SceneFieldRole) => {
    const label = roleField(template, role);
    return label === undefined ? undefined : found.fields.find((f) => f.label === label);
  };
  const get = (role: SceneFieldRole) => field(template, found, byRole(role), linked);
  const cast = roleField(template, 'cast');
  const placed = new Set(PLACED.map((role) => roleField(template, role)).filter((l) => l !== undefined));

  // A threat box for each sheet the cast cites, once.
  const threats: LayoutThreat[] = [];
  const seen = new Set<string>();
  for (const reference of found.references) {
    if (cast === undefined || reference.field !== cast || !reference.sheet || seen.has(reference.sheet)) continue;
    seen.add(reference.sheet);
    const sheet = model.sheets.find((s) => s.id === reference.sheet);
    const box = sheet ? threat(sheet, linked.sheets) : null;
    if (box) threats.push(box);
  }

  const boxes = found.boxes.map((b) => blockOf(template, b, found.references, linked));
  const isReadAloud = (i: number) => found.readAlouds.includes(found.boxes[i]!.id);
  // A mark on a field moves it in this scene only.
  const present = SCENE_PARTS.filter((part) => byRole(part) !== undefined);
  const column = (part: ScenePart) => columnOf(template, part, byRole(part)!.mark);
  return {
    id: found.id ?? '',
    title: found.title,
    tab,
    from: found.range.start.offset,
    to: found.range.end.offset,
    unit: template.units?.scene ?? null,
    place: get('place'),
    inPlay: get('inPlay'),
    mustHave: get('mustHave'),
    happens: get('happens'),
    cast: get('cast'),
    clues: get('clues'),
    main: present.filter((part) => column(part) === 'main'),
    side: present.filter((part) => column(part) === 'side'),
    threats,
    sideBoxes: boxes.filter((b) => b.box?.side),
    readAlouds: boxes.filter((_, i) => isReadAloud(i)),
    handouts: boxes.filter((b) => b.box?.role === 'handout'),
    boxes: boxes.filter((b, i) => !isReadAloud(i) && !b.box?.side && b.box?.role !== 'handout'),
    tests: get('tests'),
    reactions: found.reactions ? blockOf(template, found.reactions, found.references, linked) : null,
    tables: found.tables.map((t) => blockOf(template, t, found.references, linked)),
    derail: get('derail'),
    situation: get('situation'),
    decides: get('decides'),
    others: found.fields.filter((f) => !placed.has(f.label)).map((f) => field(template, found, f, linked)!),
  };
}

// A text that is only the id of a scene, with or without a full stop, names the
// scene: «L3. Il cantiere della diga». The title is plain text, not Markdown.
function placeName(model: Model, { kind, markdown }: LayoutBlock): string | null {
  const id = markdown.trim().replace(/\.$/, '');
  const place = kind === 'paragraph' ? model.scenes.find((s) => s.id === id) : undefined;
  return place ? `${id}. ${place.title.replace(/[\\`*_[\]<>&$~]/g, '\\$&')}` : null;
}

function challenge(
  template: AdventureTemplate,
  model: Model,
  found: Scene,
  linked: Linked,
  tab: number | null,
): LayoutChallenge {
  const whereLabel = template.challengeFields?.find((f) => f.role === 'where')?.label;
  const whereField = found.fields.find((f) => f.label === whereLabel);
  const where = whereField ? challengeField(template, found, whereField, linked) : null;
  const only = where?.blocks.length === 1 ? where.blocks[0]! : null;
  if (only) only.markdown = placeName(model, only) ?? only.markdown;

  const boxes = found.boxes.map((b) => blockOf(template, b, found.references, linked));
  const isReadAloud = (i: number) => found.readAlouds.includes(found.boxes[i]!.id);
  const others = boxes.filter((_, i) => !isReadAloud(i));
  const first = model.challenges.find((c) => c.id === found.id) === found;
  return {
    id: found.id ?? '',
    title: found.title,
    label: found.id !== null && first ? challengeLabel(found.id) : null,
    tab,
    from: found.range.start.offset,
    to: found.range.end.offset,
    unit: template.units?.challenge ?? null,
    readAlouds: boxes.filter((_, i) => isReadAloud(i)),
    where: where && { label: where.label, from: where.from, blocks: where.blocks },
    sideBoxes: others.filter((b) => b.box?.side),
    fields: found.fields.filter((f) => f !== whereField).map((f) => challengeField(template, found, f, linked)),
    handouts: others.filter((b) => !b.box?.side && b.box?.role === 'handout'),
    boxes: others.filter((b) => !b.box?.side && b.box?.role !== 'handout'),
  };
}

// A sheet's list items are its fields; they print again as a list, in their
// place among the sheet's other blocks.
function sheetBlocks(template: AdventureTemplate, sheet: Sheet): LayoutBlock[] {
  // A field written with sub-bullets keeps them as a nested list.
  const items = sheet.fields.map((f) => ({
    from: f.range.start.offset,
    line:
      f.key === null
        ? `- ${f.value}`
        : f.items.length
          ? [`- **${f.key}:** ${f.lead}`.trimEnd(), ...f.items.map((item) => `  - ${item}`)].join('\n')
          : `- **${f.key}:** ${f.value}`,
  }));
  const blocks = sheet.blocks.map((b) => blockOf(template, b));
  const out: LayoutBlock[] = [];
  let list: LayoutBlock | null = null;
  const all = [...items.map((i) => ({ from: i.from, item: i.line })), ...blocks.map((b) => ({ from: b.from, block: b }))];
  for (const entry of all.sort((a, b) => a.from - b.from)) {
    if ('item' in entry) {
      if (list) list.markdown += `\n${entry.item}`;
      else out.push((list = { from: entry.from, kind: 'list', markdown: entry.item, box: null }));
    } else {
      list = null;
      out.push(entry.block);
    }
  }
  return out;
}

// The piece of the PDF that holds each role section.
type Slot = Exclude<LayoutPieceKind, 'pregenerated' | 'page'> | 'appendix';
const SLOTS: Record<SectionRole, Slot> = {
  synopsis: 'opening',
  backstory: 'opening',
  overview: 'night',
  reminders: 'night',
  clock: 'night',
  truths: 'night',
  strongStart: 'start',
  sceneMap: 'start',
  rules: 'rules',
  scenes: 'scenes',
  challenges: 'challenges',
  clues: 'clues',
  npcs: 'npcs',
  sheets: 'sheets',
  before: 'before',
  appendix: 'appendix',
};
// The slots in the order of the built-in template.
const CLASSIC: readonly Slot[] = [...new Set(Object.values(SLOTS))];

// The slots in document order, the opening first, each where the first of its
// sections stands. The sections the template defines without a role go in the
// slot of the nearest role section before them (the opening when there is
// none), in document order. A role section left out still anchors; sections
// the template does not know never print.
function slotsOf(template: AdventureTemplate, model: Model): Map<Slot, LayoutOwnSection[]> {
  const slots = new Map<Slot, LayoutOwnSection[]>([['opening', []]]);
  let slot: Slot = 'opening';
  for (const section of model.sections) {
    if (section.role) {
      slot = SLOTS[section.role];
      if (!slots.has(slot)) slots.set(slot, []);
      continue;
    }
    if (!section.known) continue;
    const definition = template.sections.find((s) => s.name === section.name);
    if (!definition) continue;
    const pdf = sectionPdf(definition, 'adventure');
    if (!pdf.print) continue;
    const side = pdf.sideColumn ? section.blocks.filter((b) => boxOf(template, b)?.side) : [];
    slots.get(slot)!.push({
      title: definition.heading ?? definition.name,
      from: section.range.start.offset,
      blocks: section.blocks.filter((b) => !side.includes(b)).map((b) => blockOf(template, b)),
      newPage: pdf.newPage,
      sideBoxes: side.map((b) => blockOf(template, b)),
    });
  }
  return slots;
}

// The parts the pieces print, as the input holds them.
type Parts = Pick<LayoutInput, 'cover' | 'night' | 'start' | 'rules' | 'references'>;

// The pieces in the order they print, with the edge tabs, and each scene's
// and challenge's
// (adventure-document-order design decisions 2 to 5).
function piecesOf(
  slots: Map<Slot, LayoutOwnSection[]>,
  { cover, night, start, rules, references }: Parts,
  // What the footer names on the night; null when the night does not print.
  nightTitle: string | null,
  sheetsFrom: number | null,
  sceneIds: (string | null)[],
  challengeIds: (string | null)[],
  openingTab: string,
): { pieces: LayoutPiece[]; tabs: string[]; sceneTabs: (number | null)[]; challengeTabs: (number | null)[] } {
  const { clues, npcs, sheets, sheetsTitle, pregenerated, before } = references;
  const prints: Record<Slot, boolean> = {
    opening: true,
    night: nightTitle !== null,
    start: start.strongStart !== null || start.sceneMap !== null,
    rules: rules !== null,
    scenes: sceneIds.length > 0,
    challenges: challengeIds.length > 0,
    clues: clues !== null,
    npcs: npcs !== null,
    sheets: sheets.length > 0 || pregenerated !== null,
    before: before !== null,
    appendix: false,
  };

  // A preparation left out is no reference: what follows it needs no tab.
  const isReference = (slot: Slot | undefined) =>
    slot === 'clues' || slot === 'npcs' || slot === 'sheets' || (slot === 'before' && prints.before);

  // The slots with something to print; the references that follow each other
  // are one run (decision 4).
  const runs: Slot[][] = [];
  for (const [slot, own] of slots) {
    if (!prints[slot] && own.length === 0) continue;
    if (isReference(slot) && isReference(runs.at(-1)?.[0])) runs.at(-1)!.push(slot);
    else runs.push([slot]);
  }
  // In the classic order a document with no night keeps the night's place,
  // which the review's thumbnails name.
  const places = runs.flat().map((slot) => CLASSIC.indexOf(slot));
  const classic = places.every((place, i) => i === 0 || place > places[i - 1]!);
  if (classic && !runs.some(([slot]) => slot === 'night')) runs.splice(1, 0, ['night']);
  // On a cover with no text the night follows the title.
  const emptyOpening = cover.synopsis === null && cover.backstory === null && slots.get('opening')!.length === 0;
  // The references' tab marks the run with the sheets, else the last one with
  // something to print, unless the scenes come after it: with no sheets to
  // find, that run stays under the tab before it (challenge-pages design
  // decision 7).
  const scenesAt = runs.findIndex(([slot]) => slot === 'scenes');
  const referenceRuns = runs.filter(([slot]) => isReference(slot));
  const afterScenes = referenceRuns.filter((run) => runs.indexOf(run) > scenesAt);
  const tabbed =
    referenceRuns.find((run) => prints.sheets && run.includes('sheets')) ??
    afterScenes.findLast((run) => run.some((slot) => prints[slot])) ??
    afterScenes.at(-1);

  const pieces: LayoutPiece[] = [];
  const tabs = [openingTab];
  // A tab for each scene and each challenge with an id.
  const unitTabs: Record<'scenes' | 'challenges', (number | null)[]> = { scenes: [], challenges: [] };
  // The tab in force, and whether the footer still names the opening, as it
  // does on the night, the start and the rules that follow it.
  let tab: number | null = 0;
  let inOpening = true;
  const add = (piece: Partial<LayoutPiece> & { kind: LayoutPieceKind }) =>
    pieces.push({ part: null, mark: null, own: [], ...piece });
  const opens = (id: string, from: number, label: string, newPage = true) => ({ id, from, label, newPage });

  const addReferences = (run: Slot[]) => {
    const parts = { clues, npcs, sheets: sheets.length > 0 ? { title: sheetsTitle, from: sheetsFrom ?? cover.from } : null };
    const isPart = (slot: Slot): slot is keyof typeof parts => slot in parts;
    // A piece that starts the run, or follows one with its own page, opens a
    // page; the others print under the heading before them.
    let fresh = true;
    // Apart from the last tab, a run is under the tab of the part it follows,
    // and its first heading names the footer.
    let mark = (section: string): LayoutPiece['mark'] => {
      mark = () => null;
      inOpening = false;
      return { tab, section };
    };
    if (run === tabbed) {
      const label = tabOf(sheetsTitle);
      tab = tabs.push(label) - 1;
      const froms = run.map((slot) => (slot === 'sheets' ? sheetsFrom : slot === 'clues' || slot === 'npcs' ? parts[slot]?.from : null));
      add({
        kind: 'page',
        part: opens('references', froms.find((from) => from != null) ?? cover.from, label),
        mark: mark(`${sheetsTitle} e riferimenti`),
      });
      fresh = false;
    }
    // The sections without a role after the clues, the NPCs and the sheets
    // print after the last of the three, before the pregenerated characters.
    const last = run.findLast(isPart);
    const lastOwn = run.filter(isPart).flatMap((slot) => slots.get(slot) ?? []);
    for (const slot of run) {
      if (isPart(slot)) {
        const part = parts[slot];
        const own = slot === last ? lastOwn : [];
        if (part) {
          add({
            kind: slot,
            part: fresh ? opens(slot, part.from, part.title) : null,
            mark: fresh ? mark(part.title) : null,
            own,
          });
          fresh = false;
        } else if (own.length > 0) add({ kind: 'page', own });
        if (slot === 'sheets' && pregenerated) {
          add({
            kind: 'pregenerated',
            part: opens('pregenerated', pregenerated.from, 'Pregenerati'),
            mark: mark(pregenerated.title),
          });
          fresh = true;
        }
      } else if (before) {
        add({
          kind: 'before',
          part: opens('before', before.from, 'Prima della sessione'),
          mark: mark(before.title),
          own: slots.get(slot) ?? [],
        });
        fresh = true;
      }
    }
  };

  for (const run of runs) {
    const slot = run[0]!;
    const own = slots.get(slot) ?? [];
    // After the scenes or the references, a part of the opening's keeps the
    // tab before it and names the footer by its heading.
    const mark = (section: string) => (inOpening ? null : { tab, section });
    if (isReference(slot)) addReferences(run);
    else if (slot === 'opening') {
      add({ kind: slot, part: opens('cover', cover.from, 'Cover', false), mark: { tab, section: openingTab }, own });
    } else if (slot === 'night') {
      const newPage = !(emptyOpening && pieces.length === 1);
      add({ kind: slot, part: opens(slot, night.from, openingTab, newPage), mark: mark(nightTitle ?? openingTab), own });
    } else if (slot === 'start' && prints.start) {
      const title = (start.strongStart ?? start.sceneMap)!.title;
      add({ kind: slot, part: opens(slot, start.from, 'Inizio'), mark: mark(title), own });
    } else if (slot === 'rules' && rules) {
      add({ kind: slot, part: opens(slot, rules.from, 'Regole'), mark: mark(rules.title), own });
    } else if ((slot === 'scenes' || slot === 'challenges') && prints[slot]) {
      const ids = slot === 'scenes' ? sceneIds : challengeIds;
      unitTabs[slot] = ids.map((id) => (id === null ? null : tabs.push(id) - 1));
      tab = unitTabs[slot].at(-1)!;
      inOpening = false;
      add({ kind: slot, own });
    } else add({ kind: 'page', own });
  }
  return { pieces, tabs, sceneTabs: unitTabs.scenes, challengeTabs: unitTabs.challenges };
}

// A private-use character, where the template draws a token. As text it leaves
// the Markdown around it, and what the template reads in it, as they were.
const TOKEN = '\u{E000}';

// The input with a token in place of the mark after every number of tokens in
// running text, «difficile (4 b)». Titles, subtitles and keys stay as written,
// and so does the cover's front matter.
function withTokens(input: LayoutInput, mark: string): LayoutInput {
  const draw = (markdown: string) => replaceTokenCounts(markdown, mark, (count) => count + TOKEN);
  const row = (r: LayoutThreatRow): LayoutThreatRow => {
    switch (r.block) {
      case 'text':
      case 'number':
        return { ...r, text: draw(r.text) };
      case 'stats':
        return { ...r, stats: r.stats.map((s) => ({ ...s, value: s.value === null ? null : draw(s.value) })) };
      case 'clocks':
        return r.fixed ? r : { ...r, clocks: r.clocks.map((c) => ({ ...c, label: draw(c.label) })) };
      case 'list':
        return r.style === 'paras'
          ? { ...r, names: r.names === null ? null : draw(r.names), items: r.items.map((i) => ({ ...i, text: draw(i.text) })) }
          : { ...r, items: r.items.map(draw) };
      case 'rows':
        return { ...r, rows: r.rows.map((cells) => cells.map((c) => ({ ...c, text: draw(c.text) }))) };
      case 'boxes':
      case 'lines':
        return r;
    }
  };
  // Every block of a part, wherever the part keeps it.
  const blocks = <T>(value: T): T => {
    if (Array.isArray(value)) return value.map(blocks) as T;
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, key === 'markdown' ? draw(item as string) : blocks(item)]),
    ) as T;
  };
  return {
    ...input,
    tokens: true,
    pieces: blocks(input.pieces),
    cover: { ...input.cover, synopsis: blocks(input.cover.synopsis), backstory: blocks(input.cover.backstory) },
    night: blocks(input.night),
    start: blocks(input.start),
    rules: blocks(input.rules),
    scenes: input.scenes.map((s) => ({
      ...blocks(s),
      threats: s.threats.map((t) => ({ ...t, quotes: t.quotes.map(draw), rows: t.rows.map(row) })),
    })),
    challenges: blocks(input.challenges),
    references: {
      ...blocks(input.references),
      sheets: input.references.sheets.map((s) => ({ ...blocks(s), trackers: s.trackers.map(row) })),
    },
  };
}

// The template is the one the model was parsed with: sections and fields are
// found by their role, never by their label. The systems are those too, the
// built-ins when not given.
export function toLayoutInput(
  model: Model,
  options: LayoutOptions,
  project: LayoutProject,
  template: AdventureTemplate,
  systems: readonly SystemDefinition[] = builtinSystems,
): LayoutInput {
  const values = model.meta.values;
  const metaValue = (name: 'title' | 'subtitle' | 'system') => {
    const key = template.meta.find((m) => m.role === name)?.key;
    return key === undefined ? undefined : values[key];
  };
  // A role section the template leaves out reads as missing.
  const printed = (name: SectionRole) => {
    const definition = template.sections.find((s) => s.role === name);
    return !definition || sectionPdf(definition, 'adventure').print;
  };
  const role = (name: SectionRole) => (printed(name) ? model.sections.find((s) => s.role === name) : undefined);
  const sheetsPrint = printed('sheets');
  const box = (block: Block) => boxOf(template, block);
  const toBlock = (block: Block) => blockOf(template, block);
  const part = (section: Section | undefined, blocks?: Block[]) => partOf(template, section, blocks);
  const metaBlocks = (keys: string[]) =>
    model.meta.entries
      .filter((e) => keys.includes(e.key) && text(e.value))
      .map((e): LayoutBlock => ({
        from: e.range.start.offset,
        kind: 'paragraph',
        markdown: `**${capitalised(e.key)}:** ${text(e.value)}`,
        box: null,
      }));
  const start = model.meta.range?.start.offset ?? 0;
  const from = (...sections: (Section | undefined)[]) =>
    sections.find(Boolean)?.range.start.offset ?? start;

  // «A colpo d'occhio» prints without its revelations, which print in their
  // column under their own heading.
  const overview = role('overview');
  const first = model.revelations[0]?.range.start.offset;
  const revealing = overview?.blocks.findIndex(
    (b) => first !== undefined && b.range.start.offset <= first && first < b.range.end.offset,
  );
  const split = revealing !== undefined && revealing >= 0 ? revealing : -1;
  const labelBefore = split > 0 && overview!.blocks[split - 1]!.kind === 'paragraph' ? split - 1 : split;
  // A revelations label alone in its paragraph, with an optional mark (design
  // A1), is a setting, not text: with no list under it yet (a new project's
  // starting document has one) it does not print (A7), and a label that
  // prints keeps its words and loses its mark, which is never printed.
  const revelationsLabel = new RegExp(
    `^\\*\\*${escape(template.overview.revelations)}\\*\\*[ \\t]*(\\{[ \\t]*\\p{L}+[ \\t]*\\})?[ \\t]*$`,
    'u',
  );
  const isLabel = (b: Block): b is Block & { kind: 'paragraph' } =>
    b.kind === 'paragraph' && revelationsLabel.test(b.text);
  const overviewBlocks: Block[] = [];
  overview?.blocks.forEach((b, i) => {
    if (split >= 0 && (i === split || i === labelBefore)) return;
    if (!isLabel(b)) overviewBlocks.push(b);
    else if (overview.blocks[i + 1]?.kind === 'list')
      overviewBlocks.push({ ...b, text: b.text.replace(/[ \t]*\{[^}]*\}[ \t]*$/, '') });
  });
  const revelationBlocks = split >= 0 ? [overview!.blocks[split]!] : [];
  const overviewSide = overviewBlocks.filter((b) => box(b)?.side);

  const rules = role('rules');
  const rulesSide = rules?.blocks.filter((b) => box(b)?.side) ?? [];

  const synopsis = role('synopsis');
  const backstory = role('backstory');
  const strongStart = role('strongStart');
  const sceneMap = role('sceneMap');
  const clues = role('clues');
  const npcs = role('npcs');
  const sheets = role('sheets');
  const before = role('before');
  const scenes = printed('scenes') ? model.scenes : [];
  const challenges = printed('challenges') ? model.challenges : [];
  const linked: Linked = { sheets: sheetsPrint, challenges: printed('challenges') };

  const revelations =
    overview && revelationBlocks.length > 0
      ? partOf(template, overview, revelationBlocks, template.overview.revelations)
      : null;
  // The revelations start at their label, else at their list.
  if (revelations) revelations.from = overview!.blocks[labelBefore]!.range.start.offset;
  const nightSections = (['reminders', 'clock', 'truths'] as const).map((name) => role(name));
  const nightParts = {
    overview: overview ? part(overview, overviewBlocks.filter((b) => !box(b)?.side)) : null,
    revelations,
    reminders: part(nightSections[0]),
    clock: part(nightSections[1]),
    truths: part(nightSections[2]),
    sideBoxes: overviewSide.map((b) => toBlock(b)),
  };
  // Each night part with its column, in the order of the text.
  const placed: { name: NightPart; from: number; column: 'main' | 'side' }[] = [
    ...(revelations
      ? [{ name: 'revelations' as const, from: revelations.from, column: columnOf(template, 'revelations', model.revelationsLabel?.mark) }]
      : []),
    ...nightSections
      .filter((section): section is Section => section !== undefined)
      .map((section) => {
        const name = nightPartOf(section.role)!;
        return { name, from: section.range.start.offset, column: columnOf(template, name, section.mark) };
      }),
  ].sort((a, b) => a.from - b.from);
  const nightMain = placed.filter((p) => p.column === 'main').map((p) => p.name);
  const nightSide = placed.filter((p) => p.column === 'side').map((p) => p.name);
  // «Da non perdere stasera» heads the side column.
  nightSide.sort((a, b) => Number(b === 'reminders') - Number(a === 'reminders'));
  const nightPrints =
    overview !== undefined ||
    nightParts.revelations !== null ||
    nightParts.sideBoxes.length > 0 ||
    nightParts.reminders !== null ||
    nightParts.clock !== null ||
    nightParts.truths !== null;

  const references = {
    clues: part(clues),
    npcs: part(npcs),
    sheetsTitle: headingOf(template, 'sheets', 'Schede'),
    sheets: sheetsPrint
      ? model.sheets.map((s) => ({
          label: sheetLabel(s.id),
          title: s.title,
          from: s.range.start.offset,
          blocks: sheetBlocks(template, s),
          trackers: trackers(s),
        }))
      : [],
    pregenerated:
      model.pregenerated && options.pregenerated && sheetsPrint
        ? {
            title: template.sheets.pregenerated,
            from: model.pregenerated.range.start.offset,
            blocks: model.pregenerated.blocks.map((b) => toBlock(b)),
            characters: model.pregenerated.characters.map((c) => ({
              name: c.name,
              from: c.range.start.offset,
              blocks: c.blocks.map((b) => toBlock(b)),
            })),
          }
        : null,
    before: part(before),
  };
  const cover = {
    from: start,
    over: metaBlocks(OVER),
    meta: metaBlocks(UNDER),
    synopsis: part(synopsis),
    backstory: part(backstory),
  };
  // A template without an overview has no heading for the night: the page
  // starts with the part that prints first, which names the footer too
  // (nte-builtin-templates design decision 9).
  const overviewSection = template.sections.find((s) => s.role === 'overview');
  const overviewTitle = nightPrints && overviewSection ? (overviewSection.heading ?? overviewSection.name) : null;
  const firstName = nightMain[0] ?? nightSide[0];
  const firstPart = !overviewSection && firstName ? nightParts[firstName] : null;
  const night = {
    from: firstPart?.from ?? from(overview, role('reminders')),
    overviewTitle,
    ...nightParts,
    main: nightMain,
    side: nightSide,
  };
  const startPage = { from: from(strongStart, sceneMap), strongStart: part(strongStart), sceneMap: part(sceneMap) };
  const rulesPage = rules
    ? { ...part(rules, rules.blocks.filter((b) => !box(b)?.side))!, sideBoxes: rulesSide.map((b) => toBlock(b)) }
    : null;
  const { pieces, tabs, sceneTabs, challengeTabs } = piecesOf(
    slotsOf(template, model),
    { cover, night, start: startPage, rules: rulesPage, references },
    overviewTitle ?? firstPart?.title ?? null,
    sheets?.range.start.offset ?? null,
    scenes.map((s) => s.id),
    challenges.map((c) => c.id),
    tabName(values['linguetta']) ?? 'Apertura',
  );

  const input: LayoutInput = {
    // The adventure's layout template, whatever the options say.
    options: { ...options, template: 'avventura@1' },
    title: text(metaValue('title')) ?? project.title,
    subtitle: text(metaValue('subtitle')),
    author: authors(values['autore']),
    copyright: text(values['copyright']),
    licence: model.meta.licence
      ? {
          short: licenceShort(model.meta.licence),
          full: model.meta.licence.text,
          url: licenceUrl(model.meta.licence),
        }
      : null,
    tabs,
    pieces,
    cover,
    night,
    start: startPage,
    rules: rulesPage,
    scenes: scenes.map((s, i) => scene(template, model, s, linked, sceneTabs[i]!)),
    challenges: challenges.map((c, i) => challenge(template, model, c, linked, challengeTabs[i]!)),
    references,
  };
  const mark = findSystem(systems, metaValue('system'))?.tokenMark;
  return mark === undefined ? input : withTokens(input, mark);
}

// YAML reads `linguetta: 1890` as a number and `linguetta: true` as a boolean:
// both name the tab, by YAML's value (`24.10` gives «24.1»).
function tabName(value: JsonValue | undefined): string | null {
  return text(typeof value === 'number' || typeof value === 'boolean' ? String(value) : value);
}

// `autore` is one name, or a list of names joined with «, ».
export function authors(value: JsonValue | undefined): string | null {
  if (Array.isArray(value)) {
    const names = value.map((v) => text(v)).filter((v): v is string => v !== null);
    return names.length > 0 ? names.join(', ') : null;
  }
  return text(value);
}
