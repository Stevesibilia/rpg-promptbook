import { readFileSync } from 'node:fs';
import {
  defineTemplate,
  parseAdventure,
  templates,
  type AdventureTemplateInput,
  type SectionRole,
} from 'promptbook-format';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createEngine,
  defaultLayoutOptions,
  layoutChecks,
  pageOf,
  toLayoutInput,
  type BuildResult,
  type Engine,
  type LayoutInput,
} from '../src/index.js';
import { nodeAssets } from './helpers.js';

// One engine in this file: a second one keeps vitest from exiting.
let engine: Engine;

// An invented open-world adventure, on a template that lists its sections.
const sample = readFileSync(new URL('../../../docs/mockups/open-shapes-sample.md', import.meta.url), 'utf8');
const SECTIONS: [string, SectionRole?][] = [
  ["Voce d'apertura"],
  ["Dettagli dell'indagine", 'synopsis'],
  ['Contesto', 'backstory'],
  ['PNG: moventi e scopi', 'npcs'],
  ['Se nessuno interviene'],
  ['Rivelazioni e colpi di scena'],
  ['Punti di partenza', 'strongStart'],
  ['Luoghi', 'scenes'],
  ['Sfide', 'sheets'],
  ['Come può finire'],
  ['Tratti, risorse e nomi suggeriti'],
  ['Storico e inventato'],
];
const openWorld = (() => {
  const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
  definition.sections = SECTIONS.map(([name, role]) => ({ name, requirement: 'optional', ...(role ? { role } : {}) }));
  definition.ids.scene = 'L';
  definition.references.marker = '→ Sfide:';
  return defineTemplate(definition);
})();

let input: LayoutInput;
let built: BuildResult;
// The page each ## section's heading prints on, in the printed order.
let headings: [string, number][];

beforeAll(async () => {
  engine = await createEngine(await nodeAssets());
  input = toLayoutInput(parseAdventure(sample, { template: openWorld }).model, defaultLayoutOptions, { title: 'P' }, openWorld);
  built = await engine.build(input);
  const nameAt = (from: number) => /^## (.+)/.exec(sample.slice(from))?.[1];
  headings = built.positions.flatMap((p): [string, number][] => {
    const name = p.kind === 'block' ? nameAt(p.from) : undefined;
    return name ? [[name, p.page]] : [];
  });
});

describe('the PDF of a document in another order', () => {
  it('builds with no error', () => {
    expect(built.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('prints the opening first, then every part where it stands', () => {
    const parts = built.positions.filter((p) => p.kind === 'part' || p.kind === 'scene');
    expect(parts.map((p) => p.label)).toEqual([
      'Cover',
      "Voce d'apertura",
      'PNG: moventi e scopi',
      'Se nessuno interviene',
      'Rivelazioni e colpi di scena',
      'Inizio',
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
      'Sfide',
      'Come può finire',
      'Tratti, risorse e nomi suggeriti',
      'Storico e inventato',
    ]);
    // Each on a later page than the one before.
    for (const [i, part] of parts.entries()) if (i > 0) expect(part.page, part.label).toBeGreaterThan(parts[i - 1]!.page);
  });

  it('starts each section on the page the document order gives it', () => {
    expect(headings).toEqual([
      ["Dettagli dell'indagine", 1],
      ['Contesto', 1],
      ["Voce d'apertura", 2],
      ['PNG: moventi e scopi', 3],
      ['Se nessuno interviene', 4],
      ['Rivelazioni e colpi di scena', 5],
      ['Punti di partenza', 6],
      ['Come può finire', 15],
      ['Tratti, risorse e nomi suggeriti', 16],
      ['Storico e inventato', 17],
    ]);
    expect(built.pages).toHaveLength(17);
  });

  it('prints «Rivelazioni» after the NPCs and before the first place', () => {
    const page = (needle: string) => pageOf(built.positions, sample.indexOf(needle));
    expect(page('## Rivelazioni')).toBeGreaterThan(page('## PNG'));
    expect(page('## Rivelazioni')).toBeLessThan(page('### L1.'));
    expect(page('### S1.')).toBeGreaterThan(page('### L5.'));
  });

  it('orders the tabs as printed, and names the footer after the page', () => {
    expect(input.tabs).toEqual(['Acqua', 'L1', 'L2', 'L3', 'L4', 'L5', 'Sfide']);
    expect(input.pieces.flatMap((p) => (p.mark ? [[p.kind, p.mark.tab, p.mark.section]] : []))).toEqual([
      ['opening', 0, 'Acqua'],
      ['npcs', 0, 'PNG: moventi e scopi'],
      ['start', 0, 'Punti di partenza'],
      ['page', 6, 'Sfide e riferimenti'],
    ]);
    expect(input.scenes.map((s) => s.tab)).toEqual([1, 2, 3, 4, 5]);
  });

  it('checks the places only, and gives the same bytes on two builds', async () => {
    const checks = layoutChecks(built.positions, built.pages);
    for (const check of checks) expect(check.sceneId).toMatch(/^L\d$/);
    const [a, b] = [await engine.pdf(input), await engine.pdf(input)];
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});
