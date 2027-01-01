import { readFileSync } from 'node:fs';
import { defineTemplate, parseAdventure, templates, type AdventureTemplate, type AdventureTemplateInput } from 'promptbook-format';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine, defaultLayoutOptions, toLayoutInput, type BuildResult, type Engine, type LayoutInput } from '../src/index.js';
import { acquaSale, nodeAssets } from './helpers.js';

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

const inputOf = (text: string, template: AdventureTemplate) =>
  toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, { title: 'Prova' }, template);

async function print(text: string, template: AdventureTemplate): Promise<Printed> {
  const input = inputOf(text, template);
  const built = await engine.build(input);
  expect(built.diagnostics).toEqual([]);
  const pdf = Buffer.from(await engine.pdf(input));
  // A link names the page it goes to («pag. 14»); a page lists its links.
  const objects = new Map([...pdf.toString('latin1').matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj/gm)].map((m) => [m[1]!, m[2]!]));
  const pages = [...objects.values()].filter((o) => /\/Type\s*\/Page\b/.test(o));
  const links = pages.flatMap((page, i) =>
    [...(/\/Annots\s*\[([^\]]*)\]/.exec(page)?.[1] ?? '').matchAll(/(\d+) 0 R/g)].flatMap(([, id]): [number, number][] => {
      const to = /\(pag\. (\d+)\)/.exec(objects.get(id!) ?? '');
      return to ? [[i + 1, Number(to[1])]] : [];
    }),
  );
  return { ...built, input, texts: pdfTexts(pdf), links };
}

function change(template: AdventureTemplate, edit: (t: AdventureTemplateInput) => void): AdventureTemplate {
  const definition = JSON.parse(JSON.stringify(template)) as AdventureTemplateInput;
  edit(definition);
  return defineTemplate(definition);
}

const traghetto = readFileSync(new URL('../../format/fixtures/il-traghetto-delle-undici.md', import.meta.url), 'utf8');
const { openWorldNte, avventuraNte } = templates;
let open: Printed;
let scenes: Printed;

beforeAll(async () => {
  engine = await createEngine(await nodeAssets());
  ({ pdfTexts } = (await import(new URL('../../../e2e/pdf-text.ts', import.meta.url).href)) as { pdfTexts: typeof pdfTexts });
  open = await print(acquaSale(), openWorldNte);
  scenes = await print(traghetto, avventuraNte);
}, 30_000);

describe('«L\'acqua sale» on «Open world Not the End»', () => {
  const headingAt = (name: string) => {
    const from = acquaSale().indexOf(`## ${name}\n`);
    return open.positions.find((p) => p.kind === 'block' && p.from === from)!;
  };

  it('runs the three opening sections from the cover, in order', () => {
    const headings = ["Voce d'apertura", "Dettagli dell'indagine", 'Contesto'].map(headingAt);
    expect(headings.map((p) => p.page)).toEqual([1, 1, 1]);
    const ys = headings.map((p) => p.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });

  it('heads the night page and its footer with «Se nessuno interviene»', () => {
    const { night, pieces } = open.input;
    const from = acquaSale().indexOf('## Se nessuno interviene');
    expect(night).toMatchObject({ overviewTitle: null, overview: null, from, main: ['clock'], side: [] });
    const piece = pieces.find((p) => p.kind === 'night')!;
    expect(piece.part!.from).toBe(from);
    expect(piece.mark!.section).toBe('Se nessuno interviene');
    const page = open.texts[headingAt('Se nessuno interviene').page - 1]!;
    // The heading and the footer.
    expect(page.split('Se nessuno interviene')).toHaveLength(3);
  });

  it('prints «A colpo d\'occhio» nowhere', () => {
    expect(open.texts.join('\n')).not.toMatch(/colpo d.occhio/i);
  });

  it('prints every place, then every challenge, each on its page', () => {
    const units = open.positions.filter((p) => p.kind === 'scene');
    expect(units.map((p) => p.label)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3']);
    expect(new Set(units.map((p) => p.page)).size).toBe(8);
  });
});

describe('the night of a template without an overview', () => {
  // «Avventura Not the End» without its overview: the night has a side column.
  const bare = change(avventuraNte, (t) => {
    t.sections = t.sections.filter((s) => s.role !== 'overview');
  });

  it('starts at the first part of the main column', () => {
    const { night } = inputOf(traghetto, bare);
    expect(night).toMatchObject({ overviewTitle: null, main: ['clock'], side: ['reminders'] });
    expect(night.from).toBe(traghetto.indexOf('## Orologio'));
  });

  it('starts at the side column when the main one is empty', () => {
    const { night, pieces } = inputOf(traghetto.replace(/## Orologio[^]*?(?=## Inizio forte)/, ''), bare);
    expect(night).toMatchObject({ overviewTitle: null, main: [], side: ['reminders'] });
    expect(night.from).toBe(traghetto.indexOf('## Da non perdere stasera'));
    expect(pieces.find((p) => p.kind === 'night')!.part!.from).toBe(night.from);
  });

  it('prints nothing when it has no part', () => {
    const { night, pieces } = inputOf(acquaSale().replace(/## Se nessuno interviene[^]*?(?=## Rivelazioni)/, ''), openWorldNte);
    expect(night).toMatchObject({ overviewTitle: null, main: [], side: [] });
    expect(pieces.some((p) => p.kind === 'night')).toBe(false);
  });

  it('keeps the heading when the template has the section and leaves it out', () => {
    const left = change(avventuraNte, (t) => {
      t.sections.find((s) => s.role === 'overview')!.pdf = { print: false };
    });
    const { night } = inputOf(traghetto, left);
    expect(night).toMatchObject({ overview: null, overviewTitle: "A colpo d'occhio" });
    expect(night.from).toBe(traghetto.indexOf('## Da non perdere stasera'));
  });
});

describe('scenes and challenges on «Avventura Not the End»', () => {
  const pageOf = (id: string) => scenes.positions.find((p) => p.kind === 'scene' && p.id === id)!.page;
  const text = (id: string) => scenes.texts[pageOf(id) - 1]!;

  it('print S1 and SF1 on their own pages, with a tab each', () => {
    expect(scenes.input.tabs.slice(0, 5)).toEqual(['Traghetto', 'S1', 'S2', 'SF1', 'SF2']);
    expect(scenes.input.scenes.map((s) => s.tab)).toEqual([1, 2]);
    expect(scenes.input.challenges.map((c) => c.tab)).toEqual([3, 4]);
    expect(new Set(['S1', 'S2', 'SF1', 'SF2'].map(pageOf)).size).toBe(4);
    expect(text('S1')).toContain('S1. Il pontile');
    expect(text('S1')).toContain('SCENA');
    expect(text('SF1')).toContain('SF1. Amalia Galvani');
    expect(text('SF1')).toContain('SFIDA');
  });

  it('link S1 to SF1, and S2 to both challenges', () => {
    const from = (id: string) => scenes.links.filter(([on]) => on === pageOf(id)).map(([, to]) => to);
    expect(from('S1')).toEqual([pageOf('SF1'), pageOf('SF1')]);
    expect(from('S2')).toEqual([pageOf('SF1'), pageOf('SF2')]);
  });

  it('print the fields without a role too', () => {
    for (const label of ['OBIETTIVO', 'Sfide in scena', 'Complicazioni pronte']) expect(text('S1')).toContain(label);
  });
});
