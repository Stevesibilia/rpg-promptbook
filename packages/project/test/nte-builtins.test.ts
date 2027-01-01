import { parseAdventure, templates, type AdventureTemplate } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { appendixEdit, findTarget, readDocumentBoard, skeletonDocument, targetsOf } from '../src/index.js';
import { project } from './helpers.js';

const { openWorldNte, avventuraNte } = templates;
const input = { title: 'Il ballo', system: '', campaignTitle: null, author: 'A', copyright: '© C', licence: 'CC-BY-4.0' };
const start = (template: AdventureTemplate) => skeletonDocument('one-shot', input, template);

const frontMatter =
  '---\ntitolo: Il ballo\nsistema: Not the End\nformato: one-shot\nautore: A\ncopyright: © C\nlicenza: CC-BY-4.0\n---\n\n';
const reactions = '| Se i PG… | Allora… |\n| --- | --- |\n|  |  |\n\n';

describe('the starting documents of the built-ins for Not the End', () => {
  it('has a place and a challenge in the open world', () => {
    expect(start(openWorldNte)).toBe(
      `${frontMatter}## Voce d'apertura\n\n## Dettagli dell'indagine\n\n## Contesto\n\n## PNG: moventi e scopi\n\n` +
        '## Se nessuno interviene {principale}\n\n## Rivelazioni e colpi di scena\n\n## Punti di partenza\n\n## Regole al tavolo\n\n' +
        '## Luoghi\n\n### L1. Prima scena\n\n**Che posto è:** \n\n**In gioco:** \n\n**Cosa si può scoprire** {principale}\n\n' +
        reactions +
        '## Sfide\n\n### S1. Prima sfida\n\n**Dove:** \n\n**Difficoltà e pericolo delle prove**\n\n' +
        '## Come può finire\n\n## Tratti, risorse e nomi suggeriti\n\n## Storico e inventato\n\n## Schede\n\n' +
        '## Prima della sessione\n\n## Appendice: immagini e musica\n',
    );
  });

  it('has a scene and a challenge, each with its read-aloud, in the adventure', () => {
    expect(start(avventuraNte)).toBe(
      `${frontMatter}## La vicenda in breve\n\n## Antefatto\n\n## A colpo d'occhio\n\n**Rivelazioni** {laterale}\n\n` +
        '## Da non perdere stasera {laterale}\n\n## Orologio {principale}\n\n## Verità del mondo {principale}\n\n' +
        '## Inizio forte\n\n> [!leggi]\n> \n\n## Mappa delle scene\n\n## Regole al tavolo\n\n' +
        '## Scene\n\n### S1. Prima scena\n\n**Luogo e momento:** \n\n**In gioco:** \n\n**Obiettivo:** \n\n' +
        '**Da non perdere qui** {laterale}\n\n**Cosa succede da sé** {principale}\n\n**Sfide in scena**\n\n**Se deragliano:** \n\n' +
        `> [!leggi]\n> \n\n${reactions}` +
        '## Sfide\n\n### SF1. Prima sfida\n\n**Dove:** \n\n**Difficoltà e pericolo delle prove**\n\n> [!leggi]\n> \n\n' +
        '## PNG\n\n## Schede\n\n## Prima della sessione\n\n## Appendice: immagini e musica\n',
    );
  });

  it.each([
    [openWorldNte, 'L1', 'S1'],
    [avventuraNte, 'S1', 'SF1'],
  ] as const)('reads back with one scene and one challenge: $id', (template, scene, challenge) => {
    const { model, problems } = parseAdventure(start(template), { template });
    expect(model.scenes.map((s) => s.id)).toEqual([scene]);
    expect(model.challenges.map((c) => c.id)).toEqual([challenge]);
    expect(model.challenges[0]!.fields.map((f) => [f.label, f.form, f.known])).toEqual([
      ['Dove', 'inline', true],
      ['Difficoltà e pericolo delle prove', 'block', true],
    ]);
    const structural = problems.map((p) => p.code).filter((c) => /^(content\.unplaced|meta\.|section\.|scene\.id\.|challenge\.id\.|column\.)/.test(c));
    expect(structural).toEqual([]);
  });
});

describe('S1 and SF1 in one document', () => {
  const text = start(avventuraNte);

  it('are two targets, each found by its own id', () => {
    const units = targetsOf(text, avventuraNte).filter((t) => t.kind === 'scene' || t.kind === 'challenge');
    expect(units.map((t) => [t.kind, t.target])).toEqual([['scene', 'S1'], ['challenge', 'SF1']]);
    for (const [name, kind, title] of [['S1', 'scene', 'Prima scena'], ['SF1', 'challenge', 'Prima sfida'], ['sf1', 'challenge', 'Prima sfida']]) {
      expect(findTarget(text, avventuraNte, name!)).toMatchObject({ ok: true, target: { kind, title } });
    }
    expect(findTarget(text, avventuraNte, 'SF2')).toMatchObject({ ok: false, error: 'unknown_target' });
  });

  it('get a row each in the appendix and on the board', () => {
    const edit = appendixEdit(text, parseAdventure(text, { template: avventuraNte }).model, avventuraNte)!;
    const withRows = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
    const { model } = parseAdventure(withRows, { template: avventuraNte });
    expect(model.appendix.map((r) => [r.sceneId, r.heading])).toEqual([['S1', 'S1. Prima scena'], ['SF1', 'SF1. Prima sfida']]);
    const doc = project({ document: withRows, template: { id: 'avventura-nte', version: 1 } });
    const { rows, outsideAppendix } = readDocumentBoard(doc, []);
    expect(rows.map((r) => [r.sceneId, r.title])).toEqual([['S1', 'Prima scena'], ['SF1', 'Prima sfida']]);
    expect(outsideAppendix).toEqual([]);
  });
});
