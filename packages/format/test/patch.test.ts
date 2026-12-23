import { describe, expect, it } from 'vitest';
import {
  defineTemplate,
  patchTemplate,
  TemplatePatchError,
  templates,
  type TemplateChangeRequest,
} from '../src/index.js';
import type { AdventureTemplate } from '../src/index.js';

// The built-in adventure as an account's copy: a uid on two sections, the
// forbidden words kept, one section with a PDF option.
function fixture(): AdventureTemplate {
  const template = structuredClone(templates.avventura) as AdventureTemplate;
  template.sections.splice(1, 0, { name: 'Clima', requirement: 'required', uid: 'u-clima', pdf: { newPage: true } });
  template.sections.find((s) => s.role === 'backstory')!.uid = 'u-antefatto';
  return defineTemplate(template);
}

const patch = (changes: TemplateChangeRequest[], template: AdventureTemplate = fixture()) =>
  patchTemplate(template, changes) as unknown as AdventureTemplate;

function refusal(changes: TemplateChangeRequest[], template: AdventureTemplate | typeof templates.campagna = fixture()) {
  try {
    patchTemplate(template, changes);
  } catch (error) {
    expect(error).toBeInstanceOf(TemplatePatchError);
    const { code, message } = error as TemplatePatchError;
    return { code, message };
  }
  throw new Error('not refused');
}

const names = (t: AdventureTemplate) => t.sections.map((s) => s.name);

describe('patchTemplate', () => {
  it('sets a value, a whole row and an absent optional key, by name or uid', () => {
    const out = patch([
      { op: 'set', path: ['sections', 'Clima', 'requirement'], value: 'optional' },
      { op: 'set', path: ['sections', 'u-antefatto', 'name'], value: 'Il prima' },
      // The name the change before gave it.
      { op: 'set', path: ['sections', 'Il prima', 'heading'], value: 'Il prima: le colpe' },
      { op: 'set', path: ['system'], value: 'Kulthos' },
      { op: 'set', path: ['limits', 'revelationClues'], value: 0 },
      { op: 'set', path: ['limits', 'synopsisWords', 'max'], value: 900 },
      { op: 'set', path: ['meta', 'formato', 'requirement'], value: 'required' },
      { op: 'set', path: ['sceneFields', 'In gioco', 'form'], value: 'block' },
      { op: 'set', path: ['callouts', 'riquadro|laterale', 'label'], value: 'A lato' },
      { op: 'set', path: ['callouts', 'riquadro', 'allowedIn'], value: ['scene'] },
      { op: 'set', path: ['sheets', 'keys', 'Tipo', 'key'], value: 'Genere' },
      { op: 'set', path: ['style', 'forbidden', 'en dash', 'text'], value: '--' },
    ]);
    expect(out.sections[1]).toEqual({ name: 'Clima', requirement: 'optional', uid: 'u-clima', pdf: { newPage: true } });
    expect(out.sections[2]).toMatchObject({ name: 'Il prima', heading: 'Il prima: le colpe', uid: 'u-antefatto' });
    expect(out.system).toBe('Kulthos');
    expect(out.limits).toMatchObject({ revelationClues: 0, synopsisWords: { min: 300, max: 900 } });
    expect(out.meta.find((k) => k.key === 'formato')!.requirement).toBe('required');
    expect(out.sceneFields.find((f) => f.label === 'In gioco')!.form).toBe('block');
    expect(out.callouts.find((c) => c.meta === 'laterale')!.label).toBe('A lato');
    expect(out.callouts.find((c) => c.type === 'riquadro' && !c.meta)!.allowedIn).toEqual(['scene']);
    expect(out.sheets.keys).toEqual([{ key: 'Genere', role: 'type' }]);
    expect(out.style.forbidden[1]).toEqual({ text: '--', name: 'en dash' });
  });

  it('keeps the uid of a row replaced without one', () => {
    const out = patch([{ op: 'set', path: ['sections', 'Clima'], value: { name: 'Meteo', requirement: 'optional' } }]);
    expect(out.sections[1]).toEqual({ name: 'Meteo', requirement: 'optional', uid: 'u-clima' });
  });

  it('removes a row and an optional key', () => {
    const out = patch([
      { op: 'remove', path: ['sections', 'Clima', 'pdf'] },
      { op: 'remove', path: ['meta', 'fili'] },
      { op: 'remove', path: ['callouts', 'documento'] },
      { op: 'remove', path: ['style', 'forbidden', 'em dash'] },
      { op: 'remove', path: ['sheets', 'keys', 'Tipo'] },
    ]);
    expect(out.sections[1]).not.toHaveProperty('pdf');
    expect(out.meta.map((k) => k.key)).not.toContain('fili');
    expect(out.callouts.map((c) => c.type)).toEqual(['leggi', 'riquadro', 'riquadro']);
    expect(out.style.forbidden).toEqual([{ text: '–', name: 'en dash' }]);
    expect(out.sheets.keys).toEqual([]);
  });

  it('adds a row at the end, before or after another, an empty list included', () => {
    const row = (name: string) => ({ name, requirement: 'optional' });
    const out = patch([
      { op: 'add', path: ['sections'], value: row('Ultima') },
      { op: 'add', path: ['sections'], value: row('Primissima'), before: 'La vicenda in breve' },
      { op: 'add', path: ['sections'], value: row('Dopo il clima'), after: 'u-clima' },
      { op: 'remove', path: ['sheets', 'keys', 'Tipo'] },
      { op: 'add', path: ['sheets', 'keys'], value: { key: 'Tipo', role: 'type' } },
    ]);
    expect(names(out)[0]).toBe('Primissima');
    expect(names(out).at(-1)).toBe('Ultima');
    expect(names(out).slice(1, 4)).toEqual(['La vicenda in breve', 'Clima', 'Dopo il clima']);
    expect(out.sheets.keys).toEqual([{ key: 'Tipo', role: 'type' }]);
  });

  it('moves a row before or after another, up or down, and keeps it whole', () => {
    const before = fixture();
    const order = (changes: TemplateChangeRequest[]) => names(patch(changes)).slice(0, 4);
    expect(order([{ op: 'move', path: ['sections', 'Clima'], before: 'La vicenda in breve' }])).toEqual(
      ['Clima', 'La vicenda in breve', 'Antefatto', "A colpo d'occhio"],
    );
    expect(order([{ op: 'move', path: ['sections', 'Clima'], after: 'Antefatto' }])).toEqual(
      ['La vicenda in breve', 'Antefatto', 'Clima', "A colpo d'occhio"],
    );
    expect(order([{ op: 'move', path: ['sections', "A colpo d'occhio"], before: 'Clima' }])).toEqual(
      ['La vicenda in breve', "A colpo d'occhio", 'Clima', 'Antefatto'],
    );
    expect(order([{ op: 'move', path: ['sections', "A colpo d'occhio"], after: 'La vicenda in breve' }])).toEqual(
      ['La vicenda in breve', "A colpo d'occhio", 'Clima', 'Antefatto'],
    );
    const moved = patch([{ op: 'move', path: ['sections', 'u-clima'], after: 'Appendice' }]);
    expect(moved.sections.at(-1)).toEqual(before.sections[1]);
    expect(moved.sections).toHaveLength(before.sections.length);
  });

  it('refuses a name no row has, listing them, with the change’s position', () => {
    const { code, message } = refusal([
      { op: 'remove', path: ['meta', 'fili'] },
      { op: 'set', path: ['sections', 'Clma', 'requirement'], value: 'optional' },
    ]);
    expect(code).toBe('unknown_path');
    expect(message).toContain('change 2: no row of sections is «Clma»');
    expect(message).toContain('«La vicenda in breve», «Clima», «Antefatto»');
    // Never by position.
    expect(refusal([{ op: 'remove', path: ['sections', '0'] }]).code).toBe('unknown_path');
    expect(refusal([{ op: 'add', path: ['sections'], value: {}, after: 'Nulla' }]).code).toBe('unknown_path');
    expect(refusal([{ op: 'move', path: ['sections', 'Clima'], before: 'Nulla' }]).code).toBe('unknown_path');
  });

  it('refuses a name two rows have, until a uid picks one', () => {
    const template = fixture();
    template.style.forbidden = [
      { text: '—', name: 'dash' },
      { text: '–', name: 'dash' },
    ];
    const { code, message } = refusal([{ op: 'remove', path: ['style', 'forbidden', 'dash'] }], template);
    expect(code).toBe('ambiguous_path');
    expect(message).toContain('change 1: more than one row of style.forbidden is «dash»');
    expect(message).toContain('«dash», «dash»');
  });

  it.each<[string, TemplateChangeRequest]>([
    ['an absent key removed', { op: 'remove', path: ['system'] }],
    ['a step past an absent key', { op: 'set', path: ['sections', 'Antefatto', 'pdf', 'print'], value: false }],
    ['a step into a value', { op: 'set', path: ['name', 'length'], value: 1 }],
    ['a step into a list of values', { op: 'set', path: ['callouts', 'leggi', 'allowedIn', 'scene'], value: 'sheet' }],
    ['an add to a list of values', { op: 'add', path: ['callouts', 'leggi', 'allowedIn'], value: 'sheet' }],
    ['an add to an object', { op: 'add', path: ['limits'], value: 1 }],
    ['an add to a row', { op: 'add', path: ['sections', 'Clima'], value: 1 }],
    ['a move of a key', { op: 'move', path: ['limits', 'reminders'], before: 'x' }],
    ['an empty path', { op: 'remove', path: [] }],
  ])('refuses %s', (_, change) => {
    expect(refusal([change]).code).toBe('unknown_path');
  });

  it.each(['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty'])(
    'refuses %s wherever it is named',
    (key) => {
      for (const path of [[key], ['limits', key], ['sections', 'Clima', key], [key, 'polluted'], ['sections', key]]) {
        const changes: TemplateChangeRequest[] = [
          { op: 'set', path, value: 'x' },
          { op: 'remove', path },
        ];
        for (const change of changes) {
          expect(refusal([change]).code, path.join('.')).toBe('unknown_path');
        }
      }
      // Inside a value too.
      const value = JSON.parse(`{"name":"x","requirement":"optional","${key}":{"polluted":true}}`) as unknown;
      expect(refusal([{ op: 'add', path: ['sections'], value }]).code).toBe('unknown_path');
      expect(refusal([{ op: 'set', path: ['sections', 'Clima'], value }]).code).toBe('unknown_path');
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    },
  );

  // The schema drops an unknown key in silence: it must be refused wherever a
  // path can reach.
  it.each(['avventura', 'campagna'] as const)('refuses an unknown key at every place of %s', (id) => {
    const template = id === 'avventura' ? fixture() : templates.campagna;
    const places: string[][] = [];
    const walk = (value: unknown, path: string[]) => {
      if (Array.isArray(value)) {
        for (const item of value as Record<string, string>[]) {
          if (typeof item !== 'object') continue;
          const name = item.name ?? item.label ?? item.key ?? (item.meta ? `${item.type}|${item.meta}` : item.type);
          walk(item, [...path, name!]);
        }
      } else if (value && typeof value === 'object') {
        places.push(path);
        for (const [key, item] of Object.entries(value)) walk(item, [...path, key]);
      }
    };
    walk(template, []);
    expect(places.length).toBeGreaterThan(id === 'avventura' ? 50 : 10);
    for (const path of places) {
      const { code } = refusal([{ op: 'set', path: [...path, 'colour'], value: 'red' }], template);
      expect(code, path.join(' > ')).toBe('unknown_path');
    }
  });

  it('refuses an unknown key inside a value, and a key of the other kind', () => {
    const value = { name: 'Nuova', requirement: 'optional', pdf: { newPage: true, colour: 'red' } };
    expect(refusal([{ op: 'add', path: ['sections'], value }])).toEqual({
      code: 'unknown_path',
      message: 'sections > Nuova > pdf > colour: the adventure template has no such key.',
    });
    expect(refusal([{ op: 'set', path: ['limits'], value: { ...fixture().limits, extra: 1 } }]).code).toBe('unknown_path');
    for (const key of ['system', 'limits', 'sceneFields']) {
      expect(refusal([{ op: 'set', path: [key], value: 'x' }], templates.campagna).code, key).toBe('unknown_path');
    }
  });

  it.each(['id', 'version', 'kind', 'copiedFrom'])('refuses to change %s', (key) => {
    const changes: TemplateChangeRequest[] = [
      { op: 'set', path: [key], value: 'x' },
      { op: 'remove', path: [key] },
    ];
    for (const change of changes) {
      expect(refusal([change])).toEqual({ code: 'invalid_change', message: `change 1: ${key} cannot be changed.` });
    }
  });

  it.each<[string, TemplateChangeRequest]>([
    ['a set without a value', { op: 'set', path: ['name'], value: undefined }],
    ['an add without a value', { op: 'add', path: ['sections'], value: undefined }],
    ['an add both before and after', { op: 'add', path: ['sections'], value: {}, before: 'Clima', after: 'PNG' }],
    ['a move with neither', { op: 'move', path: ['sections', 'Clima'] }],
    ['a move with both', { op: 'move', path: ['sections', 'Clima'], before: 'PNG', after: 'PNG' }],
    ['a row moved beside itself', { op: 'move', path: ['sections', 'Clima'], after: 'u-clima' }],
  ])('refuses %s', (_, change) => {
    expect(refusal([change]).code).toBe('invalid_change');
  });

  it('leaves the template and the values it was given as they were', () => {
    const template = fixture();
    const was = structuredClone(template);
    const value = { name: 'Nuova', requirement: 'optional' };
    patch(
      [
        { op: 'add', path: ['sections'], value },
        { op: 'set', path: ['sections', 'Nuova', 'requirement'], value: 'required' },
        { op: 'remove', path: ['meta', 'fili'] },
      ],
      template,
    );
    expect(template).toEqual(was);
    expect(value).toEqual({ name: 'Nuova', requirement: 'optional' });
    refusal(
      [
        { op: 'remove', path: ['meta', 'fili'] },
        { op: 'remove', path: ['meta', 'fili'] },
      ],
      template,
    );
    expect(template).toEqual(was);
  });
});
