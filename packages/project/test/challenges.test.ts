import { parseAdventure, templates, type TextEdit } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import {
  addFiles,
  addImagePrompt,
  appendixEdit,
  chooseImage,
  cuebardPack,
  exportBoard,
  findTarget,
  readDocumentBoard,
  setMusicPrompt,
  targetsOf,
} from '../src/index.js';
import { fixture, openWorld, project } from './helpers.js';

const acquaSale = fixture('l-acqua-sale.md');
const parse = (text: string) => parseAdventure(text, { template: openWorld });
const apply = (text: string, edit: TextEdit) => text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
const appendixCodes = (text: string) =>
  parse(text)
    .problems.filter((p) => p.code.startsWith('appendix.') && p.code !== 'appendix.key.missing')
    .map((p) => [p.code, p.sceneId, p.message]);

const withAppendix = apply(acquaSale, appendixEdit(acquaSale, parse(acquaSale).model, openWorld)!);

describe('the appendix of a document with challenges', () => {
  it('gets one row per place, then one per challenge, and no problem', () => {
    expect(parse(withAppendix).model.appendix.map((r) => r.heading)).toEqual([
      'L1. La piazza e l\'osteria',
      'L2. La casa di Nives',
      'L3. Il cantiere della diga',
      'L4. Il cimitero',
      'L5. La cava vecchia',
      'S1. Ettore Brusa',
      'S2. La galleria',
      'S3. Berto e la dinamite',
    ]);
    expect(parse(withAppendix).model.appendix.map((r) => r.sceneId)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3']);
    expect(appendixCodes(withAppendix)).toEqual([]);
  });

  it('is checked for a challenge as for a scene', () => {
    const text = withAppendix
      .replace(/### S2\. La galleria(?=\n\nvisual)/, '### S2. La frana')
      .replace(/### S3\. Berto e la dinamite(?=\n\nvisual)/, '### S9. Berto e la dinamite');
    expect(appendixCodes(text)).toEqual([
      ['appendix.row.missing', 'S3', 'Challenge S3 has no row in the appendix.'],
      ['appendix.title.mismatch', 'S2', 'The appendix row for S2 is titled "La frana", the challenge "La galleria".'],
      ['appendix.row.orphan', undefined, 'The appendix has a row "S9. Berto e la dinamite" that matches no scene id and no challenge id.'],
    ]);
  });
});

describe('a challenge on the board', () => {
  const doc = project({
    title: "L'acqua sale",
    system: 'Not the End',
    document: withAppendix,
    template: { id: openWorld.id, version: openWorld.version },
  });
  const at = '2026-10-20T09:00:00.000Z';
  const prompt = addImagePrompt(doc, { category: 'scene', sceneId: 'S1', prompt: 'a warm office' }, 'claude', at);
  addImagePrompt(doc, { category: 'scene', sceneId: 'S1', prompt: 'the drawer' }, 'claude', at);
  setMusicPrompt(doc, 'S1', { title: 'Dieci minuti', style: 'slow clock', lyrics: '[End]' }, 'claude', at);
  const { added } = addFiles(doc, [
    {
      sha256: 'a'.repeat(64),
      thumbSha256: 'b'.repeat(64),
      name: 'brusa.png',
      kind: 'image',
      mime: 'image/png',
      size: 1000,
      width: 1456,
      height: 816,
      duration: null,
      sceneId: null,
      promptId: prompt.id,
      matchedBy: 'prompt',
      addedBy: 'user',
      addedAt: at,
    },
  ]);
  chooseImage(doc, prompt.id, added[0]!.id);

  it('has a row with its image prompts and its music', () => {
    const { rows, outsideAppendix } = readDocumentBoard(doc, [openWorld]);
    expect(rows.map((r) => r.sceneId)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'S1', 'S2', 'S3']);
    const row = rows.find((r) => r.sceneId === 'S1')!;
    expect(row.title).toBe('Ettore Brusa');
    expect(row.prompts.map((p) => p.prompt.prompt)).toEqual(['a warm office', 'the drawer']);
    expect(row.music!.title).toBe('Dieci minuti');
    expect(outsideAppendix).toEqual([]);
  });

  it('is a cue group of the CueBard export', () => {
    const pack = cuebardPack(doc, { now: at, templates: [openWorld] });
    expect(pack.summary.empty).toBe(false);
    expect(pack.projectFile.json).toContain('S1. Ettore Brusa');
    expect(pack.entries.some((e) => JSON.stringify(e).includes('a'.repeat(64)))).toBe(true);
  });

  it('is in the Markdown export, with its files', () => {
    const { markdown, files } = exportBoard(doc, [openWorld]);
    expect(markdown).toContain('## S1 · Ettore Brusa\n\n### Image prompt 1\n\n');
    for (const text of ['a warm office', 'the drawer', 'Title: Dieci minuti', 'slow clock']) expect(markdown).toContain(text);
    expect(files.map((f) => f.path)).toEqual(['files/scenes/S1/1/brusa.png']);
  });
});

describe('challenges as targets', () => {
  const find = (name: string, text = acquaSale) => findTarget(text, openWorld, name);

  it('are listed by id under their section', () => {
    const targets = targetsOf(acquaSale, openWorld);
    const from = targets.findIndex((t) => t.target === 'Sfide');
    expect(targets.slice(from, from + 5).map((t) => `${t.kind}:${t.target}:${t.title}:${t.level}`)).toEqual([
      'section:Sfide:Sfide:2',
      'challenge:S1:Ettore Brusa:3',
      'challenge:S2:La galleria:3',
      'challenge:S3:Berto e la dinamite:3',
      'section:Come può finire:Come può finire:2',
    ]);
  });

  it('are found by id, in any case, and hold their whole text', () => {
    const one = find('s1');
    if (!one.ok) throw new Error(one.error);
    const text = acquaSale.slice(one.target.from, one.target.to);
    expect(text.startsWith('### S1. Ettore Brusa\n')).toBe(true);
    expect(text.endsWith('media (5) con Calvi presente.')).toBe(true);
    const last = find('S3');
    if (!last.ok) throw new Error(last.error);
    expect(acquaSale.slice(last.target.to)).toMatch(/^\n\n## Come può finire\n/);
  });

  it('are ambiguous when an id stands twice, and unknown without the role', () => {
    expect(find('S1', acquaSale.replace('### S2. ', '### S1. '))).toMatchObject({ ok: false, error: 'ambiguous_target' });
    expect(targetsOf(acquaSale, templates.avventura).some((t) => t.kind === 'challenge')).toBe(false);
  });
});
