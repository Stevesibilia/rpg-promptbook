import { templateSchema, type Template } from './schema.js';

// Changes single entries of a template (claude-template-patch design
// decisions 1 to 4). A path is a list of keys; a step into a list of rows
// names the row by its uid, else by its exact name, never by its position.
// What the result may be is the schema's and the locks' to say, when it is
// saved: here only what a path or a value could lose in silence is refused.

export type TemplateChangeRequest =
  | { op: 'set'; path: string[]; value: unknown }
  | { op: 'remove'; path: string[] }
  | { op: 'add'; path: string[]; value: unknown; before?: string | undefined; after?: string | undefined }
  | { op: 'move'; path: string[]; before?: string | undefined; after?: string | undefined };

export type TemplatePatchCode = 'unknown_path' | 'ambiguous_path' | 'invalid_change';

export class TemplatePatchError extends Error {
  constructor(
    readonly code: TemplatePatchCode,
    message: string,
  ) {
    super(message);
    this.name = 'TemplatePatchError';
  }
}

type Json = Record<string, unknown>;

// A deep copy of what came, or will go, as JSON; own keys such as __proto__
// included, so they are seen and refused.
const copyOf = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;

// The lists of rows, by the keys that lead to them, and what names a row of
// each. Any other list (a box's allowedIn) is only set whole.
const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
const ROW_LISTS: ReadonlyMap<string, (row: Json) => string | undefined> = new Map([
  ['sections', (row: Json) => text(row.name)],
  ['meta', (row: Json) => text(row.key)],
  ['sceneFields', (row: Json) => text(row.label)],
  ['challengeFields', (row: Json) => text(row.label)],
  ['callouts', (row: Json) => (row.meta ? `${String(row.type)}|${String(row.meta)}` : text(row.type))],
  ['sheets.keys', (row: Json) => text(row.key)],
  ['style.forbidden', (row: Json) => text(row.name)],
]);

// What says which template and which version this is.
const FIXED = new Set(['id', 'version', 'kind', 'copiedFrom']);

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// One place in the template: a key of an object, or a row of a list.
type Place =
  | { holder: Json; key: string; listKey: string }
  | { rows: unknown[]; index: number; listKey: string };

const valueAt = (place: Place): unknown => ('rows' in place ? place.rows[place.index] : place.holder[place.key]);

class Change {
  constructor(private readonly position: number) {}

  refuse(code: TemplatePatchCode, message: string): never {
    throw new TemplatePatchError(code, `change ${this.position}: ${message}`);
  }

  // The row of a list a name or uid picks.
  row(rows: unknown[], listKey: string, ref: string): number {
    const nameOf = ROW_LISTS.get(listKey)!;
    const matching = (of: (row: Json) => unknown) =>
      rows.flatMap((row, index) => (isObject(row) && of(row) === ref ? [index] : []));
    let found = matching((row) => row.uid);
    if (found.length === 0) found = matching(nameOf);
    if (found.length === 1) return found[0]!;
    const names = rows.map((row) => `«${(isObject(row) && nameOf(row)) || '?'}»`).join(', ') || 'none';
    this.refuse(
      found.length === 0 ? 'unknown_path' : 'ambiguous_path',
      `${found.length === 0 ? 'no row' : 'more than one row'} of ${listKey} is «${ref}»${
        found.length === 0 ? '' : '; name it by its uid'
      }. Its rows: ${names}.`,
    );
  }

  // The place the path names. With `absent`, its last key may be one the
  // object does not have yet.
  place(template: Json, path: readonly string[], absent = false): Place {
    if (path.length === 0) this.refuse('unknown_path', 'the path is empty.');
    if (FIXED.has(path[0]!)) this.refuse('invalid_change', `${path[0]} cannot be changed.`);
    let value: unknown = template;
    let place: Place | undefined;
    let keys: string[] = [];
    for (const [step, part] of path.entries()) {
      const at = path.slice(0, step).join(' > ') || 'the template';
      if (Array.isArray(value)) {
        const listKey = keys.join('.');
        if (!ROW_LISTS.has(listKey)) this.refuse('unknown_path', `${at} is a list of values: set it whole.`);
        const index = this.row(value, listKey, part);
        place = { rows: value, index, listKey };
        value = value[index];
        continue;
      }
      if (!isObject(value)) this.refuse('unknown_path', `${at} has nothing inside it: set it whole.`);
      const last = step === path.length - 1;
      // Own keys only: __proto__ or constructor name nothing.
      if (!Object.hasOwn(value, part) && !(absent && last && !(part in Object.prototype) && part !== 'prototype')) {
        this.refuse(
          'unknown_path',
          `${at} has no key «${part}». Its keys: ${Object.keys(value).join(', ')}.` +
            (last ? '' : ' An absent entry is added by setting it whole.'),
        );
      }
      keys = [...keys, part];
      place = { holder: value, key: part, listKey: keys.join('.') };
      value = Object.hasOwn(value, part) ? value[part] : undefined;
    }
    return place!;
  }

  // The list of rows the path names, and the key that says which it is.
  list(template: Json, path: readonly string[]): { rows: unknown[]; listKey: string } {
    const place = this.place(template, path);
    const rows = valueAt(place);
    if ('rows' in place || !ROW_LISTS.has(place.listKey) || !Array.isArray(rows)) {
      this.refuse('unknown_path', `${path.join(' > ')} is not a list of rows.`);
    }
    return { rows, listKey: place.listKey };
  }

  // The value of a set or an add, copied.
  value(value: unknown): unknown {
    if (value === undefined) this.refuse('invalid_change', 'value is required.');
    return copyOf(value);
  }

  // Where `before` or `after` puts a row in a list; the end with neither.
  spot(rows: unknown[], listKey: string, { before, after }: { before?: string | undefined; after?: string | undefined }) {
    if (before !== undefined && after !== undefined) this.refuse('invalid_change', 'give before or after, not both.');
    if (before !== undefined) return this.row(rows, listKey, before);
    if (after !== undefined) return this.row(rows, listKey, after) + 1;
    return rows.length;
  }

  apply(template: Json, change: TemplateChangeRequest): void {
    switch (change.op) {
      case 'set': {
        const value = this.value(change.value);
        const place = this.place(template, change.path, true);
        if (!('rows' in place)) {
          place.holder[place.key] = value;
          return;
        }
        // A replaced row is the same row: it keeps its uid unless the value
        // brings one.
        const old = place.rows[place.index];
        if (isObject(value) && value.uid === undefined && isObject(old) && old.uid !== undefined) value.uid = old.uid;
        place.rows[place.index] = value;
        return;
      }
      case 'remove': {
        const place = this.place(template, change.path);
        if ('rows' in place) place.rows.splice(place.index, 1);
        else delete place.holder[place.key];
        return;
      }
      case 'add': {
        const value = this.value(change.value);
        const { rows, listKey } = this.list(template, change.path);
        rows.splice(this.spot(rows, listKey, change), 0, value);
        return;
      }
      case 'move': {
        const place = this.place(template, change.path);
        if (!('rows' in place)) this.refuse('unknown_path', `${change.path.join(' > ')} is not a row of a list.`);
        if ((change.before === undefined) === (change.after === undefined)) {
          this.refuse('invalid_change', 'move takes exactly one of before and after.');
        }
        const { rows, index, listKey } = place;
        const anchor = this.row(rows, listKey, (change.before ?? change.after)!);
        if (anchor === index) this.refuse('invalid_change', 'a row cannot move beside itself.');
        const [row] = rows.splice(index, 1);
        const spot = anchor > index ? anchor - 1 : anchor;
        rows.splice(change.before === undefined ? spot + 1 : spot, 0, row);
        return;
      }
    }
  }
}

// The first key of `given` that `kept` does not have, as the path to it, with
// rows named as a path names them.
function droppedKey(given: unknown, kept: unknown, path: string[], keys: string[]): string[] | null {
  if (Array.isArray(given)) {
    const nameOf = ROW_LISTS.get(keys.join('.'));
    for (const [index, item] of given.entries()) {
      const name = (nameOf && isObject(item) && nameOf(item)) || String(index);
      const found = droppedKey(item, (kept as unknown[])[index], [...path, name], keys);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(given)) return null;
  for (const [key, item] of Object.entries(given)) {
    // Left undefined, a key reads as absent.
    if (item === undefined) continue;
    if (!isObject(kept) || !Object.hasOwn(kept, key)) return [...path, key];
    const found = droppedKey(item, kept[key], [...path, key], [...keys, key]);
    if (found) return found;
  }
  return null;
}

// The template with the changes made, in order, on a copy; throws a
// TemplatePatchError, and then no change is made. The result is not yet
// validated: a key the schema would drop is refused here, everything else
// when it is saved.
export function patchTemplate(template: Template, changes: readonly TemplateChangeRequest[]): Json {
  const copy = copyOf(template) as Json;
  changes.forEach((change, index) => new Change(index + 1).apply(copy, change));
  const parsed = templateSchema.safeParse(copy);
  const dropped = parsed.success ? droppedKey(copy, parsed.data, [], []) : null;
  if (dropped) {
    throw new TemplatePatchError(
      'unknown_path',
      `${dropped.join(' > ')}: the ${template.kind} template has no such key.`,
    );
  }
  return copy;
}
