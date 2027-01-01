import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { templates, type AdventureTemplate } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import acquaSale from '../../format/fixtures/l-acqua-sale.md?raw';
import { challengePrefix } from '../src/editor/challenges.js';
import { rowsOf } from '../src/editor/Checks.js';
import { markdownWithTables } from '../src/editor/cm/language.js';
import { inlineItems, previewConfigOf } from '../src/editor/cm/preview.js';
import { sceneMove } from '../src/editor/moveScene.js';
import { currentItem, outlineOf } from '../src/editor/outline.js';
import { syntaxOf } from '../src/editor/syntax.js';
import { analysed } from './analysed.js';
import { openWorld } from './open-world.js';

// Challenges in the editor (challenge-pages design decision D9), on the
// open-world template of the format tests.

const at = (text: string, needle: string, offset = 0) => {
  const index = text.indexOf(needle);
  if (index < 0) throw new Error(`not found: ${needle}`);
  return index + offset;
};

// The sample with S2's «Dove» gone: one problem, in S2.
const s2 = at(acquaSale, '### S2. ');
const dove = at(acquaSale.slice(s2), '**Dove:** ') + s2;
const withoutDove = acquaSale.slice(0, dove) + acquaSale.slice(acquaSale.indexOf('\n', dove) + 2);

describe('challenges in the outline', () => {
  it('are listed under their section with their ids, and cannot be moved', () => {
    const { state } = analysed(acquaSale, 0, openWorld);
    const items = outlineOf(state);
    const from = items.findIndex((i) => i.name === 'Sfide');
    expect(items.slice(from, from + 5).map((i) => [i.key, i.depth, i.id, i.name, i.place, i.movable])).toEqual([
      [items[from]!.key, 0, null, 'Sfide', 'Sfide', false],
      ['challenge:0', 1, 'S1', 'Ettore Brusa', 'S1 · Ettore Brusa', false],
      ['challenge:1', 1, 'S2', 'La galleria', 'S2 · La galleria', false],
      ['challenge:2', 1, 'S3', 'Berto e la dinamite', 'S3 · Berto e la dinamite', false],
      [items[from + 4]!.key, 0, null, 'Come può finire', 'Come può finire', false],
    ]);
    // A click puts the cursor on the heading, and the cursor is then in it.
    const head = items[from + 1]!.head;
    expect(acquaSale.slice(head).startsWith('### S1. Ettore Brusa')).toBe(true);
    expect(currentItem(state, head)?.key).toBe('challenge:0');
    expect(sceneMove(state, head, { by: 1 })).toBeNull();
    // The places are still scenes, and still move.
    expect(items.filter((i) => i.movable).map((i) => i.id)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5']);
  });

  it('carry their problems, which Checks places by the id', () => {
    const { state, result } = analysed(withoutDove, 0, openWorld);
    const mine = result.problems.filter((p) => p.code.startsWith('challenge.'));
    expect(mine.map((p) => [p.code, p.sceneId])).toEqual([['challenge.field.missing', 'S2']]);
    const badges = outlineOf(state).filter((i) => i.kind === 'challenge' || i.name === 'Sfide');
    expect(badges.map((i) => [i.id ?? i.name, i.badge])).toEqual([
      ['Sfide', null],
      ['S1', null],
      ['S2', { count: 1, severity: 'error' }],
      ['S3', null],
    ]);
    const row = rowsOf(state).shown.find((r) => r.problem.code === 'challenge.field.missing')!;
    const line = withoutDove.slice(0, s2).split('\n').length;
    expect(row.where).toBe(`S2 · line ${line}`);
  });

  it('shows the heading of one without an id', () => {
    const { state } = analysed('## Sfide\n\n### La frana\n\nTesto.\n', 0, openWorld);
    const item = outlineOf(state).find((i) => i.kind === 'challenge')!;
    expect([item.id, item.name, item.place]).toEqual([null, 'La frana', 'La frana']);
  });
});

describe('challenges in the live preview', () => {
  const ids = (doc: string, template: AdventureTemplate, checked = true) => {
    const state = EditorState.create({ doc, extensions: markdownWithTables() });
    ensureSyntaxTree(state, doc.length, 5000);
    return inlineItems(state, [{ from: 0, to: doc.length }], previewConfigOf(template, checked)).flatMap((i) =>
      i.kind === 'mark' && i.className === 'cm-sid' ? [doc.slice(i.from, i.to)] : [],
    );
  };
  const doc = '## Luoghi\n\n### L1. La piazza\n\n## Sfide\n\n### S1. Brusa\n\n### X1. Altro\n\n### SL2. Altro\n';

  it('style the id as a scene’s', () => {
    expect(ids(doc, openWorld)).toEqual(['L1.', 'S1.']);
    expect(ids(doc, openWorld, false)).toEqual([]);
  });

  it('style only the scenes’ id without the role', () => {
    expect(ids(doc, templates.avventura)).toEqual(['S1.']);
    // A prefix alone, with no section for it, styles nothing.
    const prefixOnly = { ...openWorld, sections: openWorld.sections.filter((s) => s.role !== 'challenges') };
    expect(challengePrefix(prefixOnly)).toBeNull();
    expect(ids(doc, prefixOnly)).toEqual(['L1.']);
  });
});

describe('challenges in the syntax sheet', () => {
  const group = (template: AdventureTemplate, title: string) => syntaxOf(template).find((g) => g.title.startsWith(title));

  it('list the fields and the prefix', () => {
    const fields = group(openWorld, 'Challenge fields')!;
    expect(fields.title).toBe('Challenge fields, in this order (under ### S1. Title in «Sfide»)');
    expect(fields.rows.map((r) => `${r.syntax} | ${r.requirement}`)).toEqual([
      '**Dove:** … | required',
      '**Difficoltà e pericolo delle prove**, then text, lists or tables | recommended',
      '**Possibili sventure:** … | optional',
      '**Possibili complicazioni**, then text, lists or tables | optional',
      '**Approfondimenti**, then text, lists or tables | optional',
    ]);
    expect(group(openWorld, 'Ids')!.rows.slice(0, 2).map((r) => `${r.name}: ${r.syntax}`)).toEqual([
      'Scene: ### L1. Title',
      'Challenge: ### S1. Title',
    ]);
    expect(group(openWorld, 'References')!.rows.map((r) => r.syntax)).toContain('→ Sfide: S1');
    expect(group(openWorld, 'Callouts')!.rows[0]!.note).toBe('no title · in scenes, challenges · at least 1 per place');
  });

  it('are not there without the role', () => {
    expect(JSON.stringify(syntaxOf(templates.avventura))).not.toMatch(/challenge/i);
  });
});
