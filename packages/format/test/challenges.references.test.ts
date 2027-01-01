import { describe, expect, it } from 'vitest';
import { acquaSale, parseOpen } from './open-world.js';

const sheet = (name: string) => `### ${name}\n\n- **Tipo:** Sfida\n\n`;
const doc = ({ place = '', challenge = '', sheets = '' }) =>
  `---\ntitolo: P\nsistema: Not the End\n---\n\n## Luoghi\n\n### L1. La piazza\n\n**Chi c'è**\n\n- Rosa.\n\n**In gioco:** ${place || 'tutto.'}\n\n` +
  `## Sfide\n\n### S1. Ettore Brusa\n\n**Dove:** ${challenge || 'L1.'}\n\n### S3. Berto\n\n**Dove:** L1.\n\n## Schede\n\n${sheets}`;

const refs = (parts: Parameters<typeof doc>[0]) => {
  const { model, problems } = parseOpen(doc(parts));
  return {
    place: model.scenes[0]!.references,
    challenge: model.challenges[0]!.references,
    problems: problems.filter((p) => p.code.startsWith('ref.')),
  };
};

describe('references to challenges', () => {
  it('resolve to one challenge', () => {
    const { place, problems } = refs({ place: '→ Sfide: S1' });
    expect(place).toMatchObject([{ target: 'S1', field: 'In gioco', challenges: ['S1'] }]);
    expect(place[0]).not.toHaveProperty('sheet');
    expect(problems).toEqual([]);
  });

  it('resolve to every challenge of a list, in the order written', () => {
    const { place, problems } = refs({ place: '→ Sfide: S3, S1.' });
    expect(place[0]!.challenges).toEqual(['S3', 'S1']);
    expect(problems).toEqual([]);
  });

  it.each(['S1, S9', 'S9', 'S1,', 'L1'])('are unresolved as a whole when a part names no challenge: %s', (target) => {
    const { place, problems } = refs({ place: `→ Sfide: ${target}` });
    expect(place[0]).not.toHaveProperty('challenges');
    expect(problems).toMatchObject([
      { code: 'ref.unresolved', severity: 'error', sceneId: 'L1', message: `No sheet and no challenge matches "${target}".` },
    ]);
  });

  it('give way to a sheet of the same name, and to several', () => {
    const one = refs({ place: '→ Sfide: S1', sheets: '### S1\n\n- **Volontà:** nessuna.\n\n' });
    expect(one.place[0]!.sheet).toBe('s1');
    expect(one.place[0]).not.toHaveProperty('challenges');
    const two = refs({ place: '→ Sfide: S1', sheets: '### S1, il primo\n\nA.\n\n### S1, il secondo\n\nB.\n\n' });
    expect(two.place[0]).not.toHaveProperty('challenges');
    expect(two.problems.map((p) => p.code)).toEqual(['ref.ambiguous']);
  });

  it('are read in a challenge too', () => {
    const { challenge, problems } = refs({ challenge: 'L1, prima di → Sfide: S3; poi → Sfide: S9' });
    expect(challenge.map((r) => [r.target, r.field, r.challenges])).toEqual([
      ['S3', 'Dove', ['S3']],
      ['S9', 'Dove', undefined],
    ]);
    expect(problems).toMatchObject([{ code: 'ref.unresolved', sceneId: 'S1' }]);
  });

  it('warn of a threat outside the cast in a place, never in a challenge', () => {
    const sheets = sheet('Brusa');
    expect(parseOpen(doc({ sheets })).model.sheets[0]!.kind).not.toBeNull();
    expect(refs({ sheets, place: '→ Sfide: Brusa' }).problems).toMatchObject([{ code: 'ref.threat.outside', sceneId: 'L1' }]);
    const inChallenge = refs({ sheets, challenge: 'L1. → Sfide: Brusa' });
    expect(inChallenge.challenge[0]!.sheet).toBe('brusa');
    expect(inChallenge.problems).toEqual([]);
  });

  it("all resolve in «L'acqua sale», which has no error", () => {
    const { model, problems } = parseOpen(acquaSale);
    expect(model.scenes.flatMap((s) => s.references.map((r) => [s.id, r.target, r.challenges]))).toEqual([
      ['L1', 'S3', ['S3']],
      ['L3', 'S1', ['S1']],
      ['L5', 'S2', ['S2']],
    ]);
    expect(problems.filter((p) => p.severity === 'error')).toEqual([]);
  });
});
