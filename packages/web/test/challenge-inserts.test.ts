// @vitest-environment jsdom
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { parseAdventure, templates, type AdventureTemplate } from 'promptbook-format';
import { afterEach, describe, expect, it } from 'vitest';
import acquaSale from '../../format/fixtures/l-acqua-sale.md?raw';
import { analysis } from '../src/editor/analysis/field.js';
import type { Connect } from '../src/editor/analysis/client.js';
import { applySlash, slashEntries } from '../src/editor/cm/slash.js';
import type { Insert } from '../src/editor/inserts.js';
import { rowsOf, sceneOf, snippetsOf } from '../src/editor/ThisScene.js';
import { applyInsert } from '../src/editor/writes.js';
import { analysed } from './analysed.js';
import { openWorld, openWorldWith } from './open-world.js';

// New challenge, This challenge and its inserts (challenge-pages design
// decision D9), on the open-world template of the format tests.

const at = (text: string, needle: string, offset = 0) => {
  const index = text.indexOf(needle);
  if (index < 0) throw new Error(`not found: ${needle}`);
  return index + offset;
};

const menu = (text: string, pos: number, template: AdventureTemplate = openWorld) =>
  slashEntries(analysed(text, pos, template).state, pos, template).map((e) => `${e.group}: ${e.label} (${e.detail})`);

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((v) => v.destroy()));

// A view whose worker answers at once, or never, so its analysis is stale as
// soon as the text changes: what a write does must not depend on it.
function viewOf(doc: string, cursor: number, { template = openWorld, answers = true } = {}): EditorView {
  const connect: Connect = (receive) => ({
    send(request) {
      if (answers)
        queueMicrotask(() =>
          receive({ version: request.version, result: parseAdventure(request.text, { template: request.template }) }),
        );
    },
    dispose() {},
  });
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.cursor(cursor),
      extensions: analysis({ checked: true, template, connect }),
    }),
  });
  views.push(view);
  return view;
}

// The text with `‸` at the cursor.
const shown = (view: EditorView) => {
  const text = view.state.doc.toString();
  const { head } = view.state.selection.main;
  return `${text.slice(0, head)}‸${text.slice(head)}`;
};

// `doc` with its one `/` line chosen from the menu as `insert`.
function slash(doc: string, insert: Insert, template = openWorld): string {
  const view = viewOf(doc, at(doc, '\n/\n', 2), { template });
  applySlash(view, insert, template);
  return shown(view);
}

function insert(doc: string, pos: number, what: Insert, template = openWorld): string {
  const view = viewOf(doc, pos, { template });
  applyInsert(view, what, template);
  return shown(view);
}

const field = (label: string): Insert => ({ kind: 'field', label, unit: 'challenge' });

describe('the / menu and challenges', () => {
  it('offers New challenge in the challenges section and in a challenge, with the next number', () => {
    expect(menu(acquaSale, at(acquaSale, '## Sfide', 3))).toEqual([
      'insert: Riquadro (> [!riquadro])',
      'insert: Riquadro laterale (> [!riquadro|laterale])',
      'insert: New challenge (### S4.)',
    ]);
    const s1 = menu(acquaSale, at(acquaSale, '### S1.', 5));
    expect(s1.at(-1)).toBe('insert: New challenge (### S4.)');
    // Not in a place, nor in another section.
    expect(menu(acquaSale, at(acquaSale, '### L1.', 5)).join()).not.toContain('New challenge');
    expect(menu(acquaSale, at(acquaSale, '## Come può finire', 5)).join()).not.toContain('New challenge');
  });

  it('lists the missing fields, the boxes allowed there and the reference, and no reactions table', () => {
    const doc = '## Sfide\n\n### S1. Uno\n\n> [!leggi]\n> Testo.\n\n**Dove:** qui.\n';
    expect(menu(doc, at(doc, 'qui.'))).toEqual([
      'missing: Difficoltà e pericolo delle prove (recommended)',
      'missing: Possibili sventure (optional)',
      'missing: Possibili complicazioni (optional)',
      'missing: Approfondimenti (optional)',
      'insert: Da leggere (> [!leggi])',
      'insert: Riquadro laterale (> [!riquadro|laterale])',
      'insert: Reference (→ Sfide:)',
      'insert: New challenge (### S2.)',
    ]);
  });

  it('has nothing of challenges without the role', () => {
    const doc = '## Sfide\n\n### S1. Uno\n\nTesto.\n\n## Scene\n\n### S1. Uno\n\nTesto.\n';
    for (const pos of [3, at(doc, 'Testo.'), at(doc, '## Scene', 3), doc.length - 3]) {
      expect(menu(doc, pos, templates.avventura).join()).not.toMatch(/challenge/i);
    }
  });
});

describe('New challenge', () => {
  const NEW = '### S4. ‸\n\n**Dove:** \n\n**Difficoltà e pericolo delle prove**\n\n- ';

  it('writes the heading and the required and recommended fields, the cursor after the id', () => {
    const end = at(acquaSale, '## Come può finire');
    const doc = `${acquaSale.slice(0, end)}/\n\n${acquaSale.slice(end)}`;
    const out = slash(doc, { kind: 'challenge' });
    expect(out).toBe(`${acquaSale.slice(0, end)}${NEW}\n\n${acquaSale.slice(end)}`);
    const { model } = parseAdventure(out.replace('‸', 'Nuova'), { template: openWorld });
    expect(model.challenges.map((c) => c.id)).toEqual(['S1', 'S2', 'S3', 'S4']);
    expect(model.challenges[3]!.fields.map((f) => [f.label, f.known, f.form])).toEqual([
      ['Dove', true, 'inline'],
      ['Difficoltà e pericolo delle prove', true, 'block'],
    ]);
  });

  it('starts at 1 under an empty section', () => {
    expect(slash('## Sfide\n\n/\n', { kind: 'challenge' })).toBe(`## Sfide\n\n${NEW.replace('S4', 'S1')}\n`);
  });

  it('writes nothing once its section or the role is gone', () => {
    const doc = '## Altro\n\n/\n';
    expect(slash(doc, { kind: 'challenge' })).toBe('## Altro\n\n/‸\n');
    const mine = '## Sfide\n\n/\n';
    expect(slash(mine, { kind: 'challenge' }, templates.avventura)).toBe('## Sfide\n\n/‸\n');
  });
});

describe('the inserts of a challenge', () => {
  const s1 = (body: string) => `## Sfide\n\n### S1. Uno\n\n${body}\n\n### S2. Due\n\nTesto.\n`;
  const READ = '> [!leggi]\n> Testo.';
  const TESTS = '**Difficoltà e pericolo delle prove**\n\n- Una prova.\n\nAltro testo della prova.';

  it('put a missing «Dove» before the other fields, after what opens the challenge', () => {
    const doc = s1(`${READ}\n\n${TESTS}`);
    expect(insert(doc, at(doc, 'Una prova'), field('Dove'))).toBe(s1(`${READ}\n\n**Dove:** ‸\n\n${TESTS}`));
    // A box or a paragraph above the first field stays above «Dove», which
    // would take the paragraph as its own.
    const opened = s1(`Un paragrafo.\n\n> [!riquadro|laterale] Nota\n> Testo.\n\n${TESTS}`);
    expect(insert(opened, at(opened, 'Un par'), field('Dove'))).toBe(
      s1(`Un paragrafo.\n\n> [!riquadro|laterale] Nota\n> Testo.\n\n**Dove:** ‸\n\n${TESTS}`),
    );
    // And a read-aloud written after a field does not pull «Dove» into it.
    const late = s1(`${TESTS}\n\n${READ}\n\nFine della prova.`);
    expect(insert(late, at(late, 'Una prova'), field('Dove'))).toBe(s1(`**Dove:** ‸\n\n${TESTS}\n\n${READ}\n\nFine della prova.`));
  });

  it('put a missing field after all that the one before it holds', () => {
    const doc = s1(`**Dove:** qui.\n\n${TESTS}\n\n**Approfondimenti**\n\nProsa.`);
    expect(insert(doc, at(doc, 'qui.'), field('Possibili complicazioni'))).toBe(
      s1(`**Dove:** qui.\n\n${TESTS}\n\n**Possibili complicazioni**\n\n- ‸\n\n**Approfondimenti**\n\nProsa.`),
    );
  });

  it('put a field in a challenge that has only its heading, and the read-aloud first', () => {
    const bare = '## Sfide\n\n### S1. Uno\n';
    expect(insert(bare, at(bare, 'Uno'), field('Dove'))).toBe('## Sfide\n\n### S1. Uno\n\n**Dove:** ‸\n');
    const doc = s1('**Dove:** qui.');
    expect(insert(doc, at(doc, 'qui.'), { kind: 'readAloud', unit: 'challenge' })).toBe(s1('> [!leggi]\n> ‸\n\n**Dove:** qui.'));
  });

  it('go to a field already there instead of writing it twice, from a stale list too', () => {
    const doc = s1('**Dove:** qui.');
    expect(insert(doc, at(doc, '### S1'), field('Dove'))).toBe(s1('‸**Dove:** qui.'));
    const typed = s1('**Dove:** qui.\n\n/');
    expect(slash(typed, field('Dove')).replace('‸', '')).toBe(s1('**Dove:** qui.\n\n'));
    // The analysis never came: the write parses the text as it is.
    const view = viewOf(doc, at(doc, 'qui.'), { answers: false });
    view.dispatch({ changes: { from: at(doc, '\n\n### S2'), insert: '\n\n**Possibili sventure:** Ferito.' } });
    applyInsert(view, field('Possibili sventure'), openWorld);
    expect(view.state.doc.toString().match(/Possibili sventure/g)).toHaveLength(1);
  });

  it('write nothing once the cursor is in no challenge', () => {
    const doc = '## Luoghi\n\n### L1. Uno\n\nTesto.\n\n/\n';
    expect(insert(doc, at(doc, 'Testo.'), field('Dove')).replace('‸', '')).toBe(doc);
    expect(slash(doc, field('Dove')).replace('‸', '')).toBe(doc);
    // And a scene's field does not go in a challenge.
    const mine = s1('Testo.');
    expect(insert(mine, at(mine, 'Testo.'), { kind: 'field', label: 'In gioco' }).replace('‸', '')).toBe(mine);
  });
});

describe('This challenge', () => {
  const rows = (doc: string, pos: number, template = openWorld) =>
    rowsOf(sceneOf(analysed(doc, pos, template).state)!).map((r) => `${r.present ? '✓' : '○'} ${r.name} (${r.requirement})`);

  it('lists the read-aloud and the challenge fields in order, ticked when present', () => {
    const doc = '## Sfide\n\n### S1. Uno\n\n**Approfondimenti**\n\nProsa.\n';
    expect(sceneOf(analysed(doc, at(doc, 'Prosa'), openWorld).state)).toMatchObject({ kind: 'challenge', id: 'S1' });
    expect(rows(doc, at(doc, 'Prosa'))).toEqual([
      '○ Da leggere (recommended)',
      '○ Dove (required)',
      '○ Difficoltà e pericolo delle prove (recommended)',
      '○ Possibili sventure (optional)',
      '○ Possibili complicazioni (optional)',
      '✓ Approfondimenti (optional)',
    ]);
    expect(rows(acquaSale, at(acquaSale, '### S1.')).every((r) => r.startsWith('✓'))).toBe(true);
  });

  it('has the read-aloud row only when the template allows the box in a challenge', () => {
    const without = openWorldWith((t) => {
      const box = t.callouts.find((c) => c.role === 'readAloud')!;
      box.allowedIn = ['scene'];
    });
    expect(rows('## Sfide\n\n### S1. Uno\n', 15, without)[0]).toBe('○ Dove (required)');
  });

  it('offers the boxes a challenge may hold, and no reactions table', () => {
    expect(snippetsOf(openWorld, 'challenge').map((s) => s.label)).toEqual(['Read-aloud', 'Side box', '→ Reference']);
    expect(snippetsOf(openWorld, 'scene').map((s) => s.label)).toEqual([
      'Read-aloud',
      'Handout',
      'Box',
      'Side box',
      '→ Reference',
      'Reactions table',
    ]);
  });
});
