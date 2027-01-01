import type { Problem } from '../model.js';
import { escapeRegExp } from '../parse/source.js';
import { findSystem } from '../systems.js';
import { textRuns, tokenCounts } from '../tokens.js';
import type { Check } from './index.js';
import { problem } from './util.js';

// A word of the system's tables with a number of tokens in the bracket right
// after it, «difficile (3 b)», against the number its table gives. Only for a
// system that names a token mark; the appendix is not read.
export const checkTokens: Check = ({ model, template, systems, source }) => {
  const key = template.meta.find((m) => m.role === 'system')?.key;
  const system = key === undefined ? undefined : findSystem(systems, model.meta.values[key]);
  const mark = system?.tokenMark;
  if (!system || mark === undefined) return [];

  // The longest word first: «quasi impossibile» before «impossibile». Words
  // without a number take part, so a shorter one inside them is not compared.
  const words = system.tables
    .flatMap((table) => table.rows.map((row) => ({ word: row[0]!, tokens: row[1] ?? '', table: table.name })))
    .sort((a, b) => b.word.length - a.word.length)
    .map((entry) => ({
      ...entry,
      ending: new RegExp(`(?<![\\p{L}\\p{N}])${entry.word.split(/\s+/).map(escapeRegExp).join('\\s+')}\\s*$`, 'iu'),
    }));
  const appendices = model.sections.filter((s) => s.role === 'appendix').map((s) => s.range);
  const units = [...model.scenes, ...model.challenges];
  const within = (offset: number, range: Problem['range']) => range.start.offset <= offset && offset < range.end.offset;

  const out: Problem[] = [];
  for (const run of textRuns(source.text)) {
    if (!run.text || appendices.some((range) => within(run.offsets[0]!, range))) continue;
    const counts = tokenCounts(source.text, run, mark);
    if (!counts.length) continue;
    for (const { open, close } of brackets(run.text)) {
      const inside = counts.filter((c) => open < c.index && c.index < close);
      if (inside.length !== 1) continue;
      const before = run.text.slice(0, open);
      const found = words.find((w) => w.ending.test(before));
      if (!found || !/^\d+$/.test(found.tokens)) continue;
      const written = inside[0]!.count;
      const expected = Number(found.tokens);
      if (written === expected) continue;
      const from = run.offsets[open]!;
      const sceneId = units.find((s) => within(from, s.range))?.id ?? undefined;
      out.push(
        problem(
          'system.tokens',
          'warning',
          `"${found.word}" is written with ${written} ${mark}, but the table "${found.table}" gives it ${expected}.`,
          source.range(from, run.offsets[close]! + 1),
          { sceneId },
        ),
      );
    }
  }
  return out;
};

// The brackets of a text, nested ones included, as the positions of their two
// ends. One left open is skipped.
function brackets(text: string): { open: number; close: number }[] {
  const out: { open: number; close: number }[] = [];
  const opened: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') opened.push(i);
    else if (text[i] === ')' && opened.length) out.push({ open: opened.pop()!, close: i });
  }
  return out;
}
