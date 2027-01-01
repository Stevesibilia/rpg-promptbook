import { describe, expect, it } from 'vitest';
import type { Model } from '../src/index.js';
import { parse, uncoveredBlocks } from './helpers.js';
import { acquaSale, openWorldWith, parseOpen } from './open-world.js';

const challenge = (body: string) => `## Sfide\n\n### S1. Ettore Brusa\n\n${body}\n`;
const read = (body: string) => {
  const result = parseOpen(challenge(body));
  return { ...result, first: result.model.challenges[0]! };
};
const unplaced = (model: Model) => model.unplaced.map((u) => u.text);

describe("the challenges of «L'acqua sale»", () => {
  const { model } = parseOpen(acquaSale);

  it('are S1 to S3, beside the places L1 to L5', () => {
    expect(model.challenges.map((c) => [c.id, c.title])).toEqual([
      ['S1', 'Ettore Brusa'],
      ['S2', 'La galleria'],
      ['S3', 'Berto e la dinamite'],
    ]);
    expect(model.scenes.map((s) => s.id)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5']);
    expect(model.sheets).toEqual([]);
    expect(model.unplaced).toEqual([]);
  });

  it('have their fields, all known, with what follows each', () => {
    for (const c of model.challenges) {
      expect(c.fields.map((f) => [f.label, f.known, f.form, f.blocks.map((b) => b.kind)])).toEqual([
        ['Dove', true, 'inline', []],
        ['Difficoltà e pericolo delle prove', true, 'block', ['list']],
        ['Possibili sventure', true, 'inline', []],
        ['Possibili complicazioni', true, 'block', ['list']],
        ['Approfondimenti', true, 'block', ['paragraph']],
      ]);
      expect(c.readAlouds).toEqual([`${c.id}.1`]);
      expect(c.boxes.map((b) => b.id)).toEqual([`${c.id}.1`, `${c.id}.2`]);
      expect([c.reactions, c.tables]).toEqual([null, []]);
    }
    expect(model.challenges[0]!.fields[0]!.text).toBe('L3.');
  });

  it('are a plain section when the template gives it no role', () => {
    const plain = openWorldWith((t) => delete t.sections.find((s) => s.name === 'Sfide')!.role);
    expect(parseOpen(acquaSale, plain).model.challenges).toEqual([]);
  });

  it('leave no block out of the model and the problems', () => {
    expect(uncoveredBlocks(acquaSale, parseOpen(acquaSale))).toEqual([]);
  });
});

describe('what belongs to a field of a challenge', () => {
  it('is every paragraph, list and table up to the next label, in order', () => {
    const { first, model } = read(
      '**Approfondimenti**\n\nUno.\n\n- due\n\n| A | B |\n| - | - |\n| 3 | 4 |\n\nCinque.\n\n**Dove:** L3.\n\nSei.',
    );
    expect(first.fields.map((f) => [f.label, f.blocks.map((b) => b.kind)])).toEqual([
      ['Approfondimenti', ['paragraph', 'list', 'table', 'paragraph']],
      ['Dove', ['paragraph']],
    ]);
    expect(first.fields[1]!.text).toBe('L3.');
    expect(first.tables).toEqual([]);
    expect(unplaced(model)).toEqual([]);
  });

  it('runs on after a callout and an image between its blocks', () => {
    const { first, model } = read(
      '**Approfondimenti**\n\nUno.\n\n> [!riquadro|laterale] Obiettivi\n> Due.\n\nTre.\n\n![Brusa](asset:brusa)\n\nQuattro.',
    );
    expect(first.fields[0]!.blocks.map((b) => b.text)).toEqual(['Uno.', 'Tre.', 'Quattro.']);
    expect(first.boxes.map((b) => b.kind)).toEqual(['callout']);
    expect(first.images.map((i) => i.assetId)).toEqual(['brusa']);
    expect(unplaced(model)).toEqual([]);
  });

  it('is kept for a label the template does not know', () => {
    const { first } = read('**Indizi sonori**\n\n- un colpo');
    expect(first.fields.map((f) => [f.label, f.known, f.blocks.length])).toEqual([['Indizi sonori', false, 1]]);
  });

  it('holds a smaller heading and code too: nothing is lost', () => {
    const { first, model } = read('**Approfondimenti**\n\n#### Prima\n\n```\ncodice\n```');
    expect(first.fields[0]!.blocks.map((b) => b.kind)).toEqual(['heading', 'code']);
    expect(unplaced(model)).toEqual([]);
  });

  it('reads a column mark off the label', () => {
    const { first } = read('**Approfondimenti** {laterale}\n\nUno.');
    expect(first.fields[0]).toMatchObject({ label: 'Approfondimenti', form: 'block', text: '', mark: { column: 'side' } });
    expect(first.fields[0]!.blocks).toHaveLength(1);
  });
});

describe('content the template does not place in a challenge', () => {
  it('is a paragraph, a list or a table before the first field, with the challenge’s id', () => {
    const { model, problems } = read('Testo.\n\n- voce\n\n| A |\n| - |\n| 1 |\n\n**Dove:** L3.');
    expect(unplaced(model)).toEqual(['Testo.', '- voce', '| A |\n| - |\n| 1 |']);
    const found = problems.filter((p) => p.code === 'content.unplaced');
    expect(found.map((p) => p.sceneId)).toEqual(['S1', 'S1', 'S1']);
    expect(found[0]!.message).toBe('Content in challenge S1 that the template does not place: "Testo.".');
  });

  it('is no callout and no image', () => {
    const { model } = read('> [!leggi]\n> Buio.\n\n![Brusa](asset:brusa)\n\n**Dove:** L3.');
    expect(unplaced(model)).toEqual([]);
  });
});

describe('a challenge', () => {
  it('without an id is kept, with a warning', () => {
    const { model, problems } = parseOpen('## Sfide\n\n### Ettore Brusa\n\n**Dove:** L3.\n');
    expect(model.challenges.map((c) => [c.id, c.title])).toEqual([[null, 'Ettore Brusa']]);
    expect(problems.filter((p) => p.code.endsWith('.id.missing'))).toMatchObject([
      {
        code: 'challenge.id.missing',
        severity: 'warning',
        message: 'Challenge heading "Ettore Brusa" has no id: expected "### S1. Name".',
      },
    ]);
  });

  it('takes no scene’s id', () => {
    expect(parseOpen('## Sfide\n\n### L1. Ettore Brusa\n').model.challenges[0]!.id).toBeNull();
  });

  it('has no clues and no reactions table', () => {
    const { first, model } = read('**Cosa si può scoprire**\n\n- **I1.** Un graffio. (R1)\n\n| Se i PG… | Allora… |\n| - | - |\n| entrano | buio |');
    expect(model.clues).toEqual([]);
    expect(first.reactions).toBeNull();
    expect(first.fields[0]!.blocks.map((b) => b.kind)).toEqual(['list', 'table']);
  });

  it('keeps what stands before the first ### heading in its section', () => {
    const { model } = parseOpen('## Sfide\n\nIntro.\n\n### S1. Ettore Brusa\n');
    expect(model.sections[0]!.blocks.map((b) => b.text)).toEqual(['Intro.']);
  });
});

describe('a scene with a paragraph under a block label', () => {
  it('reports it as unplaced, as before', () => {
    for (const result of [
      parseOpen("## Luoghi\n\n### L1. La piazza\n\n**Chi c'è**\n\nRosa.\n"),
      parse("## Scene\n\n### S1. La piazza\n\n**Chi c'è**\n\nRosa.\n"),
    ]) {
      expect(result.problems.find((p) => p.code === 'content.unplaced')!.message).toMatch(/^Content in scene [LS]1 /);
    }
  });
});
