import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defineSystems, parseAdventure, templates, type Problem } from '../src/index.js';

const doc = (body: string, system = 'Not the End') => `---\ntitolo: Prova\nsistema: ${system}\n---\n\n${body}\n`;
const place = (text: string, system?: string) => doc(`## Scene\n\n### S1. Il cancello\n\n**In gioco:** ${text}`, system);
const tokens = (text: string): Problem[] =>
  parseAdventure(text, { template: templates.avventura }).problems.filter((p) => p.code === 'system.tokens');
// The text each warning sits on.
const at = (text: string) => tokens(text).map((p) => text.slice(p.range.start.offset, p.range.end.offset));

describe('system.tokens', () => {
  it('warns on the bracket, naming the word and both numbers', () => {
    const text = place('Forzare la porta è difficile (3 b)');
    const found = tokens(text);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      severity: 'warning',
      sceneId: 'S1',
      message: '"difficile" is written with 3 b, but the table "Difficoltà" gives it 4.',
    });
    expect(at(text)).toEqual(['(3 b)']);
  });

  it('accepts a danger and its exception', () => {
    const text =
      "Entrare è difficile (4 b) e abbastanza pericoloso (esci di scena estraendo 3 b). Diventa facile (2 b) se qualcuno apre dall'interno";
    expect(tokens(place(text))).toEqual([]);
  });

  it('reads the number inside a longer bracket', () => {
    expect(at(place('È molto pericoloso (esci di scena estraendo 3 b).'))).toEqual(['(esci di scena estraendo 3 b)']);
  });

  it('compares the longest word', () => {
    expect(tokens(place('è quasi impossibile (6 b), è difficilissimo (5 b), è moltissimo pericolosa (1 b)'))).toEqual([]);
    expect(tokens(place('è quasi impossibile (5 b)'))[0]!.message).toContain('"quasi impossibile"');
  });

  it.each([
    ['no bracket', 'è difficile capire che cosa vuole'],
    ['a bracket after other words', 'è difficile da forzare (3 b)'],
    ['a bracket after punctuation', 'è difficile. (3 b)'],
    ['no known word', 'le casse (3 b)'],
    ['a word inside a longer one', 'è indifficile (3 b)'],
    ['a word the table gives no number', 'è impossibile (3 b), è per niente pericoloso (3 b)'],
    ['two numbers of tokens', 'è difficile (3 b, poi 2 b)'],
    ['no number of tokens', 'è difficile (3 successi), è difficile (3 bianchi), è difficile (3b)'],
    ['a decimal number', 'è difficile (1,5 b)'],
    ['an open bracket', 'è difficile (3 b'],
    ['a code span', 'è difficile `(3 b)`, è difficile (`3 b`), `è difficile (3 b)`'],
  ])('leaves alone %s', (_, text) => {
    expect(tokens(place(text))).toEqual([]);
  });

  it('ignores case and markup around the word', () => {
    expect(at(place('Facile (3 b), **difficile** (3 b), è _molto  pericoloso_ (**3 b**)'))).toEqual(['(3 b)', '(3 b)', '(**3 b**)']);
  });

  it('reads a callout, across its lines', () => {
    const text = doc('## Scene\n\n### S1. Il cancello\n\n> [!riquadro|laterale] Prove\n> Entrare è difficile\n> (3 b) e poco pericoloso (esci estraendo 2\n> b).');
    expect(at(text)).toEqual(['(3 b)', '(esci estraendo 2\n> b)']);
    expect(tokens(text)[0]!.range.start).toMatchObject({ line: 12, column: 3 });
  });

  it('reads sheet fields, tables, lists and free sections', () => {
    const text = doc(
      [
        '## Contesto',
        'Salire è facile (1 b).',
        '| Dove | Prova |\n| --- | --- |\n| qui | normale (4 b) |',
        '- uno\n  - è media (2 b)',
        '## Schede',
        '### Il cane',
        '- **Tipo:** Sfida\n- **Descrizione:** Calmarlo è difficile (5 b).\n- **Prove:** Calmarlo: difficile',
      ].join('\n\n'),
    );
    expect(at(text)).toEqual(['(1 b)', '(4 b)', '(2 b)', '(5 b)']);
  });

  it('does not read code blocks, the front matter or the appendix', () => {
    const text = `---\ntitolo: Prova\nsistema: Not the End\nsottotitolo: è difficile (3 b)\n---\n\n## Contesto\n\n\`\`\`\nè difficile (3 b)\n\`\`\`\n\n## Appendice: immagini e musica\n\n### S1. Il cancello\n\nvisual: è difficile (3 b)\n`;
    expect(tokens(text)).toEqual([]);
  });

  it('says nothing for a system without a mark, an unknown one or none', () => {
    for (const system of ['Kulthos', 'Altro', '']) expect(tokens(place('è difficile (3 b)', system))).toEqual([]);
  });

  it('reads the mark and the tables from the system', () => {
    const systems = defineSystems([
      { id: 'prova', name: 'Prova', tokenMark: 'g+', kinds: [], tables: [{ name: 'Gradi', columns: ['Grado', 'Gettoni'], rows: [['duro', '2']] }] },
    ]);
    const { problems } = parseAdventure(place('è duro (3 g+), è duro (3 b)', 'Prova'), { template: templates.avventura, systems });
    expect(problems.filter((p) => p.code === 'system.tokens').map((p) => p.message)).toEqual([
      '"duro" is written with 3 g+, but the table "Gradi" gives it 2.',
    ]);
  });

  it('finds nothing wrong in an adventure written so, and one slip in it', () => {
    const text = readFileSync(new URL('../fixtures/l-acqua-sale.md', import.meta.url), 'utf8');
    expect(tokens(text)).toEqual([]);
    expect(at(text.replace('estremamente pericoloso (esci di scena estraendo 1 b)', 'estremamente pericoloso (esci di scena estraendo 2 b)'))).toEqual([
      '(esci di scena estraendo 2 b)',
    ]);
  });
});
