// The model built from an adventure, and the problems found in it. Everything
// here is plain data (JSON-safe): it crosses the Electron IPC and the MCP
// boundary. Every item keeps its position in the text.

import type { FieldDefinition } from './systems.js';
import type { SectionRole } from './template/schema.js';

export interface Point {
  offset: number;
  // 1-based.
  line: number;
  // 1-based, in UTF-16 code units, like the editor's.
  column: number;
}

export interface Range {
  start: Point;
  end: Point;
}

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

export interface Fix {
  title: string;
  edits: TextEdit[];
}

export type Severity = 'error' | 'warning';

export interface Problem {
  // Stable, what callers match on: "scene.id.missing", "content.unplaced"…
  code: string;
  severity: Severity;
  // English, with the template's Italian labels quoted.
  message: string;
  range: Range;
  sceneId?: string;
  fixes?: Fix[];
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

// Blocks keep their Markdown source in `text`, so a renderer can read them
// again without the model guessing what they mean.

export interface ParagraphBlock {
  kind: 'paragraph';
  range: Range;
  text: string;
}

export interface ListItem {
  range: Range;
  // The item's source without its marker and checkbox.
  text: string;
  checked: boolean | null;
  // The bold text the item opens with, without a trailing colon.
  label: string | null;
  // What follows the label, without the colon or comma after it.
  value: string;
  // The items of a list nested in this one, [] when there is none.
  items: ListItem[];
}

export interface ListBlock {
  kind: 'list';
  range: Range;
  text: string;
  ordered: boolean;
  items: ListItem[];
}

export interface TableRow {
  range: Range;
  cells: string[];
}

export interface TableBlock {
  kind: 'table';
  range: Range;
  text: string;
  header: string[];
  rows: TableRow[];
}

// A blockquote whose first line is [!type], [!type] Title or [!type|meta] Title.
export interface CalloutBlock {
  kind: 'callout';
  // Owner id plus a 1-based index among the owner's boxes: "S3.2".
  id: string;
  range: Range;
  text: string;
  // The first line, [!type…].
  headerRange: Range;
  type: string;
  meta: string | null;
  title: string | null;
  // The body, without the quote markers.
  content: string;
}

// A blockquote that is not a callout.
export interface QuoteBlock {
  kind: 'quote';
  id: string;
  range: Range;
  text: string;
  content: string;
}

export interface HeadingBlock {
  kind: 'heading';
  range: Range;
  text: string;
  depth: number;
  title: string;
}

export interface OtherBlock {
  kind: 'code' | 'html' | 'thematicBreak' | 'other';
  range: Range;
  text: string;
}

export type BoxBlock = CalloutBlock | QuoteBlock;
export type Block = ParagraphBlock | ListBlock | TableBlock | BoxBlock | HeadingBlock | OtherBlock;

export interface MetaEntry {
  key: string;
  known: boolean;
  value: JsonValue;
  range: Range;
  keyRange: Range;
}

export interface Meta {
  // The front matter block, null when the document has none.
  range: Range | null;
  values: Record<string, JsonValue>;
  entries: MetaEntry[];
  licence: { text: string; spdx: boolean } | null;
}

// A column mark written in the text: `{laterale}` after a ## heading or after
// a block field's bold label.
export interface ColumnMark {
  // The word as written, without the braces, trimmed.
  word: string;
  // Null when the word is not one of the two the format knows.
  column: 'main' | 'side' | null;
  // The braces and what is between them.
  range: Range;
}

export interface Section {
  // The template's name for a known section, the heading text otherwise.
  id: string;
  name: string | null;
  heading: string;
  known: boolean;
  role: SectionRole | null;
  // The column mark at the end of the heading, kept out of `heading`.
  mark: ColumnMark | null;
  range: Range;
  // The whole heading line, the mark included.
  headingRange: Range;
  // The section's own content. Scenes, sheets and appendix rows are kept in
  // their own lists; what comes before the first of them stays here.
  blocks: Block[];
}

export interface SceneField {
  label: string;
  // False when the template has no such scene field.
  known: boolean;
  // inline: **Label:** text. block: **Label** then a list or a table.
  form: 'inline' | 'block';
  range: Range;
  labelRange: Range;
  // The column mark after a block field's label; an inline field has none.
  mark: ColumnMark | null;
  // The text after the label, for an inline field.
  text: string;
  // The lists and tables that follow a block label. In a challenge, whatever
  // follows the label of any field up to the next one.
  blocks: Block[];
}

export interface Reference {
  // The name after the marker, as written: "Tenente Donato", or
  // "Sabaoth, «Cosa offre»".
  target: string;
  range: Range;
  // The scene field the reference stands in, if any.
  field: string | null;
  // The id of the sheet it resolves to. Set by the parser when the name
  // resolves to exactly one sheet; absent when it is unresolved or ambiguous.
  sheet?: string;
  // The ids of the challenges it resolves to, in the order written, when no
  // sheet matches: one id, or every id of a list, "S1, S3".
  challenges?: string[];
}

export interface AssetImage {
  assetId: string;
  alt: string;
  range: Range;
}

// A scene, or a challenge: the two page units of an adventure. A challenge
// has no reactions, no clues, and no tables outside its fields.
export interface Scene {
  // "S1", or null when the heading has no id.
  id: string | null;
  title: string;
  heading: string;
  range: Range;
  headingRange: Range;
  fields: SceneField[];
  boxes: BoxBlock[];
  // The ids of the scene's read-aloud boxes, every callout with that role, in
  // document order.
  readAlouds: string[];
  // The table whose first header cell starts like the template's reactions table.
  reactions: TableBlock | null;
  tables: TableBlock[];
  references: Reference[];
  images: AssetImage[];
}

export interface Revelation {
  id: string;
  text: string;
  clues: string[];
  range: Range;
}

export interface Clue {
  id: string;
  text: string;
  revelations: string[];
  sceneId: string | null;
  range: Range;
}

export interface Reminder {
  text: string;
  checked: boolean | null;
  range: Range;
}

export interface SceneMapRow {
  sceneId: string | null;
  cells: Record<string, string>;
  range: Range;
}

export interface TrackerRow {
  clueId: string | null;
  text: string;
  revelations: string[];
  scenes: string[];
  done: boolean;
  cells: Record<string, string>;
  range: Range;
}

export interface NpcRow {
  name: string;
  cells: Record<string, string>;
  range: Range;
}

export interface SheetField {
  // The bold key the item opens with, null for an item without one.
  key: string | null;
  // Everything after the key, sub-bullets included.
  value: string;
  // The item's own line after the key, without its sub-bullets.
  lead: string;
  // The text of each sub-bullet, [] when there are none.
  items: string[];
  range: Range;
}

// What a field's block reads from its text.
export type BlockValue =
  | { block: 'text'; text: string }
  | { block: 'number'; text: string }
  // The table row the value picks, as the cells in column order.
  | { block: 'choice'; columns: string[]; row: string[] }
  // Every label of the kind, in its order; null when not written.
  | { block: 'stats'; stats: { label: string; value: string | null }[] }
  // 1-based numbers of the marked boxes.
  | { block: 'boxes'; count: number; marked: number[] }
  // label null: a fixed clock, named by the field's key.
  | { block: 'clock'; clocks: { label: string | null; size: number }[] }
  | { block: 'list'; style: 'line' | 'check'; items: string[] }
  | { block: 'list'; style: 'paras'; items: { name: string; text: string }[] }
  // tokens: the number a column's table gives the cell, null for none.
  | { block: 'rows'; rows: { cells: { text: string; tokens: number | null }[] }[] }
  | { block: 'lines'; labels: string[] }
  | { block: 'flag'; on: boolean };

export interface SheetKindField {
  key: string;
  block: FieldDefinition['block'];
  show: FieldDefinition['show'];
  // The field's definition in the kind, for the options its block draws with.
  definition: FieldDefinition;
  // The written item, null for a field present without being written (fixed
  // boxes and clocks, boxes counted from a table, lines).
  range: Range | null;
  text: string;
  // null when the block cannot read the text; error says why.
  value: BlockValue | null;
  error: string | null;
}

export interface SheetKindData {
  // The system's and the kind's names, as the system writes them.
  system: string;
  kind: string;
  // The kind's fields that are written or always present, in the kind's order.
  fields: SheetKindField[];
  // Keys of required fields not written.
  missing: string[];
}

export interface Sheet {
  // A slug of the title before the comma: "tenente-donato".
  id: string;
  // The title before the comma: "Tenente Donato".
  name: string;
  title: string;
  range: Range;
  headingRange: Range;
  fields: SheetField[];
  // Present when the front matter names a known system and the sheet's type
  // key names one of its kinds.
  kind: SheetKindData | null;
  // Everything in the sheet that is not a list item, #### headings included.
  blocks: Block[];
}

export interface Pregenerated {
  range: Range;
  headingRange: Range;
  // What comes before the first character.
  blocks: Block[];
  characters: { name: string; range: Range; headingRange: Range; blocks: Block[] }[];
}

export interface AppendixRow {
  // The id of the scene or the challenge the row is for.
  sceneId: string | null;
  title: string;
  heading: string;
  range: Range;
  headingRange: Range;
  visual: { text: string; range: Range } | null;
  mood: { text: string; range: Range } | null;
}

export interface Unplaced {
  text: string;
  range: Range;
  // The scene's id, or the challenge's.
  sceneId: string | null;
  section: string | null;
}

export interface Model {
  // The template the document was read with: "avventura@1".
  template: string;
  meta: Meta;
  sections: Section[];
  scenes: Scene[];
  challenges: Scene[];
  sheets: Sheet[];
  pregenerated: Pregenerated | null;
  revelations: Revelation[];
  // The bold label of the revelations list in the overview, when the list has
  // one; also a label alone in its paragraph with no list under it yet.
  revelationsLabel: { labelRange: Range; mark: ColumnMark | null } | null;
  clues: Clue[];
  reminders: Reminder[];
  sceneMap: SceneMapRow[];
  tracker: TrackerRow[];
  npcs: NpcRow[];
  appendix: AppendixRow[];
  unplaced: Unplaced[];
}

export interface ParseResult {
  model: Model;
  problems: Problem[];
}
