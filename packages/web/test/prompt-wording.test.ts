import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import type { BoardRow } from 'promptbook-project';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { ImageGenerationStatus } from '../src/api.js';
import { addPrompt } from '../src/board/actions.js';
import { ClaudeCard } from '../src/board/ClaudeCard.js';
import { BoardContext, type BoardContextValue } from '../src/board/context.js';
import { missingCredential } from '../src/board/generate.js';
import { ImageHalf } from '../src/board/ImageHalf.js';
import { PromptBody } from '../src/board/ImagePrompt.js';
import { AddPromptEditor } from '../src/board/PromptEditor.js';
import { namedText, type ShownPrompt } from '../src/board/summary.js';
import type { StatusState } from '../src/board/useGeneration.js';

// image-prompts-without-midjourney D4: the board speaks of image prompts for
// every account, whatever its generation setting.

const status = (patch: Partial<ImageGenerationStatus> = {}): ImageGenerationStatus => ({
  configured: true,
  key: { hint: 'a41f', checkedAt: '2026-11-25T10:00:00.000Z', limitRemaining: null },
  spending: { month: { images: 0, cost: 0 }, all: { images: 0, cost: 0 }, projects: [] },
  provider: 'openrouter',
  atelier: { available: true, url: 'http://atelier.test', token: null },
  ...patch,
});

describe('missingCredential', () => {
  it('says what the Generate panel asks for, or nothing', () => {
    expect(missingCredential(status())).toBeNull();
    expect(missingCredential(status({ key: null }))).not.toBeNull();
  });
});

describe('the words', () => {
  it('names the tabs’ prompts', () => {
    for (const category of ['pc', 'npc', 'handout'] as const) {
      expect(namedText(category, 'adventure').what).toMatch(/a name, then an image prompt\.$/);
    }
    expect(namedText('general', 'campaign').example).toBe('Copertina della campagna');
  });

  it('words the Add toast', () => {
    const doc = () => new Y.Doc();
    expect(addPrompt(doc(), { category: 'scene', sceneId: 'S2' }, 'a pier').said).toBe('Added S2 · prompt 1.');
    expect(addPrompt(doc(), { category: 'npc', name: 'Padre Anselmo' }, 'a priest').said).toBe('Added NPC · Padre Anselmo.');
  });

  it('words the Claude card', () => {
    const card = (whole: 'adventure' | 'campaign') =>
      text(renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ClaudeCard, { title: 'T', whole, onToast: () => {} }))));
    expect(card('adventure')).toContain('writes image prompts for the scenes');
    expect(card('campaign')).toContain('and image prompts for the PCs');
    for (const whole of ['adventure', 'campaign'] as const) expect(card(whole)).not.toContain('Midjourney');
  });
});

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

function context(state: StatusState, shown = new Map<string, ShownPrompt>()): BoardContextValue {
  return {
    doc: new Y.Doc(),
    projectId: 'proj',
    whole: 'adventure',
    rows: [],
    named: { general: [], pc: [], npc: [], handout: [] },
    shown,
    files: [],
    marks: new Set<string>(),
    toast: () => {},
    openViewer: () => {},
    mark: () => {},
    editing: new Set<string>(),
    setEditing: () => {},
    adding: null,
    setAdding: () => {},
    generation: { offline: false, status: state, jobs: new Map(), pending: new Map(), shapes: new Map(), open: null, setOpen: () => {} },
  } as unknown as BoardContextValue;
}

// The accounts the board once worded apart: with a key, without one, on a
// server not configured, and while the status loads.
const states: [string, StatusState][] = [
  ['with a key', { state: 'ready', status: status() }],
  ['without a key', { state: 'ready', status: status({ key: null }) }],
  ['on a server not configured', { state: 'ready', status: status({ configured: false, key: null }) }],
  ['while the status loads', { state: 'loading' }],
];

describe.each(states)('the components %s', (_, state) => {
  const render = (part: ReactElement, shown?: Map<string, ShownPrompt>) =>
    renderToStaticMarkup(createElement(MemoryRouter, null, createElement(BoardContext.Provider, { value: context(state, shown) }, part)));
  const row = { sceneId: 'S2', title: 'La cripta', visual: 'a pier at dawn', prompts: [], music: null } as unknown as BoardRow;

  it('labels the scene row’s image half', () => {
    const half = text(render(createElement(ImageHalf, { row, filter: 'all' })));
    expect(half).toMatch(/^Images /);
    expect(half).not.toContain('Midjourney');
  });

  it('labels the Add editor and its placeholder', () => {
    const add = (adding: { category: 'scene'; sceneId: string } | { category: 'npc' }) =>
      render(createElement(AddPromptEditor, { doc: new Y.Doc(), adding, onToast: () => {}, onDone: () => {} }));
    const scene = add({ category: 'scene', sceneId: 'S2' });
    expect(scene).toContain('aria-label="Image prompt for S2 · prompt 1"');
    expect(scene).toContain('placeholder="An image prompt for S2…"');
    expect(add({ category: 'npc' })).toContain('aria-label="Image prompt for the new NPC"');
  });

  it('words a migrated prompt with images and no text', () => {
    const shown: ShownPrompt = {
      row: { prompt: { id: 'p1', category: 'scene', sceneId: 'S2', name: null, prompt: '', by: 'user', at: '', order: 0, chosenFileId: null, references: [], missingReferences: 0 }, number: 1, images: [], chosen: null, status: 'wanted' },
      scene: { sceneId: 'S2', title: 'La cripta' },
    } as unknown as ShownPrompt;
    expect(text(render(createElement(PromptBody, { prompt: shown })))).toContain('No image prompt yet. Ask Claude, or write one.');
  });
});
