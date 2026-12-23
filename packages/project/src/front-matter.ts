import type { TextEdit } from 'promptbook-format';
import { isMap, isScalar, parseDocument, stringify, type Node as YamlNode } from 'yaml';

// The front matter's keys, changed by line (claude-document-edits design
// decision D3): the lines of a changed key are replaced, and every other line
// keeps its bytes, comments and quotes included. Pure.

// A text, a list of texts, or null to remove the key.
export type FrontMatterValue = string | readonly string[] | null;

// Front matter that cannot be read or changed by line. The message says why.
export class FrontMatterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrontMatterError';
  }
}

// A key with the lines it takes, the last line's break included.
interface Entry {
  from: number;
  to: number;
  value: unknown;
}

interface FrontMatter {
  entries: Map<string, Entry>;
  // Where the closing fence starts.
  close: number;
  eol: string;
  // The spaces before every key, usually none.
  indent: string;
}

const BOM = '\uFEFF';
const FENCE = /^---[ \t]*\r?$/;

const lineEnd = (text: string, from: number) => {
  const newline = text.indexOf('\n', from);
  return newline === -1 ? text.length : newline;
};

// The document's front matter, as the format package finds it: a first line
// of --- closed by a later one. Null when the document does not open with one.
function read(text: string): FrontMatter | null {
  const start = text.startsWith(BOM) ? 1 : 0;
  const first = text.slice(start, lineEnd(text, start));
  if (!FENCE.test(first)) return null;
  const open = lineEnd(text, start) + 1;
  let close = open;
  while (close < text.length && !FENCE.test(text.slice(close, lineEnd(text, close)))) close = lineEnd(text, close) + 1;
  if (close >= text.length) throw new FrontMatterError('The front matter is not closed: a line of --- must end it.');

  const eol = first.endsWith('\r') ? '\r\n' : '\n';
  const source = text.slice(open, close);
  const doc = parseDocument(source, { uniqueKeys: true, prettyErrors: false });
  if (doc.errors.length > 0) {
    throw new FrontMatterError(`The front matter is not valid YAML: ${doc.errors[0]!.message.split('\n')[0]}`);
  }
  const entries = new Map<string, Entry>();
  if (doc.contents === null || (isScalar(doc.contents) && doc.contents.value === null)) {
    return { entries, close, eol, indent: '' };
  }
  if (!isMap(doc.contents) || doc.contents.flow) {
    throw new FrontMatterError('The front matter must be a list of "key: value" lines.');
  }
  let values: Record<string, unknown>;
  try {
    values = doc.toJS() as Record<string, unknown>;
  } catch (error) {
    throw new FrontMatterError(`The front matter is not valid YAML: ${error instanceof Error ? error.message : 'unreadable'}`);
  }
  let indent = '';
  for (const pair of doc.contents.items) {
    const key = pair.key as YamlNode | null;
    const value = pair.value as YamlNode | null;
    if (!isScalar(key) || !key.range) throw new FrontMatterError('The front matter has a key that is not text.');
    const name = String(key.value);
    const from = source.lastIndexOf('\n', key.range[0] - 1) + 1;
    if (entries.size === 0) indent = /^ */.exec(source.slice(from))![0];
    // An empty value's range may lie past the comments after it.
    const end = value?.range && value.range[1] > value.range[0] ? value.range[1] : key.range[1];
    const to = source[end - 1] === '\n' ? end : lineEnd(source, end) + 1;
    entries.set(name, { from: open + from, to: open + to, value: values[name] });
  }
  return { entries, close, eol, indent };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function linesOf(key: string, value: string | readonly string[], indent: string, eol: string): string {
  // A block text that keeps its last line breaks would take in the blank
  // lines after it: such a text is quoted.
  const blockQuote = ![value].flat().some((v) => v.endsWith('\n'));
  const lines = stringify({ [key]: value }, { lineWidth: 0, blockQuote }).split('\n').slice(0, -1);
  return lines.map((line) => (line ? indent + line : line) + eol).join('');
}

function applied(text: string, edits: readonly TextEdit[]): string {
  let out = '';
  let at = 0;
  for (const edit of edits) {
    out += text.slice(at, edit.from) + edit.insert;
    at = edit.to;
  }
  return out + text.slice(at);
}

// The edits that make the front matter read as `changes` says, in text order
// and never overlapping; none for a key that already does. A key the front
// matter does not have goes at its place in `keys`, the template's order:
// after the nearest key before it that is there, else before the nearest one
// after it, else last. A document without front matter gets one at the top.
// Throws a FrontMatterError when the front matter cannot be read, or cannot
// be changed without touching another key.
export function frontMatterEdits(
  text: string,
  changes: ReadonlyMap<string, FrontMatterValue>,
  keys: readonly string[],
): TextEdit[] {
  const fm = read(text);
  const order = [...new Set([...keys, ...changes.keys()])].filter((key) => changes.has(key));

  if (!fm) {
    const eol = /\r?\n/.exec(text)?.[0] ?? '\n';
    const lines = order.map((key) => {
      const value = changes.get(key)!;
      return value === null ? '' : linesOf(key, value, '', eol);
    });
    const at = text.startsWith(BOM) ? 1 : 0;
    const edits = lines.some(Boolean) ? [{ from: at, to: at, insert: `---${eol}${lines.join('')}---${eol}` }] : [];
    return checked(text, edits, changes, new Map());
  }

  // Added lines by position, then the lines replaced or removed: an addition
  // where a replaced key starts joins its edit, so no two edits touch.
  const added = new Map<number, string>();
  const edits: TextEdit[] = [];
  for (const key of order) {
    const value = changes.get(key)!;
    const entry = fm.entries.get(key);
    if (entry) {
      if (value === null) edits.push({ from: entry.from, to: entry.to, insert: '' });
      else if (!same(entry.value, value)) {
        edits.push({ from: entry.from, to: entry.to, insert: linesOf(key, value, fm.indent, fm.eol) });
      }
    } else if (value !== null) {
      const place = keys.indexOf(key);
      const before = keys.slice(0, Math.max(place, 0)).findLast((k) => fm.entries.has(k));
      const after = place === -1 ? undefined : keys.slice(place + 1).find((k) => fm.entries.has(k));
      const at = before !== undefined ? fm.entries.get(before)!.to : after !== undefined ? fm.entries.get(after)!.from : fm.close;
      added.set(at, (added.get(at) ?? '') + linesOf(key, value, fm.indent, fm.eol));
    }
  }
  for (const edit of edits) {
    edit.insert = (added.get(edit.from) ?? '') + edit.insert;
    added.delete(edit.from);
  }
  for (const [at, insert] of added) edits.push({ from: at, to: at, insert });
  edits.sort((a, b) => a.from - b.from || a.to - b.to);
  return checked(text, edits, changes, fm.entries);
}

// The edits, once the text they give reads as asked: each changed key as the
// value sent, every other key as before.
function checked(
  text: string,
  edits: TextEdit[],
  changes: ReadonlyMap<string, FrontMatterValue>,
  before: ReadonlyMap<string, Entry>,
): TextEdit[] {
  if (edits.length === 0) return edits;
  const refused = (key: string) =>
    new FrontMatterError(`The front matter cannot be changed line by line: "${key}" would not read back as it should.`);
  let after: ReadonlyMap<string, Entry>;
  try {
    after = read(applied(text, edits))?.entries ?? new Map();
  } catch (error) {
    if (error instanceof FrontMatterError) {
      throw new FrontMatterError(`The front matter cannot be changed line by line. ${error.message}`);
    }
    throw error;
  }
  for (const key of new Set([...before.keys(), ...after.keys(), ...changes.keys()])) {
    const wanted = changes.has(key) ? changes.get(key)! : before.get(key)?.value;
    const removed = changes.has(key) ? wanted === null : !before.has(key);
    if (removed ? after.has(key) : !after.has(key) || !same(after.get(key)!.value, wanted)) throw refused(key);
  }
  return edits;
}
