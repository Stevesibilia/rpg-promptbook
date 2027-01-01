import { parseAdventure, templates, type AdventureTemplate } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { challengeLabel, defaultLayoutOptions, toLayoutInput, type LayoutBlock } from '../src/index.js';
import { acquaSale, openWorld, sabaoth } from './helpers.js';

// What the input writes where the template draws a token.
const TOKEN = '\u{E000}';

const inputOf = (text: string, template: AdventureTemplate = openWorld()) =>
  toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, { title: 'Prova' }, template);
const markdown = (blocks: LayoutBlock[] | undefined) => (blocks ?? []).map((b) => b.markdown).join('\n\n');

const PLACES = '## Luoghi\n\n### L1. Il porto\n\n**Che posto è:** il molo. → Sfide: S1\n\n### L2. Il *faro*\n\n**Che posto è:** la torre.\n\n';
const small = (challenges: string, places = PLACES) => `---\ntitolo: Prova\n---\n\n${places}## Sfide\n\n${challenges}\n`;

describe('the challenges of the sample', () => {
  const text = acquaSale();
  const input = inputOf(text);
  const [s1, s2, s3] = input.challenges;

  it('are a piece after the places, each with its tab', () => {
    const kinds = input.pieces.map((p) => p.kind);
    expect(kinds.slice(kinds.indexOf('scenes'), kinds.indexOf('scenes') + 2)).toEqual(['scenes', 'challenges']);
    expect(input.tabs).toEqual(['Acqua', 'L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3']);
    expect(input.scenes.map((s) => s.tab)).toEqual([1, 2, 3, 4, 5]);
    expect(input.challenges.map((c) => [c.id, c.title, c.tab, c.label])).toEqual([
      ['S1', 'Ettore Brusa', 6, 'challenge-S1'],
      ['S2', 'La galleria', 7, 'challenge-S2'],
      ['S3', 'Berto e la dinamite', 8, 'challenge-S3'],
    ]);
    // The sections of the author's own after them print with the piece.
    expect(input.pieces.find((p) => p.kind === 'challenges')!.own.map((s) => s.title)).toEqual([
      'Come può finire',
      'Tratti, risorse e nomi suggeriti',
      'Storico e inventato',
    ]);
  });

  it('leave the NPCs before the places under the tab before them, with no sheets to mark', () => {
    expect(input.pieces.find((p) => p.kind === 'npcs')).toMatchObject({
      part: { id: 'npcs', label: 'PNG: moventi e scopi', newPage: true },
      mark: { tab: 0, section: 'PNG: moventi e scopi' },
    });
    // With a sheet after the challenges, the sheets have their tab.
    const sheets = inputOf(`${text}\n## Schede\n\n### Il mulo\n\n- **Note:** testardo.\n`);
    expect(sheets.tabs.at(-1)).toBe('Schede');
    expect(sheets.pieces.find((p) => p.kind === 'npcs')!.mark!.tab).toBe(0);
  });

  it('hold every field but «Dove», in the order written, with what follows it', () => {
    expect(s1!.fields.map((f) => [f.label, f.form, f.blocks.map((b) => b.kind)])).toEqual([
      ['Difficoltà e pericolo delle prove', 'block', ['list']],
      ['Possibili sventure', 'inline', ['paragraph']],
      ['Possibili complicazioni', 'block', ['list']],
      ['Approfondimenti', 'block', ['paragraph']],
    ]);
    expect(markdown(s1!.fields[1]!.blocks)).toBe('Diffidato, Licenziato, Sorvegliato.');
    expect(markdown(s1!.fields[3]!.blocks)).toMatch(/^Brusa non è un assassino/);
    expect(s1!.readAlouds).toHaveLength(1);
    expect(s1!.sideBoxes.map((b) => b.box!.title)).toEqual(['Obiettivi']);
    expect([s1!.handouts, s1!.boxes]).toEqual([[], []]);
  });

  it('keep their offsets in the source', () => {
    expect(text.slice(s1!.from)).toMatch(/^### S1\. Ettore Brusa/);
    expect(text.slice(s1!.to).trimStart()).toMatch(/^### S2\./);
    expect(text.slice(s1!.where!.from)).toMatch(/^\*\*Dove:\*\* L3/);
    expect(text.slice(s1!.fields[3]!.blocks[0]!.from)).toMatch(/^Brusa non è/);
  });

  it('name the place of a «Dove» that is only an id, and keep any other as written', () => {
    expect(markdown(s1!.where!.blocks)).toBe('L3. Il cantiere della diga');
    expect(markdown(s2!.where!.blocks)).toBe('L5. La cava vecchia');
    expect(markdown(s3!.where!.blocks)).toBe('L3, venerdì notte. Prima di allora, L1.');
  });

  it('carry the unit words, and the tokens of the system', () => {
    expect(input.scenes.map((s) => s.unit)).toEqual(Array(5).fill('Luogo'));
    expect(input.challenges.map((c) => c.unit)).toEqual(Array(3).fill('Sfida'));
    expect(markdown(s1!.fields[0]!.blocks)).toContain(`è difficile (4${TOKEN})`);
    expect(JSON.stringify(input.challenges)).not.toMatch(/\d b\b/);
  });

  it('are linked from the places', () => {
    expect(markdown(input.scenes[2]!.cast!.blocks)).toContain('- Ettore Brusa. → [S1](#challenge-S1)');
    expect(markdown(input.scenes[4]!.clues!.blocks)).toContain('→ [S2](#challenge-S2)');
  });
});

describe('the references to challenges', () => {
  const three = '### S1. Uno\n\n**Dove:** L1.\n\n### S2. Due\n\n**Dove:** L1.\n\n### S10. Dieci\n\n**Dove:** L1.';
  const place = (text: string) =>
    inputOf(small(three, `## Luoghi\n\n### L1. Il porto\n\n**Chi c'è**\n\n- Ada. ${text}\n\n> [!riquadro] Nota\n> ${text}\n`)).scenes[0]!;
  const both = (text: string) => {
    const scene = place(text);
    expect(markdown(scene.boxes)).toBe(markdown(scene.cast!.blocks).replace('- Ada. ', ''));
    return markdown(scene.boxes);
  };

  it('link each id of a list, in a field and in a box alike', () => {
    expect(both('→ Sfide: S1')).toBe('→ [S1](#challenge-S1)');
    expect(both('→ Sfide: S1, S10')).toBe('→ [S1](#challenge-S1), [S10](#challenge-S10)');
    expect(both('(→ Sfide: S10; → Sfide: S1).')).toBe('(→ [S10](#challenge-S10); → [S1](#challenge-S1)).');
  });

  it('stay as written when an id is unknown, next to one that is not', () => {
    expect(both('→ Sfide: S1, S9; → Sfide: S1')).toBe('→ Sfide: S1, S9; → [S1](#challenge-S1)');
    expect(both('→ Sfide: S11; → Sfide: S1')).toBe('→ Sfide: S11; → [S1](#challenge-S1)');
  });

  it('are found in the text of a challenge\'s inline field, with blocks after it', () => {
    const input = inputOf(
      small('### S1. Uno\n\n**Possibili sventure:** Ferito. → Sfide: S2\n\nAncora. → Sfide: S1\n\n- voce → Sfide: S2\n\n### S2. Due\n\n**Dove:** L1.'),
    );
    expect(input.challenges[0]!.fields[0]!.blocks.map((b) => b.markdown)).toEqual([
      'Ferito. → [S2](#challenge-S2)',
      'Ancora. → [S1](#challenge-S1)',
      '- voce → [S2](#challenge-S2)',
    ]);
  });

  it('make a label a Markdown link can hold from any prefix', () => {
    expect(challengeLabel('S1')).toBe('challenge-S1');
    expect(challengeLabel('Sfida (a) 2')).toBe('challenge-Sfida-a-2');
  });
});

describe('a challenge', () => {
  it('keeps unknown fields where they are written, and a label with no text', () => {
    const [s1] = inputOf(small('### S1. Uno\n\n**Umore:** teso.\n\n**Possibili sventure:**\n\n- Ferito\n\n**Dove:** L1.')).challenges;
    expect(s1!.fields.map((f) => [f.label, f.form, markdown(f.blocks)])).toEqual([
      ['Umore', 'inline', 'teso.'],
      ['Possibili sventure', 'inline', '- Ferito'],
    ]);
  });

  it('names a place only for the id of one, its title as plain text', () => {
    const where = (value: string) =>
      markdown(inputOf(small(`### S1. Uno\n\n**Dove:** ${value}`)).challenges[0]!.where!.blocks);
    expect(where('L1')).toBe('L1. Il porto');
    expect(where('L9.')).toBe('L9.');
    expect(where('S1.')).toBe('S1.');
    expect(where('L1.\n\nSolo di notte.')).toBe('L1.\n\nSolo di notte.');
    const starred = PLACES.replace('Il *faro*', 'Il \\*faro\\*');
    expect(markdown(inputOf(small('### S1. Uno\n\n**Dove:** L2.', starred)).challenges[0]!.where!.blocks)).toBe('L2. Il \\*faro\\*');
  });

  it('puts each box in one place, whatever its role and column', () => {
    const template = openWorld((t) => {
      for (const c of t.callouts) if (c.role === 'readAloud' || c.role === 'handout') c.column = 'side';
    });
    const [s1] = inputOf(
      small('### S1. Uno\n\n> [!leggi]\n> Voce.\n\n> [!documento] Lettera\n> Testo.\n\n> [!riquadro] Nota\n> Testo.\n\n> Citazione.'),
      template,
    ).challenges;
    expect([s1!.readAlouds, s1!.sideBoxes, s1!.handouts, s1!.boxes].map((b) => b.length)).toEqual([1, 1, 0, 2]);
    expect(s1!.where).toBeNull();
  });

  it('has no tab and no label without an id, and no second label for a repeated one', () => {
    const input = inputOf(small('### Senza numero\n\n**Dove:** L1.\n\n### S1. Uno\n\nTesto.\n\n### S1. Ancora\n\nTesto.'));
    expect(input.challenges.map((c) => [c.id, c.label, c.tab])).toEqual([
      ['', null, null],
      ['S1', 'challenge-S1', 3],
      ['S1', null, 4],
    ]);
    expect(input.tabs).toEqual(['Apertura', 'L1', 'L2', 'S1', 'S1']);
  });
});

describe('the place of the challenges', () => {
  it('is where their section stands, before the places too', () => {
    const text = `---\ntitolo: Prova\n---\n\n## Sfide\n\n### S1. Uno\n\n**Dove:** L1.\n\n${PLACES}`;
    const input = inputOf(text);
    expect(input.pieces.map((p) => p.kind)).toEqual(['opening', 'challenges', 'scenes']);
    expect(input.tabs).toEqual(['Apertura', 'S1', 'L1', 'L2']);
    expect([input.challenges[0]!.tab, ...input.scenes.map((s) => s.tab)]).toEqual([1, 2, 3]);
  });

  it('is nowhere when the template leaves them out, and their names print without a link', () => {
    const template = openWorld((t) => {
      t.sections.find((s) => s.role === 'challenges')!.pdf = { print: false };
    });
    const input = inputOf(acquaSale(), template);
    expect(input.challenges).toEqual([]);
    expect(input.pieces.map((p) => p.kind)).not.toContain('challenges');
    expect(input.tabs).toEqual(['Acqua', 'L1', 'L2', 'L3', 'L4', 'L5']);
    expect(markdown(input.scenes[2]!.cast!.blocks)).toContain('- Ettore Brusa. → S1\n');
    // The author's own sections after them still print.
    expect(input.pieces.at(-1)).toMatchObject({ kind: 'page', own: [{ title: 'Come può finire' }, {}, {}] });
  });

  it('does not exist for a template without the role', () => {
    const input = inputOf(sabaoth(), templates.avventura);
    expect(input.challenges).toEqual([]);
    expect(input.pieces.map((p) => p.kind)).not.toContain('challenges');
    expect(input.scenes.every((s) => s.unit === null)).toBe(true);
  });
});
