import { defaultSettings } from 'promptbook-project';
import { describe, expect, it } from 'vitest';
import { systemShown, templateOption } from '../src/projects/new-project.js';
import { templateEntries } from '../src/templates/list.js';

// The New project dialog's System field and template select
// (nte-builtin-templates design decision D6).

const entry = (id: string, settings = defaultSettings()) => templateEntries([], {}, settings).find((t) => t.id === id)!;
const avventura = entry('avventura');
const openWorld = entry('open-world-nte');
const campagna = entry('campagna');
const none = { system: '' };
const kulthos = { system: 'Kulthos' };

describe('the System field', () => {
  it('shows the template’s system when the settings name none', () => {
    expect(systemShown({ typed: null, template: avventura, picked: false, settings: none })).toBe('');
    expect(systemShown({ typed: null, template: openWorld, picked: false, settings: none })).toBe('Not the End');
    expect(systemShown({ typed: null, template: openWorld, picked: true, settings: none })).toBe('Not the End');
    // Back to a template without one.
    expect(systemShown({ typed: null, template: avventura, picked: true, settings: none })).toBe('');
  });

  it('puts a picked template’s system before the settings’, and the settings’ before a preselected one’s', () => {
    expect(systemShown({ typed: null, template: openWorld, picked: true, settings: kulthos })).toBe('Not the End');
    expect(systemShown({ typed: null, template: openWorld, picked: false, settings: kulthos })).toBe('Kulthos');
  });

  it('keeps the settings’ system when the picked template has none', () => {
    expect(systemShown({ typed: null, template: avventura, picked: true, settings: kulthos })).toBe('Kulthos');
  });

  it('never changes what was typed, an emptied field included', () => {
    for (const settings of [null, none, kulthos]) {
      for (const picked of [false, true]) {
        expect(systemShown({ typed: 'Historia', template: openWorld, picked, settings })).toBe('Historia');
        expect(systemShown({ typed: '', template: openWorld, picked, settings })).toBe('');
      }
    }
  });

  it('loses the picked template’s system with the pick, on a change of category', () => {
    expect(systemShown({ typed: null, template: campagna, picked: false, settings: kulthos })).toBe('Kulthos');
    expect(systemShown({ typed: null, template: campagna, picked: false, settings: none })).toBe('');
    expect(systemShown({ typed: 'Historia', template: campagna, picked: false, settings: none })).toBe('Historia');
  });

  it('keeps a template picked before the settings arrived', () => {
    expect(systemShown({ typed: null, template: openWorld, picked: true, settings: null })).toBe('Not the End');
    expect(systemShown({ typed: null, template: avventura, picked: false, settings: null })).toBe('');
  });
});

describe('a template in the select', () => {
  it('says which are built-in, and the default', () => {
    expect(templateOption(openWorld)).toBe('Open world Not the End · built-in · v1');
    expect(templateOption(avventura)).toBe('Avventura · built-in · v1 (default)');
    const settings = defaultSettings();
    settings.defaultTemplates.adventure = 'open-world-nte';
    expect(templateOption(entry('open-world-nte', settings))).toBe('Open world Not the End · built-in · v1 (default)');
    expect(templateOption({ ...openWorld, builtin: false })).toBe('Open world Not the End · v1');
  });
});
