import { describe, expect, it } from 'vitest';
import {
  builtinTemplates,
  defineTemplate,
  inheritUids,
  isLocked,
  lockViolations,
  patchTemplate,
  templateChanges,
  TemplateError,
  type AdventureTemplateInput,
} from '../src/index.js';
import { openWorld, openWorldInput, openWorldWith } from './open-world.js';

function issues(change: (t: AdventureTemplateInput) => void): string[] {
  try {
    openWorldWith(change);
  } catch (error) {
    expect(error).toBeInstanceOf(TemplateError);
    return (error as TemplateError).issues;
  }
  throw new Error('expected the definition to fail');
}

const at = openWorld.sections.findIndex((s) => s.role === 'challenges');

describe('challenge settings in a template', () => {
  it('keeps the role, the prefix, the fields and the unit words', () => {
    expect(openWorld.sections[at]).toEqual({ name: 'Sfide', requirement: 'optional', role: 'challenges' });
    expect(openWorld.ids.challenge).toBe('S');
    expect(openWorld.units).toEqual({ scene: 'Luogo', challenge: 'Sfida' });
    expect(openWorld.challengeFields!.map((f) => [f.label, f.form, f.requirement, f.role])).toEqual([
      ['Dove', 'inline', 'required', 'where'],
      ['Difficoltà e pericolo delle prove', 'block', 'recommended', 'tests'],
      ['Possibili sventure', 'inline', 'optional', undefined],
      ['Possibili complicazioni', 'block', 'optional', undefined],
      ['Approfondimenti', 'block', 'optional', undefined],
    ]);
  });

  it('needs none of them, nor the fields and the words with the role', () => {
    const plain = openWorldWith((t) => {
      delete t.challengeFields;
      delete t.units;
    });
    expect(plain).not.toHaveProperty('challengeFields');
    expect(plain).not.toHaveProperty('units');
    expect(openWorldWith((t) => (t.units = { challenge: 'Sfida' })).units).toEqual({ challenge: 'Sfida' });
  });

  it('refuses the role without a prefix', () => {
    expect(issues((t) => delete t.ids.challenge)).toEqual(['ids.challenge: a section with the role challenges needs it']);
  });

  it('refuses the prefix of the scenes, with or without the role', () => {
    const same = ['ids.challenge: must differ from the scene prefix'];
    expect(issues((t) => (t.ids.scene = 'S'))).toEqual(same);
    expect(
      issues((t) => {
        t.ids.scene = 'S';
        t.sections.splice(at, 1);
      }),
    ).toEqual(same);
  });

  it.each(['newPage', 'sideColumn'] as const)('refuses %s on the challenges section', (key) => {
    expect(issues((t) => (t.sections[at]!.pdf = { [key]: true }))).toEqual([
      `sections[${at}].pdf.${key}: only your own sections take this option`,
    ]);
  });

  it('refuses a column, and takes print', () => {
    expect(issues((t) => (t.sections[at]!.pdf = { column: 'side' }))).toEqual([
      `sections[${at}].pdf.column: only the night page's parts take a column`,
    ]);
    expect(openWorldWith((t) => (t.sections[at]!.pdf = { print: false })).sections[at]!.pdf).toEqual({ print: false });
  });

  it('refuses a label, a role and a uid given twice, and an unknown role', () => {
    expect(issues((t) => (t.challengeFields![2]!.label = 'Dove'))).toEqual(['challengeFields[2]: duplicate label "Dove"']);
    expect(issues((t) => (t.challengeFields![2]!.role = 'tests'))).toEqual(['challengeFields[2]: duplicate role "tests"']);
    expect(issues((t) => (t.challengeFields![0]!.uid = t.challengeFields![3]!.uid = 'u'))).toEqual([
      'challengeFields[3]: duplicate uid "u"',
    ]);
    expect(issues((t) => (t.challengeFields![2]!.role = 'cast' as never))[0]).toMatch(/^challengeFields\[2\]\.role: /);
  });

  it('is in the two built-ins for Not the End, and in no other', () => {
    for (const template of builtinTemplates) {
      const expected = ['open-world-nte', 'avventura-nte'].includes(template.id);
      expect(template.sections.some((s) => s.role === 'challenges')).toBe(expected);
      for (const key of ['challengeFields', 'units']) expect(key in template).toBe(expected);
      if (template.kind === 'adventure') expect('challenge' in template.ids).toBe(expected);
    }
  });
});

describe('the locks on challenge fields', () => {
  const field = (t: AdventureTemplateInput, label: string) => t.challengeFields!.find((f) => f.label === label)!;

  it('locks a field with a role alone', () => {
    expect(openWorld.challengeFields!.map((f) => isLocked('challengeFields', f))).toEqual([true, true, false, false, false]);
  });

  it('refuses removing one with a role, and the whole list', () => {
    const removed = 'challenge field «Dove» is locked: it cannot be removed';
    expect(lockViolations(openWorld, openWorldWith((t) => t.challengeFields!.shift()))).toEqual([removed]);
    expect(lockViolations(openWorld, openWorldWith((t) => delete t.challengeFields))).toEqual([
      removed,
      'challenge field «Difficoltà e pericolo delle prove» is locked: it cannot be removed',
    ]);
  });

  it('refuses a role changed or added', () => {
    expect(lockViolations(openWorld, openWorldWith((t) => delete field(t, 'Dove').role))).toEqual([
      'roles cannot change: challenge field «Dove» had the role where, now has none',
    ]);
    const without = openWorldWith((t) => t.challengeFields!.shift());
    expect(lockViolations(without, openWorld)).toEqual([
      'roles cannot change: challenge field «Dove» has the role where, which no challenge field had',
    ]);
  });

  it('lets a field without a role go, and any field be renamed', () => {
    const next = openWorldWith((t) => {
      field(t, 'Dove').label = 'Luogo';
      t.challengeFields!.pop();
    });
    expect(lockViolations(openWorld, next)).toEqual([]);
  });

  it('gives back the uid of a field sent without it', () => {
    const base = openWorldWith((t) => t.challengeFields!.forEach((f, i) => (f.uid = `c${i}`)));
    const next = openWorldWith((t) => (field(t, 'Dove').label = 'Luogo'));
    expect(inheritUids(base, next).challengeFields!.map((f) => f.uid)).toEqual(['c0', 'c1', 'c2', 'c3', 'c4']);
  });
});

describe('changes and patches of challenge fields', () => {
  it('lists them apart from the scene fields', () => {
    const next = openWorldWith((t) => {
      const [where, tests, mishaps, complications] = t.challengeFields!;
      where!.label = 'Luogo';
      mishaps!.requirement = 'recommended';
      complications!.form = 'inline';
      t.challengeFields = [tests!, where!, mishaps!, complications!, { label: 'Indizi', form: 'block', requirement: 'optional' }];
    });
    const changes = templateChanges(openWorld, next);
    expect(changes.every((c) => c.what === 'challengeField')).toBe(true);
    expect(changes.map(({ what: _, ...c }) => c)).toEqual([
      { kind: 'changed', label: 'Difficoltà e pericolo delle prove', detail: 'moved' },
      { kind: 'changed', label: 'Luogo', before: 'Dove', detail: 'renamed' },
      { kind: 'changed', label: 'Possibili sventure', detail: 'requirement', before: 'optional', after: 'recommended' },
      { kind: 'changed', label: 'Possibili complicazioni', detail: 'form', before: 'block', after: 'inline' },
      { kind: 'added', label: 'Indizi', after: 'optional' },
      { kind: 'removed', label: 'Approfondimenti' },
    ]);
  });

  it('patches a row by its label', () => {
    const patched = patchTemplate(openWorld, [
      { op: 'set', path: ['challengeFields', 'Approfondimenti', 'requirement'], value: 'required' },
      { op: 'move', path: ['challengeFields', 'Approfondimenti'], before: 'Possibili sventure' },
      { op: 'set', path: ['units', 'challenge'], value: 'Prova' },
    ]);
    const template = defineTemplate(patched as unknown as AdventureTemplateInput);
    expect(template.challengeFields![2]).toEqual({ label: 'Approfondimenti', form: 'block', requirement: 'required' });
    expect(template.units!.challenge).toBe('Prova');
  });

  it('leaves the test template as it was', () => {
    expect(defineTemplate(openWorldInput())).toEqual(openWorld);
  });
});
