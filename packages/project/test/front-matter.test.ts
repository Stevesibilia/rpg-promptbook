import { parseAdventure, templates, type TextEdit } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { FrontMatterError, frontMatterEdits, type FrontMatterValue } from '../src/index.js';

const KEYS = templates.avventura.meta.map((k) => k.key);

function applyEdits(text: string, edits: readonly TextEdit[]): string {
  let out = text;
  for (const edit of [...edits].reverse()) out = out.slice(0, edit.from) + edit.insert + out.slice(edit.to);
  return out;
}

const edit = (text: string, changes: Record<string, FrontMatterValue>) =>
  applyEdits(text, frontMatterEdits(text, new Map(Object.entries(changes)), KEYS));

// The front matter as the app, the checks and the PDF read it.
const read = (text: string) => parseAdventure(text, { template: templates.avventura }).model.meta.values;

const DOC = [
  '---',
  '# La mia avventura',
  "titolo: 'La fiera'   # provvisorio",
  'sistema: "Kulthos"',
  '',
  'fronti:',
  '  - il porto # vecchio',
  '  - la fiera',
  '# chi scrive',
  'autore:   Steve',
  'licenza: >-',
  '  tutti i diritti',
  '  riservati',
  '---',
  '',
  '## Orologio',
  '',
  'titolo: non questo',
  '',
].join('\n');

describe('frontMatterEdits', () => {
  it('replaces one value and keeps every other byte', () => {
    expect(edit(DOC, { sistema: 'Fate' })).toBe(DOC.replace('sistema: "Kulthos"', 'sistema: Fate'));
    expect(edit(DOC, { titolo: "L'Ancora" })).toBe(DOC.replace("titolo: 'La fiera'   # provvisorio", "titolo: L'Ancora"));
  });

  it('keeps CRLF line ends', () => {
    const crlf = DOC.replaceAll('\n', '\r\n');
    const changes = { sistema: 'uno\ndue', fronti: ['a', 'b'], durata: '3 ore', licenza: null };
    expect(edit(crlf, changes)).toBe(edit(DOC, changes).replaceAll('\n', '\r\n'));
    expect(read(edit(crlf, changes))).toMatchObject({ sistema: 'uno\ndue', fronti: ['a', 'b'], durata: '3 ore' });
    expect(edit('## A\r\n', { titolo: 'X' })).toBe('---\r\ntitolo: X\r\n---\r\n## A\r\n');
  });

  it('replaces a value on several lines and a list, indented or not', () => {
    expect(edit(DOC, { licenza: 'CC0-1.0' })).toBe(DOC.replace('licenza: >-\n  tutti i diritti\n  riservati', 'licenza: CC0-1.0'));
    const list = '  - il porto # vecchio\n  - la fiera\n';
    expect(edit(DOC, { fronti: ['uno'] })).toBe(DOC.replace(list, '  - uno\n'));
    expect(edit(DOC, { fronti: 'uno' })).toBe(DOC.replace(`fronti:\n${list}`, 'fronti: uno\n'));
    const flat = '---\nfronti:\n- a\n- b\n# nota\nautore: X\n---\n';
    expect(edit(flat, { fronti: ['c'] })).toBe('---\nfronti:\n  - c\n# nota\nautore: X\n---\n');
    expect(edit('---\nfronti: [a,\n  b] # c\nautore: X\n---\n', { fronti: [] })).toBe('---\nfronti: []\nautore: X\n---\n');
  });

  it('keeps the comments after an empty value', () => {
    expect(edit('---\nsistema:\n# nota\nautore: X\n---\n', { sistema: 'Fate' })).toBe('---\nsistema: Fate\n# nota\nautore: X\n---\n');
  });

  it('adds a key at its place in the template’s order', () => {
    expect(edit(DOC, { durata: '3 ore' })).toBe(DOC.replace('sistema: "Kulthos"\n', 'sistema: "Kulthos"\ndurata: 3 ore\n'));
    // After a list, before the comment of the next key.
    expect(edit(DOC, { fili: ['x'] })).toBe(DOC.replace('  - la fiera\n', '  - la fiera\nfili:\n  - x\n'));
    // Nothing before it in the template: before the next key there is.
    expect(edit('---\n# nota\nautore: X\n---\n', { titolo: 'T' })).toBe('---\n# nota\ntitolo: T\nautore: X\n---\n');
    expect(edit('---\n# nota\n---\n', { titolo: 'T' })).toBe('---\n# nota\ntitolo: T\n---\n');
    expect(edit('---\n---\n', { autore: 'A', titolo: 'T' })).toBe('---\ntitolo: T\nautore: A\n---\n');
  });

  it('adds several keys next to one replaced or removed', () => {
    expect(edit(DOC, { sottotitolo: 'S', sistema: 'Fate', formato: 'one-shot', durata: '3 ore' })).toBe(
      DOC.replace('sistema: "Kulthos"\n', 'sottotitolo: S\nsistema: Fate\nformato: one-shot\ndurata: 3 ore\n'),
    );
    expect(edit(DOC, { sottotitolo: 'S', sistema: null, formato: 'one-shot' })).toBe(
      DOC.replace('sistema: "Kulthos"\n', 'sottotitolo: S\nformato: one-shot\n'),
    );
  });

  it('removes a key with all its lines', () => {
    expect(edit(DOC, { licenza: null })).toBe(DOC.replace('licenza: >-\n  tutti i diritti\n  riservati\n', ''));
    expect(edit('---\ntitolo: T\n---\n', { titolo: null })).toBe('---\n---\n');
    expect(frontMatterEdits(DOC, new Map([['durata', null]]), KEYS)).toEqual([]);
  });

  it('answers no edits for a value already there, however it is written', () => {
    const changes = new Map<string, FrontMatterValue>([
      ['titolo', 'La fiera'],
      ['fronti', ['il porto', 'la fiera']],
      ['licenza', 'tutti i diritti riservati'],
    ]);
    expect(frontMatterEdits(DOC, changes, KEYS)).toEqual([]);
  });

  it('adds front matter to a document without it, unless there is nothing to write', () => {
    expect(edit('## Orologio\n', { autore: 'A', titolo: 'T' })).toBe('---\ntitolo: T\nautore: A\n---\n## Orologio\n');
    expect(edit('', { titolo: 'T' })).toBe('---\ntitolo: T\n---\n');
    expect(edit('## Orologio\n', { titolo: null })).toBe('## Orologio\n');
  });

  it.each([
    ['invalid YAML', '---\ntitolo: "aperto\nautore: X\n---\n', 'not valid YAML'],
    ['a key twice', '---\ntitolo: A\ntitolo: B\n---\n', 'not valid YAML'],
    ['no closing fence', '---\ntitolo: A\n\n## Orologio\n', 'not closed'],
    ['prose between two rules', '---\nUna riga.\n---\n', 'list of "key: value" lines'],
    ['a flow map', '---\n{titolo: A}\n---\n', 'list of "key: value" lines'],
    ['a value another key repeats', '---\ntitolo: &t A\nautore: *t\n---\n', 'line by line'],
  ])('refuses %s', (_name, text, message) => {
    const run = () => frontMatterEdits(text, new Map([['titolo', 'Nuovo']]), KEYS);
    expect(run).toThrow(FrontMatterError);
    expect(run).toThrow(message);
  });

  const VALUES = [
    'a: b', 'a # b', '# a', '"virgolette"', "l'àncora è «qui»", "'", '\\', 'yes', 'no', 'true', 'null', '~', '1', '1.0', '0x1F',
    '2026-12-23', '- a', '-', '---', '...', '? a', '*a', '&a', '!a', '%a', '@a', '`a`', '{a}', '[a]', 'a, b', '| a', '> a', '', ' a ', '\ta',
    'a\nb', 'a\n---\nb', '\n a\n  b', 'a\n', 'a\n\n', 'a\r\nb', '\u2028', '\u0085', '\uFEFF', '\u0007', '🎭', 'x'.repeat(2000), 'parola '.repeat(280),
  ];

  it.each(VALUES.map((v) => [JSON.stringify(v).slice(0, 40), v]))('writes %s so that it reads back', (_name, value) => {
    for (const text of [DOC, DOC.replaceAll('\n', '\r\n'), '## A\n', '---\n  titolo: T\n  autore: X\n---\n']) {
      expect(read(edit(text, { sistema: value })).sistema).toBe(value);
      expect(read(edit(text, { fronti: [value, 'b'] })).fronti).toEqual([value, 'b']);
    }
  });

  // Every way YAML writes a value, next to every other: the other keys' lines
  // keep their bytes and the changed key reads as sent.
  it('changes one key among any others', () => {
    const forms = [
      'v', '"v: v" # c', "'v'", '', '# solo commento', '4', 'uno\n  due', '"uno\n  due"', '|\n  uno\n  # testo', '>-\n  uno\n\n  due',
      '\n- a\n- b', '\n  - a\n  # c\n  - b # d', '[a, b]', '[a,\n  b\n]', '\n  ~', '\n  x: 1\n  y: 2', '!!str 4', '&x v',
    ];
    const gaps = ['', '\n', '# nota\n'];
    const values = ['nuovo', ['n: 1', 'n'], null];
    forms.forEach((a, i) =>
      forms.forEach((b, j) => {
        const gap = gaps[(i + j) % 3]!;
        const blocks = [`titolo: ${a}\n`, gap, `sistema: ${b}\n`, gap, 'autore: X\n'];
        const text = `---\n${blocks.join('')}---\n## A\n`;
        ['titolo', 'sistema', 'autore'].forEach((key, k) => {
          const value = values[(i + k) % 3]!;
          const next = edit(text, { [key]: value });
          const written = value === null ? '' : typeof value === 'string' ? `${key}: nuovo\n` : `${key}:\n  - "n: 1"\n  - n\n`;
          expect(next).toBe(`---\n${blocks.map((block) => (block.startsWith(`${key}:`) ? written : block)).join('')}---\n## A\n`);
        });
      }),
    );
  });

  // The blank lines after a |+ text are part of it.
  it('replaces a text that keeps its last blank lines, and refuses to lengthen one', () => {
    const text = '---\ntitolo: |+\n  uno\n\nsistema: Fate\n\nautore: X\n---\n';
    expect(edit(text, { titolo: 'T' })).toBe('---\ntitolo: T\nsistema: Fate\n\nautore: X\n---\n');
    expect(() => edit(text, { sistema: null })).toThrow('"titolo" would not read back');
  });
});
