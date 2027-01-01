import { parseAdventure, type AdventureTemplate } from 'promptbook-format';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createEngine,
  defaultLayoutOptions,
  layoutChecks,
  toLayoutInput,
  type BuildResult,
  type Engine,
  type LayoutInput,
} from '../src/index.js';
import { acquaSale, nodeAssets, openWorld } from './helpers.js';

// One engine in this file: a second one keeps vitest from exiting.
let engine: Engine;
// The end-to-end tests' reader of a PDF's text, outside this package's project.
let pdfTexts: (pdf: Buffer) => string[];

interface Printed extends BuildResult {
  input: LayoutInput;
  // Each page's text.
  texts: string[];
  // The page each link inside the document goes to, by the page it is on.
  links: [number, number][];
}

async function print(text: string, template: AdventureTemplate = openWorld()): Promise<Printed> {
  const input = toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, { title: 'Prova' }, template);
  const built = await engine.build(input);
  expect(built.diagnostics).toEqual([]);
  const pdf = Buffer.from(await engine.pdf(input));
  const source = pdf.toString('latin1');
  // A link names the page it goes to («pag. 14»); a page lists its links.
  const objects = new Map([...source.matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm)].map((m) => [m[1]!, m[2]!]));
  const pages = [...objects.values()].filter((o) => /\/Type\s*\/Page\b/.test(o));
  const links = pages.flatMap((page, i) =>
    [...(/\/Annots\s*\[([^\]]*)\]/.exec(page)?.[1] ?? '').matchAll(/(\d+) 0 R/g)].flatMap(([, id]): [number, number][] => {
      const to = /\(pag\. (\d+)\)/.exec(objects.get(id!) ?? '');
      return to ? [[i + 1, Number(to[1])]] : [];
    }),
  );
  return { ...built, input, texts: pdfTexts(pdf), links };
}

const pageOfScene = (built: BuildResult, id: string) => built.positions.find((p) => p.kind === 'scene' && p.id === id)!.page;
const at = (built: BuildResult, from: number) => built.positions.find((p) => p.kind === 'block' && p.from === from)!;

const text = acquaSale();
let sample: Printed;

beforeAll(async () => {
  engine = await createEngine(await nodeAssets());
  ({ pdfTexts } = (await import(new URL('../../../e2e/pdf-text.ts', import.meta.url).href)) as { pdfTexts: typeof pdfTexts });
  sample = await print(text);
});

const page = (id: string) => sample.texts[pageOfScene(sample, id) - 1]!;

describe('the challenges of the sample, printed', () => {
  it('start a page each, after the places', () => {
    const scenes = sample.positions.filter((p) => p.kind === 'scene');
    expect(scenes.map((p) => p.label)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3']);
    for (const [i, scene] of scenes.entries()) if (i > 0) expect(scene.page, scene.label).toBeGreaterThan(scenes[i - 1]!.page);
    expect(sample.texts).toHaveLength(sample.pages.length);
  });

  it('name the challenge in the footer, and print each field under its label', () => {
    expect(page('S1')).toContain('S1. Ettore Brusa');
    expect(page('S1')).toContain('Approfondimenti');
    expect(page('S1')).toContain('Brusa non è un assassino');
    expect(page('S1')).toContain('POSSIBILI SVENTURE:');
    expect(page('S1')).toContain('OBIETTIVI');
  });

  it('print «Dove» with the place\'s title, or as written', () => {
    expect(page('S1')).toContain('DOVE');
    expect(page('S1')).toContain('L3. Il cantiere della diga');
    expect(page('S3')).toContain('L3, venerdì notte. Prima di allora, L1.');
  });

  it('print the unit word of each page', () => {
    expect(page('L3')).toContain('LUOGO');
    expect(page('L3')).not.toContain('SFIDA');
    expect(page('S1')).toContain('SFIDA');
    expect(page('S1')).not.toContain('LUOGO');
  });

  it('put «Dove» and the side boxes beside the fields, under the read-aloud', () => {
    const [s1] = sample.input.challenges;
    const readAloud = at(sample, s1!.readAlouds[0]!.from);
    const where = at(sample, s1!.where!.from);
    const box = at(sample, s1!.sideBoxes[0]!.from);
    const field = at(sample, s1!.fields[0]!.blocks[0]!.from);
    expect(where.x).toBeGreaterThan(field.x! + 200);
    expect(box.x).toBeGreaterThan(field.x! + 200);
    expect(where.y).toBeGreaterThan(readAloud.y);
    expect(box.y).toBeGreaterThan(where.y);
    expect(field.y).toBeLessThan(box.y);
    // The fields print in the order written.
    const ys = s1!.fields.map((f) => at(sample, f.blocks[0]!.from).y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });

  it('are linked from the places, without a page number', () => {
    const [l1, l3, l5, s1, s2, s3] = ['L1', 'L3', 'L5', 'S1', 'S2', 'S3'].map((id) => pageOfScene(sample, id)) as [
      number, number, number, number, number, number,
    ];
    expect(sample.links).toEqual([[l1, s3], [l3, s1], [l5, s2]]);
    expect(page('L3')).not.toContain('Sfide:');
    expect(page('L3')).not.toMatch(/p\. \d/);
  });

  it('give the same bytes on two builds', async () => {
    const [a, b] = [await engine.pdf(sample.input), await engine.pdf(sample.input)];
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});

describe('the links to challenges', () => {
  it('go to each challenge of a list', async () => {
    const built = await print(text.replace('- Ettore Brusa. → Sfide: S1', '- Ettore Brusa. → Sfide: S1, S3'));
    const from = pageOfScene(built, 'L3');
    expect(built.links.filter(([on]) => on === from)).toEqual([[from, pageOfScene(built, 'S1')], [from, pageOfScene(built, 'S3')]]);
  });

  it('are plain ids when the template leaves the challenges out', async () => {
    const built = await print(
      text,
      openWorld((t) => {
        t.sections.find((s) => s.role === 'challenges')!.pdf = { print: false };
      }),
    );
    expect(built.links).toEqual([]);
    expect(built.positions.some((p) => p.id === 'S1')).toBe(false);
    expect(built.texts[pageOfScene(built, 'L3') - 1]).not.toContain('Sfide:');
  });

  it('go to the first of two challenges with the same id', async () => {
    const built = await print(text.replace('### S3. Berto', '### S1. Berto'));
    const pages = built.positions.filter((p) => p.kind === 'scene' && p.id === 'S1').map((p) => p.page);
    expect(pages).toHaveLength(2);
    expect(built.links).toContainEqual([pageOfScene(built, 'L3'), pages[0]]);
    expect(built.links.some(([, to]) => to === pages[1])).toBe(false);
  });
});

describe('a challenge', () => {
  const one = (body: string) => `---\ntitolo: Prova\n---\n\n## Sfide\n\n### S1. Uno\n\n${body}\n`;
  const long = 'Una riga di testo che riempie la colonna. '.repeat(12);

  it('prints full width without «Dove» and side boxes', async () => {
    const body = `**Approfondimenti**\n\n${long}\n\nFine del testo.`;
    const end = (built: BuildResult, source: string) => at(built, source.indexOf('Fine del testo.')).y;
    const [wide, narrow] = [one(body), one(`${body}\n\n**Dove:** un molo.`)];
    expect(end(await print(wide), wide)).toBeLessThan(end(await print(narrow), narrow));
  });

  it('prints what follows an inline field, and fields the template does not know', async () => {
    const built = await print(one('**Umore:** teso.\n\nE poi calmo.\n\n**Possibili sventure:**\n\n- Ferito\n\n| A | B |\n| - | - |\n| uno | due |'));
    const printed = built.texts[pageOfScene(built, 'S1') - 1]!;
    for (const part of ['UMORE:', 'teso.', 'E poi calmo.', 'POSSIBILI SVENTURE:', 'Ferito', 'due']) expect(printed).toContain(part);
  });

  it('prints without an id, with its title only', async () => {
    const built = await print(one('**Dove:** qui.').replace('S1. Uno', 'Senza numero'));
    expect(built.positions.find((p) => p.kind === 'scene')!.label).toBe('Senza numero');
  });
});

describe('the review of the challenges', () => {
  const checks = (built: BuildResult) => layoutChecks(built.positions, built.pages);

  it('finds a challenge that leaves half of its page empty', async () => {
    const short = text.replace(/(### S2\. La galleria\n)[\s\S]*?(?=### S3\.)/, '$1\n**Dove:** L5.\n\n');
    const built = await print(short);
    const on = pageOfScene(built, 'S2');
    expect(pageOfScene(built, 'S3')).toBe(on + 1);
    expect(checks(built)).toContainEqual({
      message: `Half of page ${on} is empty: S2 ends early`,
      where: `S2 · page ${on}`,
      page: on,
      sceneId: 'S2',
    });
  });

  it('finds a challenge of three pages', async () => {
    const paragraph = `${'Una riga di testo che riempie la colonna. '.repeat(12)}\n\n`;
    const built = await print(text.replace('Calvi è lucido', `${paragraph.repeat(14)}Calvi è lucido`));
    const on = pageOfScene(built, 'S2');
    expect(pageOfScene(built, 'S3')).toBe(on + 3);
    expect(checks(built)).toContainEqual({
      message: 'S2 runs to 3 pages (the others take 1)',
      where: `S2 · pages ${on}–${on + 2}`,
      page: on,
      sceneId: 'S2',
    });
  });
});
