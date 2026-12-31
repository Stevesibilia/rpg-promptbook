import { inflateSync } from 'node:zlib';
import { defineTemplate, parseAdventure, parseCampaign, templates, type AdventureTemplateInput } from 'promptbook-format';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine, defaultLayoutOptions, toCampaignLayoutInput, toLayoutInput, type Engine } from '../src/index.js';
import { nodeAssets } from './helpers.js';

// One engine in this file: a second one keeps vitest from exiting.
let engine: Engine;

beforeAll(async () => {
  engine = await createEngine(await nodeAssets());
});

interface DrawnTab {
  // Filled with the accent: the page's own tab.
  on: boolean;
  height: number;
  // Each printed line: its type size and its baseline, from the tab's top.
  lines: { size: number; y: number }[];
}

// The edge tabs as each page of the PDF draws them, in points: the boxes that
// start 10mm from the right edge of an A4 page, each followed by its text.
function drawnTabs(pdf: Uint8Array): DrawnTab[][] {
  const bytes = Buffer.from(pdf);
  const pages: DrawnTab[][] = [];
  for (let at = bytes.indexOf('\nstream\n'); at >= 0; at = bytes.indexOf('\nstream\n', at + 1)) {
    let content: string;
    try {
      content = inflateSync(bytes.subarray(at + 8, bytes.indexOf('endstream', at))).toString('latin1');
    } catch {
      continue;
    }
    if (!content.includes(' Tf ')) continue;
    const tabs: (DrawnTab & { top: number })[] = [];
    for (const [group] of content.matchAll(/^q 1 0 0 -1 [\s\S]*?^Q$/gm)) {
      const [x, y] = group.split(' ').slice(5, 7).map(parseFloat) as [number, number];
      const size = / ([\d.]+) Tf /.exec(group);
      const box = / scn 0 0 m ([\d.]+) 0 l \1 ([\d.]+) l/.exec(group);
      if (Math.abs(x - 566.93) < 0.01 && box) {
        tabs.push({ on: group.includes('0.48235294 0.1764706 0.14901961 scn'), height: Number(box[2]), lines: [], top: y });
      } else if (x > 566.93 && size && tabs.length > 0) {
        const tab = tabs.at(-1)!;
        tab.lines.push({ size: Number(size[1]), y: tab.top - y });
      }
    }
    if (tabs.length > 0) pages.push(tabs.map(({ on, height, lines }) => ({ on, height, lines })));
  }
  return pages;
}

const scene = (id: string, title: string) => `### ${id}. ${title}\n\n**In gioco:** si gioca.`;

async function tabsOf(options: { linguetta?: string; scenes?: string[] }) {
  const text = [
    `---\ntitolo: Prova\n${options.linguetta === undefined ? '' : `linguetta: ${options.linguetta}\n`}---`,
    ...(options.scenes ? ['## Scene', ...options.scenes] : []),
    '## Schede\n\n### Il bruto\n\n- **Note:** grosso.',
  ].join('\n\n');
  const { model } = parseAdventure(text, { template: templates.avventura });
  const input = toLayoutInput(model, defaultLayoutOptions, { title: 'Prova' }, templates.avventura);
  return { names: input.tabs, pages: drawnTabs(await engine.pdf(input)) };
}

describe('the edge tabs in the PDF', () => {
  it.each([
    ['Dal 24 giugno', 2],
    ['Il primo giorno di viaggio', 5],
  ])('wraps «%s» at a readable size', async (linguetta, lines) => {
    const { names, pages } = await tabsOf({ linguetta });
    expect(names[0]).toBe(linguetta);
    const tab = pages[0]![0]!;
    expect(tab.lines).toHaveLength(lines);
    for (const line of tab.lines) {
      expect(line.size).toBeGreaterThan(7);
      expect(line.y).toBeGreaterThan(line.size * 0.7);
      expect(line.y).toBeLessThan(tab.height);
    }
  });

  it('shrinks a name whose lines are taller than its tab, and keeps all of it inside', async () => {
    const { pages } = await tabsOf({ linguetta: 'La lunga notte in cui il mare si ritira e le campane suonano da sole' });
    const tab = pages[0]![0]!;
    expect(tab.lines.length).toBeGreaterThan(4);
    expect(tab.lines[0]!.size).toBeLessThan(8.5);
    expect(tab.lines[0]!.y).toBeGreaterThan(tab.lines[0]!.size * 0.7);
    expect(tab.lines.at(-1)!.y).toBeLessThan(tab.height);
  });

  it('lights each scene its own tab when two have the same id', async () => {
    const { names, pages } = await tabsOf({ scenes: [scene('S1', 'Uno'), scene('S2', 'Due'), scene('S2', 'Tre')] });
    expect(names).toEqual(['Apertura', 'S1', 'S2', 'S2', 'Schede']);
    expect(pages.map((tabs) => tabs.flatMap((t, i) => (t.on ? [i] : [])))).toEqual([[0], [1], [2], [3], [4]]);
  });

  it('lights the tab of the part before the NPCs when they stand before the scenes', async () => {
    const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
    const at = (role: string) => definition.sections.findIndex((s) => s.role === role);
    const [npcs] = definition.sections.splice(at('npcs'), 1);
    definition.sections.splice(at('scenes'), 0, npcs!);
    const template = defineTemplate(definition);
    const text = [
      '---\ntitolo: Prova\n---',
      '## La vicenda in breve\n\nTesto.',
      '## PNG\n\nTesto.',
      '## Scene',
      scene('S1', 'Uno'),
      scene('S2', 'Due'),
      '## Schede\n\n### Il bruto\n\n- **Note:** grosso.',
    ].join('\n\n');
    const input = toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, { title: 'Prova' }, template);
    expect(input.tabs).toEqual(['Apertura', 'S1', 'S2', 'Schede']);
    // The cover, the NPCs, the two scenes, the sheets.
    const pages = drawnTabs(await engine.pdf(input));
    expect(pages.map((tabs) => tabs.flatMap((t, i) => (t.on ? [i] : [])))).toEqual([[0], [0], [1], [2], [3]]);
  });
});

describe("the edge tabs in a campaign's PDF", () => {
  it('shrinks a long first word to fit its tab, and leaves a short one alone', async () => {
    const template = templates.campagnaV2;
    const doc = '---\ntitolo: Prova\n---\n\n## Fronti\n\nTesto.\n';
    const input = toCampaignLayoutInput(parseCampaign(doc, { template }), defaultLayoutOptions, { title: 'Prova' }, template);
    // The template's own sections have short names: the long one goes in here.
    const tabs = ['Controrivoluzionari', ...input.tabs];
    const [long, short] = drawnTabs(await engine.pdf({ ...input, tabs }))[0]!;
    expect(long!.lines).toHaveLength(1);
    expect(long!.lines[0]!.size).toBeLessThan(6);
    expect(short!.lines).toEqual([expect.objectContaining({ size: 8.5 })]);
  });
});
