import { describe, expect, it } from 'vitest';
import type { AdventureTemplate } from '../src/index.js';
import { applyEdits } from './checks.helpers.js';
import { openWorldWith, parseOpen } from './open-world.js';

const places = '## Luoghi\n\n### L1. La piazza\n\n> [!leggi]\n> Buio.\n\n**Che posto è:** qui.\n\n**In gioco:** tutto.\n\n';
const READ = '> [!leggi]\n> Un ufficio.\n\n';
const WHERE = '**Dove:** L1.\n\n';
const TESTS = '**Difficoltà e pericolo delle prove**\n\n- Entrare.\n\n';
const doc = (body: string, heading = 'S1. Ettore Brusa') =>
  `---\ntitolo: P\nsistema: Not the End\n---\n\n${places}## Sfide\n\n### ${heading}\n\n${body}`;
const check = (text: string, template?: AdventureTemplate) => parseOpen(text, template).problems;
const at = (text: string, p: { range: { start: { offset: number }; end: { offset: number } } }) =>
  text.slice(p.range.start.offset, p.range.end.offset);

describe('challenge checks', () => {
  it('find nothing in a complete challenge', () => {
    expect(check(doc(READ + WHERE + TESTS))).toEqual([]);
  });

  it('report a repeated id, at the second heading', () => {
    const text = `${doc(READ + WHERE + TESTS)}### S1. Un altro\n\n${READ}${WHERE}${TESTS}`;
    const problems = check(text);
    expect(problems).toMatchObject([{ code: 'challenge.id.duplicate', severity: 'error', sceneId: 'S1' }]);
    expect(at(text, problems[0]!)).toBe('### S1. Un altro');
  });

  it('report a missing field by its requirement, and no optional one', () => {
    expect(check(doc(READ))).toMatchObject([
      { code: 'challenge.field.missing', severity: 'error', sceneId: 'S1', message: 'Challenge S1 has no "Dove" field.' },
      { code: 'challenge.field.missing', severity: 'warning', message: 'Challenge S1 has no "Difficoltà e pericolo delle prove" field.' },
    ]);
  });

  it('name a challenge without an id by its heading', () => {
    expect(check(doc(READ + TESTS, 'Ettore Brusa')).map((p) => p.message)).toContain('Challenge "Ettore Brusa" has no "Dove" field.');
  });

  it('warn of no read-aloud when the template allows one there, and count no boxes', () => {
    expect(check(doc(WHERE + TESTS))).toMatchObject([
      { code: 'challenge.readaloud.missing', severity: 'warning', sceneId: 'S1', message: 'Challenge S1 has no "Da leggere" [!leggi] box.' },
    ]);
    const scenesOnly = openWorldWith((t) => (t.callouts[0]!.allowedIn = ['scene']));
    expect(check(doc(WHERE + TESTS), scenesOnly)).toEqual([]);
    const one = openWorldWith((t) => (t.callouts[0]!.perPlace = { min: 1, max: 1 }));
    expect(check(doc(READ + READ + WHERE + TESTS), one)).toEqual([]);
  });

  it('warn of each place «Dove» names that is not there, once', () => {
    const text = doc(`${READ}**Dove:** L9, poi L1 e L9.\n\nPrima L12, mai XL3 o L3b.\n\n${TESTS}L8 non conta.\n`);
    const problems = check(text);
    expect(problems.map((p) => [p.code, p.severity, p.sceneId, at(text, p)])).toEqual([
      ['challenge.where.unknown', 'warning', 'S1', 'L9'],
      ['challenge.where.unknown', 'warning', 'S1', 'L12'],
    ]);
    expect(problems[0]!.message).toBe('"Dove" of S1 names L9, which does not exist.');
    expect(problems[0]!.range.start.offset).toBe(text.indexOf('L9'));
  });

  it('report a label run together with a field or a paragraph, with a fix', () => {
    const text = doc(`${READ}**Dove:** L1.\n**Possibili sventure:** Diffidato.\n\n${TESTS}Testo.\n**Approfondimenti** segue.\n`);
    const problems = check(text);
    expect(problems.map((p) => [p.code, p.severity, p.sceneId, p.message])).toEqual([
      ['field.blank-line', 'error', 'S1', '"Possibili sventure" starts on the line after "Dove"; a blank line is missing before it.'],
      [
        'field.blank-line',
        'error',
        'S1',
        '"Approfondimenti" starts on the line after a paragraph of "Difficoltà e pericolo delle prove"; a blank line is missing before it.',
      ],
    ]);
    expect(check(applyEdits(text, problems.flatMap((p) => p.fixes![0]!.edits)))).toEqual([]);
  });

  it('say nothing of a label the template does not know', () => {
    expect(check(doc(`${READ}${WHERE}${TESTS}**Indizi sonori**\n\n- un colpo\n`))).toEqual([]);
  });

  it('say nothing of a column mark', () => {
    expect(check(doc(`${READ}${WHERE}${TESTS}**Approfondimenti** {laterale}\n\nTesto.\n\n**Altro** {boh}\n\nTesto.\n`))).toEqual([]);
  });
});

describe('the other checks in a challenge', () => {
  const full = READ + WHERE + TESTS;

  it('warn of a plain quote, with the fixes of a scene', () => {
    const problems = check(doc(`${full}> Una lettera.\n`));
    expect(problems).toMatchObject([
      { code: 'callout.quote.plain', severity: 'warning', sceneId: 'S1' },
    ]);
    expect(problems[0]!.message).toMatch(/^Plain quote in a challenge: /);
    expect(problems[0]!.fixes!.map((f) => f.title)).toEqual(['Make it a "Da leggere" box', 'Make it a "Documento da consegnare" box']);
  });

  it('check a callout for its type, its place and its title', () => {
    const problems = check(doc(`${full}> [!boh]\n> A.\n\n> [!documento]\n> B.\n\n> [!riquadro|laterale] Obiettivi\n> C.\n`));
    expect(problems.map((p) => [p.code, p.severity, p.sceneId])).toEqual([
      ['callout.type.unknown', 'error', 'S1'],
      ['callout.place', 'warning', 'S1'],
      ['callout.title.missing', 'warning', 'S1'],
    ]);
  });

  it('name challenges among the places of a box', () => {
    const problems = check(doc(full).replace('## Sfide\n\n', '## Sfide\n\n> [!leggi]\n> Fuori posto.\n\n'));
    expect(problems.map((p) => p.message)).toEqual([
      'A "Da leggere" box [!leggi] is not expected here; it belongs in scenes, challenges.',
    ]);
  });

  it('give a wrong number of tokens the id of the challenge', () => {
    const problems = check(doc(full.replace('- Entrare.', '- Entrare è difficile (3 b).')));
    expect(problems).toMatchObject([{ code: 'system.tokens', severity: 'warning', sceneId: 'S1' }]);
  });
});
