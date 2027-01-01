import { ensureSyntaxTree } from '@codemirror/language';
import { ChangeSet, EditorSelection, EditorState } from '@codemirror/state';
import { parseAdventure, templates, type AdventureTemplate, type ParseResult } from 'promptbook-format';
import { markdownWithTables } from '../src/editor/cm/language.js';
import { analysis, setAnalysis } from '../src/editor/analysis/field.js';

export const parse = (text: string, template: AdventureTemplate = templates.avventura): ParseResult =>
  parseAdventure(text, { template });

const noWorker = (): never => {
  throw new Error('no worker in these tests');
};

// A state whose analysis is the result for its own text: fresh. The cursor
// at `cursor`, 0 by default.
export function analysed(
  doc: string,
  cursor = 0,
  template: AdventureTemplate = templates.avventura,
): { state: EditorState; result: ParseResult } {
  const result = parse(doc, template);
  let state = EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: analysis({ checked: true, template, connect: noWorker }),
  });
  state = state.update({
    effects: setAnalysis.of({ doc: state.doc, result, changes: ChangeSet.empty(state.doc.length) }),
  }).state;
  return { state, result };
}

// A campaign's state: not parsed, with its Markdown tree complete.
export function campaign(doc: string, cursor = 0): EditorState {
  const state = EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: [markdownWithTables(), analysis({ checked: false, template: templates.avventura, connect: noWorker })],
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}
