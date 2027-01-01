import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  defineTemplate,
  parseAdventure,
  templates,
  type AdventureTemplateInput,
  type Problem,
} from '../src/index.js';

const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const acquaSale = fixture('l-acqua-sale.md');
const traghetto = fixture('il-traghetto-delle-undici.md');

const { avventura, openWorldNte, avventuraNte } = templates;
const open = (text: string) => parseAdventure(text, { template: openWorldNte });
const scenes = (text: string) => parseAdventure(text, { template: avventuraNte });
const codes = (problems: Problem[], prefix = '') => problems.map((p) => p.code).filter((c) => c.startsWith(prefix));

// The document with its first `from` replaced.
function swap(text: string, from: string, to: string): string {
  expect(text.includes(from), `"${from}" is in the document`).toBe(true);
  return text.replace(from, to);
}

describe('the built-ins for Not the End', () => {
  it('are adventure templates of the system, with places or scenes beside the challenges', () => {
    expect(openWorldNte).toMatchObject({
      id: 'open-world-nte',
      version: 1,
      name: 'Open world Not the End',
      kind: 'adventure',
      system: 'Not the End',
      ids: { scene: 'L', challenge: 'S' },
      units: { scene: 'Luogo', challenge: 'Sfida' },
      references: { marker: '→ Sfide:' },
    });
    expect(avventuraNte).toMatchObject({
      id: 'avventura-nte',
      version: 1,
      name: 'Avventura Not the End',
      kind: 'adventure',
      system: 'Not the End',
      ids: { scene: 'S', challenge: 'SF' },
      units: { scene: 'Scena', challenge: 'Sfida' },
      references: { marker: '→ Sfide:' },
    });
    expect(avventuraNte.challengeFields).toEqual(openWorldNte.challengeFields);
  });

  it('have the sections of their shape, by role', () => {
    const roles = (t: typeof openWorldNte) => t.sections.map((s) => s.role ?? s.name);
    expect(roles(openWorldNte)).toEqual([
      "Voce d'apertura",
      "Dettagli dell'indagine",
      'Contesto',
      'npcs',
      'clock',
      'Rivelazioni e colpi di scena',
      'strongStart',
      'rules',
      'scenes',
      'challenges',
      'Come può finire',
      'Tratti, risorse e nomi suggeriti',
      'Storico e inventato',
      'sheets',
      'before',
      'appendix',
    ]);
    // «Avventura», with the challenges in the place of the clue table.
    expect(roles(avventuraNte)).toEqual(roles(avventura).map((role) => (role === 'clues' ? 'challenges' : role)));
  });

  it('ask for a read-aloud in the scenes and challenges of «Avventura Not the End» alone', () => {
    const min = (t: typeof openWorldNte) => t.callouts.map((c) => c.perPlace.min);
    expect(min(openWorldNte)).toEqual([0, 0, 0, 0]);
    expect(min(avventuraNte)).toEqual([1, 0, 0, 0]);
  });

  it.each([openWorldNte, avventuraNte])('validate again from their own body: $id', (template) => {
    expect(defineTemplate(JSON.parse(JSON.stringify(template)) as AdventureTemplateInput)).toEqual(template);
  });

  it('leave «Avventura» as it was', () => {
    expect(avventura.tables.reactions.requirement).toBe('required');
    expect(avventura).not.toHaveProperty('challengeFields');
  });
});

describe('«L\'acqua sale» on «Open world Not the End»', () => {
  const { model, problems } = open(acquaSale);

  it('has its places, its challenges and its references', () => {
    expect(model.scenes.map((s) => s.id)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5']);
    expect(model.challenges.map((c) => c.id)).toEqual(['S1', 'S2', 'S3']);
    const references = [...model.scenes, ...model.challenges].flatMap((s) => s.references.map((r) => [s.id, r.challenges]));
    expect(references).toEqual([['L1', ['S3']], ['L3', ['S1']], ['L5', ['S2']]]);
    expect(model.sections.every((s) => s.known)).toBe(true);
  });

  it('has no problem at all', () => {
    expect(problems).toEqual([]);
  });

  it('runs no check for a role the template lacks', () => {
    // An empty document: only the sections the template asks for are missing.
    const empty = open("---\ntitolo: P\n---\n\n## Voce d'apertura\n\nUna voce.\n").problems;
    expect(new Set(codes(empty))).toEqual(new Set(['section.missing']));
    expect(empty.map((p) => p.message.match(/"(.*?)"/)?.[1])).toEqual(
      openWorldNte.sections.filter((s) => s.requirement !== 'optional').map((s) => s.name),
    );
    // A short opening and a long preamble are both fine.
    const text = swap(acquaSale, '### La diga\n', `### La diga\n\n${'Una riga che si allunga. '.repeat(200)}\n`);
    expect(open(text).problems).toEqual([]);
  });

  it('takes a discovery without an id, and no clue that names a revelation', () => {
    const at = '- Nessun biglietto per Milano è stato venduto da lunedì.';
    expect(open(swap(acquaSale, at, `${at}\n- Una ricevuta strappata, sotto il bancone.`)).problems).toEqual([]);
    const { problems } = open(swap(acquaSale, at, '- **I1.** Nessun biglietto per Milano è stato venduto. (R1)'));
    expect(problems).toMatchObject([{ code: 'clue.revelation.missing', severity: 'error', sceneId: 'L1' }]);
  });
});

describe('the challenge prefix SF beside the scene prefix S', () => {
  const { model, problems } = scenes(traghetto);

  it('reads the sample with no problem', () => {
    expect(problems).toEqual([]);
  });

  it('tells a challenge from a scene by its heading', () => {
    expect(model.scenes.map((s) => [s.id, s.title])).toEqual([['S1', 'Il pontile'], ['S2', 'In mezzo al fiume']]);
    expect(model.challenges.map((c) => [c.id, c.title])).toEqual([['SF1', 'Amalia Galvani'], ['SF2', 'Il cavo che cede']]);
  });

  it('resolves one reference and a list', () => {
    const references = model.scenes.flatMap((s) => s.references.map((r) => [s.id, r.target, r.challenges]));
    expect(references).toEqual([
      ['S1', 'SF1', ['SF1']],
      ['S1', 'SF1', ['SF1']],
      ['S2', 'SF1, SF2', ['SF1', 'SF2']],
    ]);
    const wrong = scenes(swap(traghetto, '→ Sfide: SF1, SF2', '→ Sfide: S1')).problems;
    expect(codes(wrong)).toEqual(['ref.unresolved']);
  });

  it('gives each row of the appendix to its own unit', () => {
    expect(model.appendix.map((r) => r.sceneId)).toEqual(['S1', 'S2', 'SF1', 'SF2']);
    const without = scenes(traghetto.replace(/### SF1\. Amalia Galvani\n\nvisual[^]*?(?=### SF2)/, '')).problems;
    expect(without.map((p) => [p.code, p.sceneId])).toEqual([['appendix.row.missing', 'SF1']]);
  });

  it('reads only scenes in «Dove»', () => {
    const named = scenes(swap(traghetto, '**Dove:** S2.', '**Dove:** S1, S9 e SF1.')).problems;
    expect(named.map((p) => [p.code, p.sceneId, /names (\w+)/.exec(p.message)?.[1]])).toEqual([['challenge.where.unknown', 'SF2', 'S9']]);
  });

  it('asks the scene map for the scenes alone', () => {
    expect(model.sceneMap.map((r) => r.sceneId)).toEqual(['S1', 'S2']);
    const unmapped = scenes(traghetto.replace(/\| S1 {2}\|.*\n/, '')).problems;
    expect(unmapped.map((p) => [p.code, p.sceneId])).toEqual([['map.scene.missing', 'S1']]);
  });
});

describe('a template without a clue table', () => {
  it('takes one clue for a revelation', () => {
    // R2 has I3 alone, written in S1.
    expect(codes(scenes(traghetto).problems, 'clue.')).toEqual([]);
  });

  it('reports a revelation with none', () => {
    const text = swap(swap(traghetto, 'lungo il fiume. (I3)', 'lungo il fiume.'), 'con undici croci. (R2)', 'con undici croci.');
    const problems = scenes(text).problems.filter((p) => p.code.startsWith('clue.'));
    expect(problems).toMatchObject([{ code: 'clue.revelation.count', severity: 'error' }]);
    expect(problems[0]!.message).toContain('R2');
  });

  it('does not know the section «Indizi»', () => {
    const table = '## Indizi\n\n| ID | Indizio | Rivelazione | Dove | ✓ |\n| --- | --- | --- | --- | --- |\n| I9 | Un guanto | R9 | S9 | |\n\n## PNG\n';
    const { model, problems } = scenes(swap(traghetto, '## PNG\n', table));
    expect(problems).toMatchObject([{ code: 'section.unknown', severity: 'warning' }]);
    expect(model.tracker).toEqual([]);
  });
});
