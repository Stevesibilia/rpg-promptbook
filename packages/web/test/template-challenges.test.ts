import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lockViolations, templateChanges, templates, type AdventureTemplate } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { checkDraft, draftReducer, type DraftAction } from '../src/templates/draft.js';
import { BoxesTab, SectionsTab } from '../src/templates/TemplateRows.js';
import { openWorldWith } from './open-world.js';

// A template with challenges in the template editor (challenge-pages design
// decision D9): shown, and kept as it is, since the editor does not edit them.

// As the server stores it, every item with a uid.
const saved = openWorldWith((t) => {
  t.id = 't-openworld1';
  let n = 0;
  for (const items of [t.sections, t.sceneFields, t.challengeFields!, t.callouts, t.meta]) {
    for (const item of items) item.uid = `u${++n}`;
  }
});
const run = (t: AdventureTemplate, ...actions: DraftAction[]) => actions.reduce(draftReducer, t as never) as AdventureTemplate;
const html = (draft: AdventureTemplate, tab: typeof BoxesTab) =>
  renderToStaticMarkup(createElement(tab, { draft, saved: draft, dispatch: () => {}, readOnly: false, newUid: () => 'x' }));
const offered = (draft: AdventureTemplate) =>
  [...html(draft, BoxesTab).matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].filter(([, value]) => value === 'challenge');

describe('challenges in the template editor', () => {
  it('shows their section locked, with its role and where it prints', () => {
    const markup = html(saved, SectionsTab as typeof BoxesTab);
    const row = markup.split('data-testid="section-row"').find((r) => r.includes('value="Sfide"'))!;
    expect(row).toContain('Challenges');
    expect(row).toContain('A page per challenge');
    expect(row).toMatch(/<button[^>]*aria-label="Remove Sfide"[^>]*disabled|<button[^>]*disabled[^>]*aria-label="Remove Sfide"/);
  });

  it('offers a challenge as a place of a box only with the role', () => {
    // The read-aloud and the side box are allowed there; the other two boxes
    // are offered it.
    expect(offered(saved).map(([, , name]) => name)).toEqual(['challenges', 'challenges']);
    expect(html(saved, BoxesTab)).toContain('aria-label="challenges: remove from Da leggere"');
    expect(offered(templates.avventura)).toEqual([]);
  });

  it('keeps their fields, prefix and unit words through edits and a save', () => {
    const scenes = saved.sections.findIndex((s) => s.role === 'scenes');
    const challenges = saved.sections.findIndex((s) => s.role === 'challenges');
    const draft = run(
      saved,
      { type: 'name', value: 'Altro nome' },
      { type: 'patch', list: 'sections', index: challenges, patch: { name: 'Prove' } },
      { type: 'move', list: 'sections', index: scenes, by: 1 },
      { type: 'add', list: 'sections', name: 'Atmosfera', uid: 'new-1' },
      { type: 'add', list: 'sceneFields', name: 'Odori', uid: 'new-2' },
      { type: 'patch', list: 'callouts', index: 1, patch: { allowedIn: ['scene', 'challenge'] } },
      { type: 'limits', patch: { reminders: 4 } },
      { type: 'dashes', on: false },
    );
    const check = checkDraft(draft);
    expect(check.ok).toBe(true);
    // What the page sends, as the server reads it.
    const sent = JSON.parse(JSON.stringify(check.ok ? check.template : null)) as AdventureTemplate;
    expect(sent.sections.find((s) => s.role === 'challenges')!.name).toBe('Prove');
    expect(sent.challengeFields).toEqual(saved.challengeFields);
    expect(sent.ids).toEqual(saved.ids);
    expect(sent.units).toEqual({ scene: 'Luogo', challenge: 'Sfida' });
    expect(templateChanges(saved, sent).some((c) => c.what === 'challengeField')).toBe(false);
    expect(lockViolations(saved, sent)).toEqual([]);
  });
});
