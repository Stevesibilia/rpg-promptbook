import {
  autocompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { EditorSelection, type EditorState, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { findKind, type AdventureTemplate, type CalloutDefinition, type Model, type Place, type Scene } from 'promptbook-format';
import { analysisField, writableResult } from '../analysis/field.js';
import { insertText, placeInsert, unitAt, type Insert, type UnitKind } from '../inserts.js';
import { challengePrefix } from '../challenges.js';
import { currentItem, outlineOf, type OutlineItem } from '../outline.js';
import { projectSystem, typeKeyOf } from '../system.js';
import { frontMatterOf } from './preview.js';
import { write } from '../writes.js';

// The `/` insert menu and the references' completion (design decision 9).

export type SlashInsert = Insert | { kind: 'heading'; level: 2 | 3 };

export interface SlashEntry {
  label: string;
  detail: string;
  group: 'missing' | 'sheets' | 'insert' | 'headings';
  insert: SlashInsert;
}

const groups: Record<SlashEntry['group'], { name: string; rank: number }> = {
  missing: { name: 'Missing fields', rank: 0 },
  sheets: { name: 'Insert a sheet', rank: 1 },
  insert: { name: 'Insert', rank: 2 },
  headings: { name: 'Headings', rank: 3 },
};

// The `/` line holding `pos`: a `/` alone at the start of the line, then
// what was typed after it to narrow the menu, with the cursor at its end.
export function slashLine(state: EditorState, pos: number): { from: number; to: number; query: string } | null {
  const line = state.doc.lineAt(pos);
  if (pos !== line.to) return null;
  const match = /^\/([^/]*)$/.exec(line.text);
  return match ? { from: line.from, to: line.to, query: match[1]! } : null;
}

const headings: SlashEntry[] = [
  { label: 'Section heading', detail: '##', group: 'headings', insert: { kind: 'heading', level: 2 } },
  { label: 'Subheading', detail: '###', group: 'headings', insert: { kind: 'heading', level: 3 } },
];

// The item the `/` line belongs to. Typed on a blank line after an item's
// last line (under a bare «## Schede», after the last sheet), the analysis
// does not hold the `/` yet and no item holds the line; the next parse puts
// it in the item before it, the latest one that starts before it, the
// deepest of those.
function slashItem(state: EditorState, pos: number): OutlineItem | null {
  const holding = currentItem(state, pos);
  if (holding) return holding;
  let before: OutlineItem | null = null;
  for (const item of outlineOf(state)) {
    if (item.from > pos) continue;
    if (!before || item.from > before.from || (item.from === before.from && item.depth > before.depth)) before = item;
  }
  return before;
}

const calloutSyntax = (c: CalloutDefinition) => `> [!${c.meta ? `${c.type}|${c.meta}` : c.type}]`;

// What the menu offers at `pos`, from the latest analysis (fresh or stale:
// it only lists; choosing an entry parses again). In a scene, its missing
// fields first, then the callouts allowed there and not yet at their limit,
// the sheet reference, the reactions table when it has none, and New scene;
// in a section, the callouts allowed in it, and New scene in the scenes
// section. A challenge and its section are offered the same way, with New
// challenge and no reactions table (challenge-pages design decision D9); a
// challenge has no limit on its boxes (D4). A campaign gets the two headings.
export function slashEntries(state: EditorState, pos: number, template: AdventureTemplate): SlashEntry[] {
  const value = state.field(analysisField, false);
  if (!value?.checked) {
    const fm = frontMatterOf(state.doc);
    return fm && pos <= fm.to ? [] : headings;
  }
  const model = value.result?.model;
  const item = model ? slashItem(state, pos) : null;
  if (!model || !item) return [];

  const boxEntry = (c: CalloutDefinition): SlashEntry => ({
    label: c.label,
    detail: calloutSyntax(c),
    group: 'insert',
    insert: { kind: 'callout', callout: c },
  });
  const callouts = (allowed: (places: readonly Place[]) => boolean, count: (c: CalloutDefinition) => number) =>
    template.callouts
      .filter((c) => allowed(c.allowedIn) && (c.perPlace.max === null || count(c) < c.perPlace.max))
      .map(boxEntry);
  const newScene = (): SlashEntry => ({
    label: 'New scene',
    detail: insertText({ kind: 'scene' }, template, model).text.trim(),
    group: 'insert',
    insert: { kind: 'scene' },
  });

  const newChallenge = (): SlashEntry[] =>
    challengePrefix(template) === null
      ? []
      : [
          {
            label: 'New challenge',
            detail: insertText({ kind: 'challenge' }, template, model).text.split('\n', 1)[0]!.trim(),
            group: 'insert',
            insert: { kind: 'challenge' },
          },
        ];
  const missing = (unit: Scene, kind: UnitKind): SlashEntry[] => {
    const present = new Set(unit.fields.filter((f) => f.known).map((f) => f.label));
    const fields = kind === 'scene' ? template.sceneFields : (template.challengeFields ?? []);
    return fields
      .filter((f) => !present.has(f.label))
      .map((f) => ({ label: f.label, detail: f.requirement, group: 'missing', insert: { kind: 'field', label: f.label, unit: kind } }));
  };
  const reference: SlashEntry = {
    // To a sheet, or to a challenge too where there are any.
    label: challengePrefix(template) === null ? 'Sheet reference' : 'Reference',
    detail: template.references.marker,
    group: 'insert',
    insert: { kind: 'sheetRef' },
  };

  if (item.kind === 'scene') {
    const scene = model.scenes[item.index]!;
    const count = (c: CalloutDefinition) =>
      scene.boxes.filter((b) => b.kind === 'callout' && b.type === c.type && b.meta === (c.meta ?? null)).length;
    return [
      ...missing(scene, 'scene'),
      ...callouts((places) => places.includes('scene'), count),
      reference,
      ...(scene.reactions
        ? []
        : [
            {
              label: 'Reactions table',
              detail: `| ${template.tables.reactions.firstHeader}… |`,
              group: 'insert' as const,
              insert: { kind: 'reactions' as const },
            },
          ]),
      newScene(),
    ];
  }
  if (item.kind === 'challenge') {
    return [
      ...missing(model.challenges[item.index]!, 'challenge'),
      ...template.callouts.filter((c) => c.allowedIn.includes('challenge')).map(boxEntry),
      reference,
      ...newChallenge(),
    ];
  }
  // Under «Schede», a sheet of each kind of the project's system first
  // (design D9); not among the pregenerated characters.
  const sheetKinds = (): SlashEntry[] => {
    const system = projectSystem(model, template);
    const typeKey = typeKeyOf(template);
    if (!system || typeKey === undefined) return [];
    return system.kinds.map((kind): SlashEntry => {
      // The keys the insert writes after the type key, four at most.
      const keys = kind.fields.filter((f) => f.requirement !== 'optional').map((f) => f.key);
      return {
        label: `Sheet: ${kind.name}`,
        detail: keys.length === 0 ? typeKey : keys.length > 4 ? `${keys.slice(0, 4).join(', ')}…` : keys.join(', '),
        group: 'sheets',
        insert: { kind: 'sheet', sheetKind: kind },
      };
    });
  };

  if (item.kind === 'section') {
    const role = model.sections[item.index]!.role;
    return [
      ...(role === 'sheets' ? sheetKinds() : []),
      ...callouts(
        (places) => places.includes('anySection') || (!!role && places.includes(role)),
        () => 0,
      ),
      ...(role === 'scenes' ? [newScene()] : []),
      ...(role === 'challenges' ? newChallenge() : []),
    ];
  }
  if (item.kind === 'sheet' || item.kind === 'pregenerated' || item.kind === 'character') {
    return [
      ...(item.kind === 'sheet' ? sheetKinds() : []),
      ...callouts(
        (places) => places.includes('sheet') || places.includes('anySection'),
        () => 0,
      ),
    ];
  }
  return [];
}

// Replaces the `/` line with the chosen insert, from a result that is never
// stale. Nothing happens when the line under the menu is no longer a `/`
// line (another tab changed it).
export function applySlash(view: EditorView, insert: SlashInsert, template: AdventureTemplate): void {
  const { state } = view;
  const slash = slashLine(state, state.selection.main.head);
  if (!slash) return;
  if (insert.kind === 'heading') {
    const text = `${'#'.repeat(insert.level)} `;
    write(view, [{ from: slash.from, to: slash.to, insert: text }], {
      selection: EditorSelection.single(slash.from + text.length),
      userEvent: 'input.complete',
    });
    return;
  }
  const result = writableResult(state);
  if (!result) return;
  // Listed from an older analysis: the kind must still be one of the
  // system the front matter names now, else nothing is written.
  if (insert.kind === 'sheet') {
    const kind = findKind(projectSystem(result.model, template), insert.sheetKind.name);
    if (!kind) return;
    insert = { kind: 'sheet', sheetKind: kind };
  }
  const existing = insert.kind === 'field' ? existingField(result.model, slash.from, insert.label, insert.unit ?? 'scene') : null;
  if (existing !== null) {
    // Listed from an older analysis; the field is there now: no second copy,
    // the `/` goes and the cursor moves to the field.
    const at = existing > slash.from ? existing - (slash.to - slash.from) : existing;
    write(view, [{ from: slash.from, to: slash.to, insert: '' }], {
      selection: EditorSelection.single(at),
      userEvent: 'input.complete',
      scroll: true,
    });
    return;
  }
  const placed = placeInsert(insert, {
    text: state.doc.toString(),
    model: result.model,
    template,
    pos: slash.from,
    at: { from: slash.from, to: slash.to },
  });
  if (!placed) return;
  write(view, [placed.edit], {
    selection: EditorSelection.single(placed.cursor),
    userEvent: 'input.complete',
    scroll: true,
  });
  if (placed.complete) startCompletion(view);
}

function existingField(model: Model, pos: number, label: string, kind: UnitKind): number | null {
  const held = unitAt(model, pos);
  const field = (held?.kind === kind ? held.unit : null)?.fields.find((f) => f.known && f.label === label);
  return field ? field.range.start.offset : null;
}

function slashResult(template: AdventureTemplate, context: CompletionContext): CompletionResult | null {
  const slash = slashLine(context.state, context.pos);
  if (!slash) return null;
  const entries = slashEntries(context.state, slash.from, template);
  if (!entries.length) return null;
  return {
    from: slash.from + 1,
    to: context.pos,
    // Narrowed by CodeMirror as the user types, without asking again, so
    // Enter right after typing picks from the menu shown; the boost keeps
    // the order above.
    validFor: /^[^/]*$/,
    options: entries.map((entry, i): Completion => ({
      label: entry.label,
      detail: entry.detail,
      section: groups[entry.group],
      boost: Math.max(-99, 99 - i),
      apply: (view) => applySlash(view, entry.insert, template),
    })),
  };
}

// The text after the references marker on the cursor's line, up to the
// cursor: what a challenge or a sheet name completes. Null past a comma or a bracket,
// where the name has ended.
export function sheetQuery(state: EditorState, pos: number, marker: string): { from: number; query: string } | null {
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const at = before.lastIndexOf(`${marker} `);
  if (at < 0) return null;
  const from = at + marker.length + 1;
  const query = before.slice(from);
  if (/[,;()«»]/.test(query)) return null;
  return { from: line.from + from, query };
}

// The sheet names of the latest analysis.
export function sheetNames(state: EditorState): string[] {
  const sheets = state.field(analysisField, false)?.result?.model.sheets ?? [];
  return [...new Set(sheets.map((s) => s.name))];
}

// What completes after the marker: the challenges of the latest analysis,
// shown as «S1. Ettore Brusa» and written as their id, then the sheet names
// (nte-builtin-templates design decision D7). A challenge without an id cannot
// be referred to; of a repeated id, the first. Without the role there are no
// challenges to offer.
export function referenceOptions(state: EditorState): Completion[] {
  const challenges = new Map<string, Completion>();
  for (const { id, title } of state.field(analysisField, false)?.result?.model.challenges ?? []) {
    if (id !== null && !challenges.has(id)) challenges.set(id, { label: `${id}. ${title}`, apply: id });
  }
  return [...challenges.values(), ...sheetNames(state).map((label) => ({ label }))];
}

function referenceResult(template: AdventureTemplate, context: CompletionContext): CompletionResult | null {
  const at = sheetQuery(context.state, context.pos, template.references.marker);
  if (!at) return null;
  const options = referenceOptions(context.state);
  if (!options.length) return null;
  return {
    from: at.from,
    to: context.pos,
    validFor: /^[^,;()«»]*$/,
    // In the order of the document, the challenges first.
    options: options.map((option, i) => ({ ...option, boost: Math.max(-99, 99 - i) })),
  };
}

// One source for both: a second source would be asked again at every
// keystroke, and while it is pending CodeMirror disables the open menu, so
// Enter typed quickly after a letter would insert a line break.
function source(template: AdventureTemplate, checked: boolean): CompletionSource {
  return (context) => slashResult(template, context) ?? (checked ? referenceResult(template, context) : null);
}

// The completion: the `/` menu, and for an adventure or a one-shot the
// references; a campaign's menu has the headings only. No delays: CodeMirror
// queries after 100 ms without typing and ignores Enter for 75 ms after the
// menu opens, so a quick «/new⏎» would type a line break.
export function slashMenu(template: AdventureTemplate, checked: boolean): Extension {
  return autocompletion({
    override: [source(template, checked)],
    icons: false,
    activateOnTypingDelay: 0,
    interactionDelay: 0,
  });
}
