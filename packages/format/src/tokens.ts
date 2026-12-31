import type { Nodes, Paragraph, Heading, TableCell } from 'mdast';
import { processor } from './parse/processor.js';
import { escapeRegExp } from './parse/source.js';

// Numbers of tokens written in running text, as Not the End's «difficile
// (4 b)»: an integer, a space and the system's token mark. The check compares
// them with the system's tables, the PDF draws them.

// The text a reader sees in a paragraph, a heading or a table cell, with the
// offset in the Markdown of each of its characters.
export interface TextRun {
  text: string;
  offsets: number[];
  heading: boolean;
}

export interface TokenCount {
  // In the Markdown: the number's first character, and after the mark's last.
  from: number;
  to: number;
  // In the run's text.
  index: number;
  count: number;
}

// Stands where a run holds something that is not text: code, HTML, an image.
// It is no space, letter or digit, so nothing matches across it.
const BARRIER = '\uFFFC';

export function textRuns(markdown: string): TextRun[] {
  const runs: TextRun[] = [];
  const visit = (node: Nodes): void => {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'tableCell') runs.push(runOf(markdown, node));
    else if ('children' in node) for (const child of node.children) visit(child);
  };
  visit(processor.parse(markdown));
  return runs;
}

function runOf(markdown: string, container: Paragraph | Heading | TableCell): TextRun {
  const run: TextRun = { text: '', offsets: [], heading: container.type === 'heading' };
  const push = (text: string, offset: number) => {
    run.text += text;
    run.offsets.push(offset);
  };
  const read = (node: Nodes): void => {
    const start = node.position!.start.offset!;
    if (node.type === 'text') {
      // Read from the source, so every character keeps its offset: without the
      // quote markers that open a continuation line, and the escapes.
      const source = markdown.slice(start, node.position!.end.offset!);
      const hidden = /(?<=\n)[ \t]*(?:>[ \t]?)+|\\(?=[!-/:-@[-`{-~])/g;
      let from = 0;
      const copy = (to: number) => {
        for (let i = from; i < to; i++) push(source[i]!, start + i);
      };
      for (const match of source.matchAll(hidden)) {
        copy(match.index);
        from = match.index + match[0].length;
      }
      copy(source.length);
    } else if (node.type === 'break') push('\n', start);
    else if ('children' in node) for (const child of node.children) read(child);
    else push(BARRIER, start);
  };
  for (const child of container.children) read(child);
  return run;
}

// The numbers of tokens in a run, in order. One with markup between the number
// and the mark is not read.
export function tokenCounts(markdown: string, run: TextRun, mark: string): TokenCount[] {
  const written = new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,])(\\d+)\\s+${escapeRegExp(mark)}(?![\\p{L}\\p{N}])`, 'gu');
  const out: TokenCount[] = [];
  for (const match of run.text.matchAll(written)) {
    const number = match[1]!;
    const from = run.offsets[match.index]!;
    const to = run.offsets[match.index + match[0].length - 1]! + 1;
    const between = markdown.slice(from + number.length, to - mark.length);
    if (/^[\s>]+$/.test(between)) out.push({ from, to, index: match.index, count: Number(number) });
  }
  return out;
}

// The Markdown with each number of tokens in running text written as `print`
// gives it. Headings and code stay as written.
export function replaceTokenCounts(markdown: string, mark: string, print: (count: string) => string): string {
  // Most text has none: it is not parsed.
  if (!markdown.includes(mark) || !/\d/.test(markdown)) return markdown;
  let out = markdown;
  const counts = textRuns(markdown)
    .filter((run) => !run.heading)
    .flatMap((run) => tokenCounts(markdown, run, mark));
  for (const { from, to } of counts.sort((a, b) => b.from - a.from)) {
    out = out.slice(0, from) + print(/^\d+/.exec(out.slice(from, to))![0]) + out.slice(to);
  }
  return out;
}
