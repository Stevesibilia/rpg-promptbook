import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { defineSystems, parseAdventure, templates } from 'promptbook-format';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine, defaultLayoutOptions, toLayoutInput, type Engine, type LayoutInput } from '../src/index.js';
import { nodeAssets, sabaoth } from './helpers.js';

// One engine in this file: a second one keeps vitest from exiting.
let engine: Engine;
// The end-to-end tests' reader of a PDF's text, outside this package's project.
let pdfTexts: (pdf: Buffer) => string[];

beforeAll(async () => {
  engine = await createEngine(await nodeAssets());
  ({ pdfTexts } = (await import(new URL('../../../e2e/pdf-text.ts', import.meta.url).href)) as { pdfTexts: typeof pdfTexts });
});

// What the input writes where the template draws a token.
const TOKEN = '\u{E000}';

const inputOf = (text: string) =>
  toLayoutInput(parseAdventure(text, { template: templates.avventura }).model, defaultLayoutOptions, { title: 'Prova' }, templates.avventura);
const front = (system: string) => `---\ntitolo: Prova\nsistema: ${system}\n---\n\n`;

// The texts and the circles of a PDF, in the order they are drawn: the left
// edge and the baseline of a text, the left edge and the bottom of a circle.
function drawn(pdf: Uint8Array): { kind: 'text' | 'circle'; x: number; y: number; size: number; fill: string }[] {
  const bytes = Buffer.from(pdf);
  const out: ReturnType<typeof drawn> = [];
  for (let at = bytes.indexOf('\nstream\n'); at >= 0; at = bytes.indexOf('\nstream\n', at + 1)) {
    let content: string;
    try {
      content = inflateSync(bytes.subarray(at + 8, bytes.indexOf('endstream', at))).toString('latin1');
    } catch {
      continue;
    }
    if (!content.includes(' Tf ')) continue;
    for (const [group] of content.matchAll(/^q 1 0 0 -1 [\s\S]*?^Q$/gm)) {
      const [x, y] = group.split(' ').slice(5, 7).map(parseFloat) as [number, number];
      const fill = /([\d. ]+) scn/.exec(group)?.[1] ?? '';
      const size = / ([\d.]+) Tf /.exec(group);
      const circle = / scn 0 [\d.]+ m .* ([\d.]+) [\d.]+ c /.exec(group);
      if (size) out.push({ kind: 'text', x, y, size: Number(size[1]), fill });
      else if (circle) {
        const height = Math.max(...[...group.matchAll(/([\d.]+) [\d.]+ c\s/g)].map((m) => Number(m[1])));
        out.push({ kind: 'circle', x, y: y - height, size: height, fill });
      }
    }
  }
  return out;
}

const everywhere = `${front('Not the End').replace('titolo: Prova', 'titolo: Prova (1 b)\ndurata: 2 b')}## Regole della notte

Una regola (1 b), \`codice (1 b)\`.

#### Titolo (1 b)

> [!riquadro|laterale] Nota (1 b)
> A lato (1 b).

## Scene

### S1. Il cancello (1 b)

**Luogo e momento:** Forzare la porta è difficile (4 b)

**Chi c'è**

- La guardia (2 b). → Schede: La guardia

> [!leggi]
> Da leggere (3 b).

| Se i PG… | Allora…   |
| -------- | --------- |
| entrano  | suona (2 b) |

**Se deragliano:** si torna a casa (5
b).

## Schede

### La guardia

- **Tipo:** Sfida
- **Prove:**
  - Superarla (6 b): difficile · poco pericoloso
- **Sventure:** Ferito (1 b) · Preso
- **Regole speciali:** È attenta (2 b).
`;

describe('the input of a system with a token mark', () => {
  const input = inputOf(everywhere);
  const scene = input.scenes[0]!;

  it('marks the numbers of tokens in every text, across a line too', () => {
    expect(input.tokens).toBe(true);
    expect(scene.place!.blocks[0]!.markdown).toBe(`Forzare la porta è difficile (4${TOKEN})`);
    expect(scene.cast!.blocks[0]!.markdown).toContain(`La guardia (2${TOKEN})`);
    expect(scene.readAlouds[0]!.markdown).toBe(`Da leggere (3${TOKEN}).`);
    expect(scene.reactions!.markdown).toContain(`suona (2${TOKEN})`);
    expect(scene.derail!.blocks[0]!.markdown).toBe(`si torna a casa (5${TOKEN}).`);
    expect(input.rules!.sideBoxes[0]!.markdown).toBe(`A lato (1${TOKEN}).`);
    expect(input.references.sheets[0]!.blocks[0]!.markdown).toContain(`Superarla (6${TOKEN})`);
    const rows = scene.threats[0]!.rows;
    expect(rows.find((r) => r.block === 'rows')).toMatchObject({
      rows: [[{ text: `Superarla (6${TOKEN})` }, { text: 'difficile', tokens: 4 }, { text: 'poco pericoloso', tokens: 4 }]],
    });
    expect(rows.find((r) => r.block === 'list')).toMatchObject({ items: [`Ferito (1${TOKEN})`, 'Preso'] });
    expect(rows.find((r) => r.block === 'text')).toMatchObject({ text: `È attenta (2${TOKEN}).` });
  });

  it('keeps code, headings, titles and the front matter as written', () => {
    const markdown = input.rules!.blocks.map((b) => b.markdown);
    expect(markdown).toEqual([`Una regola (1${TOKEN}), \`codice (1 b)\`.`, '#### Titolo (1 b)']);
    expect(input.rules!.sideBoxes[0]!.box!.title).toBe('Nota (1 b)');
    expect([input.title, scene.title]).toEqual(['Prova (1 b)', 'Il cancello (1 b)']);
    expect(input.cover.over.map((b) => b.markdown)).toContain('**Durata:** 2 b');
  });

  it('is what it was for a system without a mark, an unknown one or none', () => {
    for (const system of ['Kulthos', 'Altro', '']) {
      const other = inputOf(everywhere.replace('Not the End', system));
      expect('tokens' in other).toBe(false);
      expect(JSON.stringify(other)).not.toContain(TOKEN);
      expect(other.scenes[0]!.place!.blocks[0]!.markdown).toBe('Forzare la porta è difficile (4 b)');
    }
    expect('tokens' in inputOf(sabaoth())).toBe(false);
  });

  it('reads the mark from the systems it is given', () => {
    const systems = defineSystems([{ id: 'prova', name: 'Prova', tokenMark: 'g', kinds: [], tables: [] }]);
    const text = `${front('Prova')}## Scene\n\n### S1. Il cancello\n\n**In gioco:** 2 g e 2 b.`;
    const { model } = parseAdventure(text, { template: templates.avventura, systems });
    const own = toLayoutInput(model, defaultLayoutOptions, { title: 'Prova' }, templates.avventura, systems);
    expect(own.scenes[0]!.inPlay!.blocks[0]!.markdown).toBe(`2${TOKEN} e 2 b.`);
  });
});

describe('the printed tokens', () => {
  const print = async (input: LayoutInput) => {
    expect((await engine.build(input)).diagnostics).toEqual([]);
    return engine.pdf(input);
  };

  it('prints a dot of the text colour for the letter, in a place and in a challenge', async () => {
    const text = `${front('Not the End')}## Scene\n\n### S1. Il cancello\n\n**Luogo e momento:** Forzare la porta è difficile (4 b)\n\n> [!riquadro] Sfida\n> **Entrare:** è facile (2 b).\n>\n> Scritto \`come (9 b)\`.\n`;
    const pdf = await print(inputOf(text));
    const page = pdfTexts(Buffer.from(pdf)).join('\n');
    // The reader gives a lone «)» apart from the text before the token.
    expect(page).toMatch(/difficile \(4 /);
    expect(page).toMatch(/facile \(2 /);
    expect(page).not.toMatch(/[42] b/);
    // Code as written, and a bold run that opens a paragraph is still a label.
    expect(page).toContain('come (9 b)');
    expect(page).toContain('ENTRARE:');
    const items = drawn(pdf);
    const circles = items.filter((i) => i.kind === 'circle');
    expect(circles).toHaveLength(2);
    for (const circle of circles) {
      const before = items[items.indexOf(circle) - 1]!;
      expect(circle.fill).toBe(before.fill);
      expect(circle.y).toBeCloseTo(before.y, 1);
      // As tall as an x: 0.45 em in Spectral.
      expect(circle.size / before.size).toBeCloseTo(0.45, 2);
    }
    // The place is grey, the box is ink.
    expect(new Set(circles.map((c) => c.fill)).size).toBe(2);
  });

  it('keeps the number and its token on one line, wherever the line breaks', async () => {
    // Each paragraph a little longer than the one before, so the number comes
    // to every place around the end of the line.
    const count = 60;
    const paragraphs = Array.from({ length: count }, (_, i) => `${'parola '.repeat(13)}${'i'.repeat(i + 1)} 4 b fine`);
    const pdf = await print(inputOf(`${front('Not the End')}## Regole della notte\n\n${paragraphs.join('\n\n')}\n`));
    const items = drawn(pdf);
    const circles = items.filter((i) => i.kind === 'circle');
    expect(circles).toHaveLength(count);
    for (const circle of circles) expect(items[items.indexOf(circle) - 1]!.y).toBeCloseTo(circle.y, 1);
    // Some start a line with their number, some do not.
    const starts = circles.filter((c) => c.x < 60).length;
    expect(starts).toBeGreaterThan(0);
    expect(starts).toBeLessThan(count);
  });

  it('prints a whole adventure written so without the letter', async () => {
    const source = readFileSync(new URL('../../format/fixtures/l-acqua-sale.md', import.meta.url), 'utf8');
    // The built-in template prints only the scenes of it that it knows.
    const text = source.replace('## Luoghi', '## Scene').replace(/^### L(\d)/gm, '### S$1');
    const page = pdfTexts(Buffer.from(await print(inputOf(text)))).join('\n');
    expect(page).toMatch(/estraendo 2 /);
    expect(page).not.toMatch(/\d b\b/);
  });
});
