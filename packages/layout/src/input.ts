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
  from: number;
  // The offset where the scene's source ends.
  to: number;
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

// Where a section without a role prints: at the end of the part that holds
// the role section before it in the document.
export type OwnSlot = 'cover' | 'night' | 'start' | 'rules' | 'scenes' | 'references' | 'before' | 'end';

export interface LayoutOwnSection extends LayoutPart {
  newPage: boolean;
  // Empty unless the section prints with a side column.
  sideBoxes: LayoutBlock[];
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
  // The edge tabs: the opening's (`linguetta`, else "Apertura"), "S1"…"Sn",
  // and the references', named after the sheets section ("Schede").
  tabs: string[];
  // The sections without a role, by the part they print after.
  own: Record<OwnSlot, LayoutOwnSection[]>;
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
    // night has nothing else to print.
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
  references: {
    // False when nothing below prints: no page, no tab.
    print: boolean;
    from: number;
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

// `sheets` says whether the sheets print, for the references' links.
function blockOf(template: AdventureTemplate, block: Block, references: Reference[] = [], sheets = true): LayoutBlock {
  const from = block.range.start.offset;
  const boxed = boxOf(template, block);
  const markdown = block.kind === 'callout' || block.kind === 'quote' ? block.content : block.text;
  // A box's content does not start where the block does: its references are
  // found again in the content by their text.
  const linked = boxed
    ? linkByText(template, markdown, references, sheets)
    : linkReferences(template, markdown, from, references, sheets);
  return { from, kind: block.kind, markdown: linked, box: boxed };
}

// "→ Schede: Tenente Donato" becomes a link to the sheet's label, which the
// template prints as «→ Tenente Donato, p. 12», or plain «→ Tenente Donato»
// when the sheets do not print. Unresolved references stay as written.
function link(reference: Reference, sheets: boolean): string {
  return sheets ? `→ [${reference.target}](#${sheetLabel(reference.sheet!)})` : `→ ${reference.target}`;
}

function linkReferences(
  template: AdventureTemplate,
  markdown: string,
  from: number,
  references: Reference[],
  sheets: boolean,
): string {
  const inside = references
    .filter((r) => r.sheet && r.range.start.offset >= from && r.range.end.offset <= from + markdown.length)
    .sort((a, b) => b.range.start.offset - a.range.start.offset);
  let out = markdown;
  for (const reference of inside) {
    const start = reference.range.start.offset - from;
    const end = reference.range.end.offset - from;
    if (!out.slice(start).startsWith(template.references.marker)) continue;
    out = out.slice(0, start) + link(reference, sheets) + out.slice(end);
  }
  return out;
}

function linkByText(template: AdventureTemplate, markdown: string, references: Reference[], sheets: boolean): string {
  let out = markdown;
  for (const reference of references) {
    if (!reference.sheet) continue;
    const written = new RegExp(`${escape(template.references.marker)}[ \\t]*${escape(reference.target)}`);
    out = out.replace(written, link(reference, sheets));
  }
  return out;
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

function field(template: AdventureTemplate, scene: Scene, found: SceneField | undefined, sheets: boolean): LayoutField | null {
  if (!found) return null;
  const from = found.range.start.offset;
  if (found.form === 'inline') {
    // The text after the label ends where the field does.
    const textFrom = found.range.end.offset - found.text.length;
    const markdown = linkReferences(template, found.text, textFrom, scene.references, sheets);
    return { label: found.label, from, blocks: [{ from, kind: 'paragraph', markdown, box: null }] };
  }
  return { label: found.label, from, blocks: found.blocks.map((b) => blockOf(template, b, scene.references, sheets)) };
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

function scene(template: AdventureTemplate, model: Model, found: Scene, sheets: boolean): LayoutScene {
  const byRole = (role: SceneFieldRole) => {
    const label = roleField(template, role);
    return label === undefined ? undefined : found.fields.find((f) => f.label === label);
  };
  const get = (role: SceneFieldRole) => field(template, found, byRole(role), sheets);
  const cast = roleField(template, 'cast');
  const placed = new Set(PLACED.map((role) => roleField(template, role)).filter((l) => l !== undefined));

  // A threat box for each sheet the cast cites, once.
  const threats: LayoutThreat[] = [];
  const seen = new Set<string>();
  for (const reference of found.references) {
    if (cast === undefined || reference.field !== cast || !reference.sheet || seen.has(reference.sheet)) continue;
    seen.add(reference.sheet);
    const sheet = model.sheets.find((s) => s.id === reference.sheet);
    const box = sheet ? threat(sheet, sheets) : null;
    if (box) threats.push(box);
  }

  const boxes = found.boxes.map((b) => blockOf(template, b, found.references, sheets));
  const isReadAloud = (i: number) => found.readAlouds.includes(found.boxes[i]!.id);
  // A mark on a field moves it in this scene only.
  const present = SCENE_PARTS.filter((part) => byRole(part) !== undefined);
  const column = (part: ScenePart) => columnOf(template, part, byRole(part)!.mark);
  return {
    id: found.id ?? '',
    title: found.title,
    from: found.range.start.offset,
    to: found.range.end.offset,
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
    reactions: found.reactions ? blockOf(template, found.reactions, found.references, sheets) : null,
    tables: found.tables.map((t) => blockOf(template, t, found.references, sheets)),
    derail: get('derail'),
    situation: get('situation'),
    decides: get('decides'),
    others: found.fields.filter((f) => !placed.has(f.label)).map((f) => field(template, found, f, sheets)!),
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

// The part an own section prints after, by the role of the section before it.
const SLOTS: Record<SectionRole, OwnSlot> = {
  synopsis: 'cover',
  backstory: 'cover',
  overview: 'night',
  reminders: 'night',
  clock: 'night',
  truths: 'night',
  strongStart: 'start',
  sceneMap: 'start',
  rules: 'rules',
  scenes: 'scenes',
  clues: 'references',
  npcs: 'references',
  sheets: 'references',
  before: 'before',
  appendix: 'end',
};

// The sections the template defines without a role, each in the slot of the
// nearest role section before it (the cover when there is none), in document
// order. A role section left out still anchors; sections the template does
// not know never print.
function ownSections(template: AdventureTemplate, model: Model): Record<OwnSlot, LayoutOwnSection[]> {
  const own: Record<OwnSlot, LayoutOwnSection[]> = {
    cover: [],
    night: [],
    start: [],
    rules: [],
    scenes: [],
    references: [],
    before: [],
    end: [],
  };
  let slot: OwnSlot = 'cover';
  for (const section of model.sections) {
    if (section.role) {
      slot = SLOTS[section.role];
      continue;
    }
    if (!section.known) continue;
    const definition = template.sections.find((s) => s.name === section.name);
    if (!definition) continue;
    const pdf = sectionPdf(definition, 'adventure');
    if (!pdf.print) continue;
    const side = pdf.sideColumn ? section.blocks.filter((b) => boxOf(template, b)?.side) : [];
    own[slot].push({
      title: definition.heading ?? definition.name,
      from: section.range.start.offset,
      blocks: section.blocks.filter((b) => !side.includes(b)).map((b) => blockOf(template, b)),
      newPage: pdf.newPage,
      sideBoxes: side.map((b) => blockOf(template, b)),
    });
  }
  return own;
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
    own: blocks(input.own),
    cover: { ...input.cover, synopsis: blocks(input.cover.synopsis), backstory: blocks(input.cover.backstory) },
    night: blocks(input.night),
    start: blocks(input.start),
    rules: blocks(input.rules),
    scenes: input.scenes.map((s) => ({
      ...blocks(s),
      threats: s.threats.map((t) => ({ ...t, quotes: t.quotes.map(draw), rows: t.rows.map(row) })),
    })),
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
  const ids = scenes.map((s) => s.id).filter((id): id is string => id !== null);
  const own = ownSections(template, model);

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
    from: from(clues, npcs, sheets),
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
  // The references part prints, with its tab, when it has something.
  const referencesPrint =
    references.clues !== null ||
    references.npcs !== null ||
    references.sheets.length > 0 ||
    references.pregenerated !== null ||
    references.before !== null ||
    own.references.length > 0;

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
    tabs: [
      tabName(values['linguetta']) ?? 'Apertura',
      ...ids,
      ...(referencesPrint ? [tabOf(references.sheetsTitle)] : []),
    ],
    own,
    cover: {
      from: start,
      over: metaBlocks(OVER),
      meta: metaBlocks(UNDER),
      synopsis: part(synopsis),
      backstory: part(backstory),
    },
    night: {
      from: from(overview, role('reminders')),
      overviewTitle: nightPrints ? headingOf(template, 'overview', "A colpo d'occhio") : null,
      ...nightParts,
      main: nightMain,
      side: nightSide,
    },
    start: { from: from(strongStart, sceneMap), strongStart: part(strongStart), sceneMap: part(sceneMap) },
    rules: rules ? { ...part(rules, rules.blocks.filter((b) => !box(b)?.side))!, sideBoxes: rulesSide.map((b) => toBlock(b)) } : null,
    scenes: scenes.map((s) => scene(template, model, s, sheetsPrint)),
    references: { ...references, print: referencesPrint },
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
