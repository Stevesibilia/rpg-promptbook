// @vitest-environment jsdom
import { acceptCompletion, completionStatus, currentCompletions, startCompletion } from '@codemirror/autocomplete';
import { ensureSyntaxTree } from '@codemirror/language';
import { ChangeSet, EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { templates, type AdventureTemplate } from 'promptbook-format';
import { afterEach, describe, expect, it, vi } from 'vitest';
import acquaSale from '../../format/fixtures/l-acqua-sale.md?raw';
import traghetto from '../../format/fixtures/il-traghetto-delle-undici.md?raw';
import { analysis, setAnalysis } from '../src/editor/analysis/field.js';
import { markdownWithTables } from '../src/editor/cm/language.js';
import { inlineItems, previewConfigOf } from '../src/editor/cm/preview.js';
import { referenceOptions, slashEntries, slashMenu } from '../src/editor/cm/slash.js';
import { analysed, parse } from './analysed.js';

// References to challenges, and the prefix SF beside S, on the built-in
// templates for Not the End (nte-builtin-templates design decisions D3, D7).

const { avventura, avventuraNte, openWorldNte } = templates;

// jsdom has no layout: the view measures its text with this.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((v) => v.destroy()));

// An editor on `doc` with its analysis in, the cursor at the `‸`.
function editor(marked: string, template: AdventureTemplate): EditorView {
  const cursor = marked.indexOf('‸');
  const doc = marked.replace('‸', '');
  const connect = () => ({ send() {}, dispose() {} });
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.cursor(cursor),
      extensions: [analysis({ checked: true, template, connect }), slashMenu(template, true)],
    }),
  });
  views.push(view);
  const result = parse(doc, template);
  view.dispatch({ effects: setAnalysis.of({ doc: view.state.doc, result, changes: ChangeSet.empty(doc.length) }) });
  return view;
}

// What the completion offers at the cursor; nothing when it stays closed.
async function offered(view: EditorView): Promise<string[]> {
  startCompletion(view);
  await vi.waitFor(() => expect(completionStatus(view.state)).not.toBe('pending'));
  return currentCompletions(view.state).map((c) => c.label);
}

// A place with `line` under it, then the challenges and the sheets given.
const page = (line: string, challenges: string[], sheets: string[] = []) =>
  [
    '## Luoghi',
    '### L1. La piazza',
    line,
    '## Sfide',
    ...challenges.map((c) => `### ${c}\n\nTesto.`),
    ...(sheets.length ? ['## Schede', ...sheets.map((s) => `### ${s}\n\n- **Tipo:** comparsa`)] : []),
    '',
  ].join('\n\n');

const three = ['S1. Ettore Brusa', 'S2. La galleria', 'S3. Berto e la dinamite'];

describe('the completion after the marker', () => {
  it('offers the challenges of a document without sheets, in its order', async () => {
    expect(await offered(editor(page('→ Sfide: ‸', three), openWorldNte))).toEqual(three);
  });

  it('offers the challenges, then the sheets', async () => {
    const view = editor(page('→ Sfide: ‸', three.slice(0, 1), ['Maresciallo Sartori']), openWorldNte);
    expect(await offered(view)).toEqual(['S1. Ettore Brusa', 'Maresciallo Sartori']);
  });

  it('opens on the sheets alone in a document without challenges', async () => {
    const view = editor(page('→ Sfide: ‸', [], ['Maresciallo Sartori']), openWorldNte);
    expect(await offered(view)).toEqual(['Maresciallo Sartori']);
  });

  it('narrows by the title and by the id, and writes the id alone', async () => {
    const byTitle = editor(page('→ Sfide: Brusa‸', three), openWorldNte);
    expect(await offered(byTitle)).toEqual(['S1. Ettore Brusa']);
    await vi.waitFor(() => expect(acceptCompletion(byTitle)).toBe(true));
    expect(byTitle.state.doc.toString()).toBe(page('→ Sfide: S1', three));

    const byId = editor(page('→ Sfide: S2‸', three), openWorldNte);
    expect((await offered(byId))[0]).toBe('S2. La galleria');
    await vi.waitFor(() => expect(acceptCompletion(byId)).toBe(true));
    expect(byId.state.doc.toString()).toBe(page('→ Sfide: S2', three));
  });

  it('writes a sheet by its name, as before', async () => {
    const view = editor(page('→ Sfide: Sart‸', three, ['Maresciallo Sartori']), openWorldNte);
    expect(await offered(view)).toEqual(['Maresciallo Sartori']);
    await vi.waitFor(() => expect(acceptCompletion(view)).toBe(true));
    expect(view.state.doc.toString()).toContain('→ Sfide: Maresciallo Sartori\n');
  });

  it('leaves out a challenge without an id, and offers a repeated id once', async () => {
    const view = editor(page('→ Sfide: ‸', ['S1. Ettore Brusa', 'La frana', 'S1. Un altro']), openWorldNte);
    expect(await offered(view)).toEqual(['S1. Ettore Brusa']);
    // Nothing to offer: it stays closed.
    expect(await offered(editor(page('→ Sfide: ‸', ['La frana']), openWorldNte))).toEqual([]);
  });

  it('stays closed after a comma', async () => {
    expect(await offered(editor(page('→ Sfide: S1, ‸', three), openWorldNte))).toEqual([]);
  });

  it('offers only the sheets in «Avventura»', async () => {
    const doc = '## Scene\n\n### S1. Uno\n\n→ Schede: ‸\n\n## Sfide\n\n### S1. Brusa\n\n## Schede\n\n### Sartori\n\n- **Tipo:** comparsa\n';
    expect(await offered(editor(doc, avventura))).toEqual(['Sartori']);
  });
});

describe('the prefix SF', () => {
  const at = (needle: string) => traghetto.indexOf(needle) + 5;
  const detail = (pos: number, label: string) =>
    slashEntries(analysed(traghetto, pos, avventuraNte).state, pos, avventuraNte).find((e) => e.label === label)?.detail;

  it('has its own next number, and so have the scenes', () => {
    expect(detail(at('### SF1.'), 'New challenge')).toBe('### SF3.');
    expect(detail(at('### S1.'), 'New scene')).toBe('### S3.');
  });

  it('is completed with its whole id', () => {
    expect(referenceOptions(analysed(traghetto, 0, avventuraNte).state).slice(0, 2).map((o) => o.apply)).toEqual(['SF1', 'SF2']);
    expect(referenceOptions(analysed(acquaSale, 0, openWorldNte).state).slice(0, 3).map((o) => o.apply)).toEqual(['S1', 'S2', 'S3']);
  });

  it('is styled whole in the live preview', () => {
    const doc = '## Scene\n\n### S1. Uno\n\n## Sfide\n\n### SF1. Due\n\n### SF12. Tre\n\n### SX1. Altro\n';
    const state = EditorState.create({ doc, extensions: markdownWithTables() });
    ensureSyntaxTree(state, doc.length, 5000);
    const ids = inlineItems(state, [{ from: 0, to: doc.length }], previewConfigOf(avventuraNte, true)).flatMap((i) =>
      i.kind === 'mark' && i.className === 'cm-sid' ? [doc.slice(i.from, i.to)] : [],
    );
    expect(ids).toEqual(['S1.', 'SF1.', 'SF12.']);
  });
});
