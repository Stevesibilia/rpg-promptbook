import { defineTemplate, parseAdventure, templates, type AdventureTemplateInput } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { defaultLayoutOptions, toLayoutInput, type LayoutBlock, type LayoutInput } from '../src/index.js';
import { sabaoth } from './helpers.js';

const project = { title: 'Nome del progetto' };
const layout = (text: string, options = defaultLayoutOptions) =>
  toLayoutInput(parseAdventure(text, { template: templates.avventura }).model, options, project, templates.avventura);
const markdown = (blocks: LayoutBlock[] | undefined) => (blocks ?? []).map((b) => b.markdown).join('\n\n');

describe('toLayoutInput on Sabaoth', () => {
  const text = sabaoth();
  const input = layout(text);

  it('takes the title and the footer from the front matter', () => {
    expect(input.title).toBe("L'Ancora di Sabaoth");
    expect(input.subtitle).toBeNull();
    expect(input.author).toBe('Stefano Sibilia');
    expect(input.copyright).toBe('© 2026 Stefano Sibilia');
    expect(input.licence).toEqual({
      short: 'CC BY-NC-SA 4.0',
      full: 'CC-BY-NC-SA-4.0',
      url: 'https://spdx.org/licenses/CC-BY-NC-SA-4.0.html',
    });
  });

  it('has a tab for the opening, each scene and the sheets', () => {
    expect(input.tabs).toEqual(['Apertura', 'S1', 'S2', 'S3', 'S4', 'S5', 'Schede']);
  });

  it('names the opening tab from `linguetta`, unless it is empty', () => {
    const named = (line: string) => layout(text.replace(/^---\n/, `---\n${line}\n`)).tabs[0];
    expect(named('linguetta: Giorno')).toBe('Giorno');
    expect(named('linguetta:')).toBe('Apertura');
    expect(named('linguetta: "  "')).toBe('Apertura');
  });

  it('names the opening tab from a `linguetta` that YAML reads as a number or a boolean', () => {
    const named = (line: string) => layout(text.replace(/^---\n/, `---\n${line}\n`)).tabs[0];
    expect(named('linguetta: 1890')).toBe('1890');
    expect(named('linguetta: 2')).toBe('2');
    expect(named('linguetta: 0')).toBe('0');
    expect(named('linguetta: true')).toBe('true');
  });

  it('names the references tab after the template\'s sheets section', () => {
    const template = structuredClone(templates.avventura) as AdventureTemplateInput;
    const sheets = template.sections.find((s) => s.role === 'sheets')!;
    sheets.name = 'Sfide';
    delete sheets.heading;
    const renamed = defineTemplate(template);
    const { model } = parseAdventure(text.replace('## Schede', '## Sfide'), { template: renamed });
    const sfide = toLayoutInput(model, defaultLayoutOptions, project, renamed);
    expect(sfide.tabs.at(-1)).toBe('Sfide');
    expect(sfide.references.sheetsTitle).toBe('Sfide');
  });

  it('prints the system line above the title and the setting under it', () => {
    expect(markdown(input.cover.over)).toBe(
      '**Sistema:** Kulthos\n\n**Formato:** one-shot\n\n**Durata:** 4 ore\n\n**Giocatori:** 3 Dormienti pregenerati',
    );
    expect(input.cover.meta.map((b) => b.markdown.split(':**')[0])).toEqual(['**Ambientazione', '**Tempi']);
  });

  it('moves the revelations out of «A colpo d\'occhio» into the side column', () => {
    expect(markdown(input.night.overview?.blocks)).not.toContain('Rivelazioni');
    expect(markdown(input.night.overview?.blocks)).toContain('**Domanda drammatica:**');
    expect(input.night.revelations?.blocks).toHaveLength(1);
    expect(markdown(input.night.revelations?.blocks)).toMatch(/^- \*\*R1\.\*\*/);
  });

  it('keeps every block\'s source offset', () => {
    const s3 = input.scenes[2]!;
    expect(text.slice(s3.from)).toMatch(/^### S3\. Il cordone di Donato/);
    expect(text.slice(s3.readAlouds[0]!.from)).toMatch(/^> \[!leggi\]/);
    expect(s3.readAlouds[0]!.markdown).toMatch(/^Una piazza di macerie/);
    expect(text.slice(s3.cast!.from)).toMatch(/^\*\*Chi c'è\*\*/);
  });

  it('links references to the sheets\' labels', () => {
    const s3 = input.scenes[2]!;
    expect(markdown(s3.cast?.blocks)).toContain('→ [Tenente Donato](#sheet-tenente-donato)');
    expect(markdown(s3.cast?.blocks)).toContain('→ [Pattuglia di Quieti](#sheet-pattuglia-di-quieti)');
    expect(input.references.sheets.map((s) => s.label)).toEqual([
      'sheet-sabaoth',
      'sheet-dottor-umberto-salvi',
      'sheet-tenente-donato',
      'sheet-pattuglia-di-quieti',
      'sheet-il-circolo-dello-stretto',
    ]);
    // A reference outside «Chi c'è».
    expect(markdown(input.scenes[4]!.mustHave?.blocks)).toContain('(→ [Sabaoth, «Cosa offre»](#sheet-sabaoth))');
  });

  it('gives a threat box to each sheet with a kind the cast cites', () => {
    const [donato, quieti] = input.scenes[2]!.threats;
    expect(donato).toEqual({
      name: 'Tenente Donato',
      subtitle: 'Minaccia Straordinaria',
      quotes: [],
      rows: [
        { block: 'boxes', key: 'Ferite', count: 6, group: 3, marked: [], values: false },
        { block: 'boxes', key: 'Afflizioni', count: 2, group: 2, marked: [], values: false },
        {
          block: 'list',
          key: 'Talenti',
          style: 'paras',
          names: null,
          items: [
            { name: 'La Presenza', text: 'evoca una Pattuglia di Quieti' },
            { name: 'Il Nulla', text: 'separa i Dormienti' },
          ],
        },
      ],
      sheet: 'sheet-tenente-donato',
    });
    expect(quieti?.name).toBe('Pattuglia di Quieti');
    // S5 cites Donato twice; one box.
    expect(input.scenes[4]!.threats.map((t) => t.name)).toEqual([
      'Dottor Umberto Salvi',
      'Il Circolo dello Stretto',
      'Tenente Donato',
    ]);
  });

  it('places the scene fields and keeps unknown ones apart', () => {
    const s5 = input.scenes[4]!;
    expect(s5.place?.blocks[0]?.markdown).toMatch(/^la punta di Capo Peloro/);
    expect(s5.situation?.label).toBe('Regole della situazione');
    expect(s5.decides?.label).toBe('Cosa decide la notte');
    expect(s5.reactions?.markdown).toMatch(/^\| Se i PG…/);
    expect(s5.others.map((f) => f.label)).toEqual(['Se il tempo stringe']);
  });

  it('prints a sheet\'s fields again as a list', () => {
    const donato = input.references.sheets[2]!;
    expect(donato.blocks).toHaveLength(1);
    expect(donato.blocks[0]!.markdown.split('\n')[0]).toBe('- **Tipo:** Minaccia');
    expect(text.slice(donato.blocks[0]!.from)).toMatch(/^- \*\*Tipo:\*\* Minaccia/);
  });

  it('carries the options, and leaves out the pregenerated when asked', () => {
    expect(input.options).toEqual(defaultLayoutOptions);
    expect(input.references.pregenerated?.blocks.map((b) => b.kind)).toEqual(['table', 'list', 'paragraph']);
    const without = layout(text, { ...defaultLayoutOptions, pregenerated: false, paper: 'us-letter' });
    expect(without.references.pregenerated).toBeNull();
    expect(without.options.paper).toBe('us-letter');
  });

  it('leaves the appendix out', () => {
    expect(JSON.stringify(input)).not.toContain('Appendice');
  });
});

describe('toLayoutInput on a small adventure', () => {
  const small = (front: string) => `---\n${front}---\n\n## Scene\n\n### S1. Il porto\n\n**In gioco:** la nave → Schede: Capitano.\n\n## Schede\n\n### Capitano, il vecchio\n\n- **Tipo:** Minaccia\n- **Grado:** Ordinaria\n`;

  it('falls back to the project\'s name and leaves out what the front matter does not set', () => {
    const input = layout(small(''));
    expect(input.title).toBe('Nome del progetto');
    expect([input.author, input.copyright, input.licence]).toEqual([null, null, null]);
  });

  it('prints free-text licences as written, without a link', () => {
    const input = layout(small('titolo: Il porto\nlicenza: Tutti i diritti riservati\n'));
    expect(input.licence).toEqual({ short: 'Tutti i diritti riservati', full: 'Tutti i diritti riservati', url: null });
  });

  it('joins several authors', () => {
    expect(layout(small('autore:\n  - Anna\n  - Bruno\n')).author).toBe('Anna, Bruno');
  });

  it('links a reference in an inline field', () => {
    const input = layout(small('titolo: Il porto\n'));
    expect(input.scenes[0]!.inPlay?.blocks[0]?.markdown).toBe('la nave → [Capitano](#sheet-capitano).');
  });
});

describe('Regole della notte', () => {
  const rules = (body: string) => layout(sabaoth().replace(/^## Scene/m, `## Regole della notte\n\n${body}\n\n## Scene`)).rules;

  it('moves the side boxes to the side column', () => {
    const input = rules('**Paura.** Si tira Volontà.\n\n> [!riquadro|laterale] Promemoria\n> La marea sale.\n\n**Marea.** Sale.');
    expect(markdown(input?.blocks)).toBe('**Paura.** Si tira Volontà.\n\n**Marea.** Sale.');
    expect(markdown(input?.sideBoxes)).toBe('La marea sale.');
    expect(input?.sideBoxes[0]!.box?.title).toBe('Promemoria');
  });

  it('has no side boxes when the section holds none', () => {
    expect(rules('**Paura.** Si tira Volontà.')?.sideBoxes).toEqual([]);
  });
});

describe('several read-alouds', () => {
  // A box of the given text put before the first read-aloud found after `after`.
  const withBoxBefore = (text: string, after: string, box: string) => {
    const at = text.indexOf('> [!leggi]', text.indexOf(after));
    return `${text.slice(0, at)}> [!leggi]\n> ${box}\n\n${text.slice(at)}`;
  };

  it('keeps every read-aloud of a scene in the slot, in order, none in the boxes', () => {
    const s1 = layout(withBoxBefore(sabaoth(), '### S1.', 'Un brano in più.')).scenes[0]!;
    expect(s1.readAlouds).toHaveLength(2);
    expect(s1.readAlouds[0]!.markdown).toBe('Un brano in più.');
    expect(s1.readAlouds[0]!.from).toBeLessThan(s1.readAlouds[1]!.from);
    expect(s1.boxes.filter((b) => b.box?.role === 'readAloud')).toEqual([]);
  });

  it('keeps every block of Inizio forte, two read-alouds in order', () => {
    const blocks = layout(withBoxBefore(sabaoth(), '## Inizio forte', 'Un brano in più.')).start.strongStart!.blocks;
    const reads = blocks.filter((b) => b.box?.role === 'readAloud');
    expect(reads).toHaveLength(2);
    expect(reads[0]!.markdown).toBe('Un brano in più.');
  });
});

describe('a template that renames a field', () => {
  // A copy of avventura whose mustHave field reads «Imperdibile», and Sabaoth
  // written with that label: the list goes where «Da non perdere qui» goes,
  // the scene's side column, and nowhere else.
  const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
  definition.sceneFields.find((f) => f.role === 'mustHave')!.label = 'Imperdibile';
  const renamed = defineTemplate(definition);
  const text = sabaoth();
  const original = layout(text);
  const written = text.replaceAll('**Da non perdere qui**', '**Imperdibile**');
  const input = toLayoutInput(parseAdventure(written, { template: renamed }).model, defaultLayoutOptions, project, renamed);

  it('places the renamed field as the mustHave of every scene', () => {
    expect(written).not.toBe(text);
    expect(input.scenes).toHaveLength(original.scenes.length);
    input.scenes.forEach((scene, i) => {
      const before = original.scenes[i]!;
      expect(before.mustHave).not.toBeNull();
      expect(scene.mustHave?.label).toBe('Imperdibile');
      expect(markdown(scene.mustHave?.blocks)).toBe(markdown(before.mustHave?.blocks));
      expect(scene.others.map((f) => f.label)).toEqual(before.others.map((f) => f.label));
    });
  });

  it('finds the renamed sections by role too', () => {
    const sections = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
    sections.sections.find((s) => s.role === 'clock')!.name = 'Conto alla rovescia';
    const clock = defineTemplate(sections);
    const moved = text.replace('## Orologio', '## Conto alla rovescia');
    const result = toLayoutInput(parseAdventure(moved, { template: clock }).model, defaultLayoutOptions, project, clock);
    expect(markdown(result.night.clock?.blocks)).toBe(markdown(original.night.clock?.blocks));
    expect(original.night.clock).not.toBeNull();
  });
});

describe('the headings the PDF prints', () => {
  // Template-editor design decision 20: each heading is the template's.
  it('are the built-in\'s names for Avventura', () => {
    const input = layout(sabaoth());
    // Sabaoth has no synopsis.
    expect(input.cover.synopsis).toBeNull();
    expect([
      input.night.overviewTitle,
      input.night.overview?.title,
      input.night.revelations?.title,
      input.night.reminders?.title,
      input.night.clock?.title,
      input.night.truths?.title,
      input.start.strongStart?.title,
      input.start.sceneMap?.title,
      input.references.clues?.title,
      input.references.npcs?.title,
      input.references.sheetsTitle,
      input.references.pregenerated?.title,
    ]).toEqual([
      "A colpo d'occhio",
      "A colpo d'occhio",
      'Rivelazioni',
      'Da non perdere stasera',
      'Orologio',
      'Verità del mondo',
      'Inizio forte',
      'Mappa delle scene',
      'Indizi',
      'PNG',
      'Schede',
      'Pregenerati',
    ]);
  });

  it('follow a template that renames them', () => {
    const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
    const rename = (role: string, name: string) => (definition.sections.find((s) => s.role === role)!.name = name);
    rename('strongStart', 'Apertura');
    rename('overview', 'Panoramica');
    rename('sheets', 'Personaggi');
    definition.overview.revelations = 'Segreti';
    definition.sheets.pregenerated = 'Già pronti';
    const renamed = defineTemplate(definition);
    const written = sabaoth()
      .replace('## Inizio forte', '## Apertura')
      .replace("## A colpo d'occhio", '## Panoramica')
      .replace('## Schede', '## Personaggi')
      .replace('Rivelazioni', 'Segreti')
      .replace('### Pregenerati', '### Già pronti');
    const input = toLayoutInput(parseAdventure(written, { template: renamed }).model, defaultLayoutOptions, project, renamed);
    expect(input.start.strongStart?.title).toBe('Apertura');
    expect(input.night.overviewTitle).toBe('Panoramica');
    expect(input.night.overview?.title).toBe('Panoramica');
    expect(input.references.sheetsTitle).toBe('Personaggi');
    expect(input.night.revelations?.title).toBe('Segreti');
    expect(input.references.pregenerated?.title).toBe('Già pronti');
  });
});

// A copy of avventura changed by `change`, and the layout input of `text` with it.
function withTemplate(change: (t: AdventureTemplateInput) => void) {
  const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
  change(definition);
  const template = defineTemplate(definition);
  return (text: string) => toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, project, template);
}

describe('own sections', () => {
  // Every role section of avventura, each followed by an own section «Dopo
  // <role>», and «Prima» before them all.
  const roles = templates.avventura.sections.map((s) => s.role!);
  const ownAfter = withTemplate((t) => {
    t.sections.push({ name: 'Prima', requirement: 'optional' });
    for (const role of roles) t.sections.push({ name: `Dopo ${role}`, requirement: 'optional' });
  });
  const body: Partial<Record<string, string>> = {
    scenes: '### S1. Il porto\n\nTesto.',
    sheets: '### Capitano\n\n- **Tipo:** Minaccia',
  };
  const all =
    '---\ntitolo: Tutte\n---\n\n## Prima\n\nTesto.\n\n' +
    templates.avventura.sections
      .map((s) => `## ${s.heading ?? s.name}\n\n${body[s.role!] ?? 'Testo.'}\n\n## Dopo ${s.role}\n\nTesto di ${s.role}.\n\n`)
      .join('');
  const ownOf = (input: LayoutInput) => input.pieces.flatMap((p) => p.own);

  it('print after the part of the role section before them, the cover when none', () => {
    expect(ownAfter(all).pieces.map((p) => [p.kind, ...p.own.map((s) => s.title)])).toEqual([
      ['opening', 'Prima', 'Dopo synopsis', 'Dopo backstory'],
      ['night', 'Dopo overview', 'Dopo reminders', 'Dopo clock', 'Dopo truths'],
      ['start', 'Dopo strongStart', 'Dopo sceneMap'],
      ['rules', 'Dopo rules'],
      ['scenes', 'Dopo scenes'],
      ['page'],
      ['clues'],
      ['npcs'],
      ['sheets', 'Dopo clues', 'Dopo npcs', 'Dopo sheets'],
      ['before', 'Dopo before'],
      ['page', 'Dopo appendix'],
    ]);
  });

  it('keep their blocks, their offset and a new page by default', () => {
    const [own] = ownAfter(all).pieces.find((p) => p.kind === 'rules')!.own;
    expect(own).toMatchObject({ title: 'Dopo rules', newPage: true, sideBoxes: [] });
    expect(all.slice(own!.from)).toMatch(/^## Dopo rules/);
    expect(markdown(own!.blocks)).toBe('Testo di rules.');
  });

  it('do not print when the template leaves them out, nor when the template does not know them', () => {
    const leftOut = withTemplate((t) => {
      t.sections.push({ name: 'Atmosfera', requirement: 'optional', pdf: { print: false } });
    });
    const doc = sabaoth().replace('## Mappa delle scene', '## Atmosfera\n\nVento.\n\n## Appunti\n\nNote.\n\n## Mappa delle scene');
    const input = leftOut(doc);
    expect(ownOf(input)).toEqual([]);
    expect(JSON.stringify(input)).not.toContain('Appunti');
    expect(JSON.stringify(input)).not.toContain('Vento.');
  });

  it('print their side boxes in the side column only with «Side column»', () => {
    const doc = sabaoth().replace(
      '## Mappa delle scene',
      '## Atmosfera\n\nVento.\n\n> [!riquadro|laterale] Suoni\n> Campane.\n\n## Mappa delle scene',
    );
    const own = (sideColumn: boolean) =>
      ownOf(
        withTemplate((t) => {
          t.sections.push({ name: 'Atmosfera', requirement: 'optional', ...(sideColumn ? { pdf: { sideColumn, newPage: false } } : {}) });
        })(doc),
      )[0]!;
    expect(markdown(own(true).blocks)).toBe('Vento.');
    expect(markdown(own(true).sideBoxes)).toBe('Campane.');
    expect(own(true).newPage).toBe(false);
    expect(markdown(own(false).blocks)).toBe('Vento.\n\nCampane.');
    expect(own(false).sideBoxes).toEqual([]);
  });
});

describe('role sections left out', () => {
  const leaveOut = (role: string) =>
    withTemplate((t) => {
      t.sections.find((s) => s.role === role)!.pdf = { print: false };
    });
  const roles = templates.avventura.sections.map((s) => s.role!).filter((r) => r !== 'appendix');
  const doc =
    '---\ntitolo: Tutte\n---\n\n' +
    templates.avventura.sections
      .map((s) => {
        const content: Partial<Record<string, string>> = {
          scenes: '### S1. Il porto\n\nTesto.',
          sheets: '### Capitano\n\n- **Tipo:** Minaccia',
        };
        return `## ${s.heading ?? s.name}\n\n${content[s.role!] ?? 'Testo.'}\n\n`;
      })
      .join('');
  type Input = ReturnType<ReturnType<typeof leaveOut>>;
  const part: Record<string, (i: Input) => unknown> = {
    synopsis: (i) => i.cover.synopsis,
    backstory: (i) => i.cover.backstory,
    overview: (i) => i.night.overview,
    reminders: (i) => i.night.reminders,
    clock: (i) => i.night.clock,
    truths: (i) => i.night.truths,
    strongStart: (i) => i.start.strongStart,
    sceneMap: (i) => i.start.sceneMap,
    rules: (i) => i.rules,
    scenes: (i) => i.scenes[0] ?? null,
    clues: (i) => i.references.clues,
    npcs: (i) => i.references.npcs,
    sheets: (i) => i.references.sheets[0] ?? null,
    before: (i) => i.references.before,
  };
  const full = withTemplate(() => {})(doc);

  it.each(roles)('%s drops its part and only its part', (role) => {
    const input = leaveOut(role)(doc);
    expect(part[role]!(full)).not.toBeNull();
    expect(part[role]!(input)).toBeNull();
    for (const other of roles.filter((r) => r !== role)) expect(part[other]!(input), other).not.toBeNull();
  });

  it('«A colpo d\'occhio» takes its revelations and side boxes, and the night keeps its heading', () => {
    const input = leaveOut('overview')(sabaoth());
    expect(layout(sabaoth()).night.revelations).not.toBeNull();
    expect([input.night.overview, input.night.revelations, input.night.sideBoxes]).toEqual([null, null, []]);
    expect(input.night.overviewTitle).toBe("A colpo d'occhio");
  });

  it('«Scene» drops every scene and its tab', () => {
    const input = leaveOut('scenes')(sabaoth());
    expect(input.scenes).toEqual([]);
    expect(input.tabs).toEqual(['Apertura', 'Schede']);
  });

  it('«Schede» drops the sheets and «Pregenerati», and references print as text', () => {
    const input = leaveOut('sheets')(sabaoth());
    expect(input.references.sheets).toEqual([]);
    expect(input.references.pregenerated).toBeNull();
    const s3 = input.scenes[2]!;
    expect(markdown(s3.cast?.blocks)).toContain('→ Tenente Donato');
    expect(s3.threats.map((t) => t.sheet)).toEqual([null, null]);
    expect(JSON.stringify(input)).not.toContain('#sheet-');
    expect(input.tabs.at(-1)).toBe('Schede');
  });

  it('prints neither the night\'s heading nor the references part when they hold nothing', () => {
    const empty = layout('---\ntitolo: Vuota\n---\n\nSolo testo.\n');
    expect(empty.night.overviewTitle).toBeNull();
    expect(empty.pieces.map((p) => p.kind)).toEqual(['opening', 'night']);
    expect(empty.tabs).toEqual(['Apertura']);
  });

  it('never prints the appendix', () => {
    expect(JSON.stringify(full)).not.toContain('Appendice');
  });
});

describe('the placement of the night and scene parts', () => {
  const withTemplate = (change: (t: AdventureTemplateInput) => void) => {
    const definition = JSON.parse(JSON.stringify(templates.avventura)) as AdventureTemplateInput;
    change(definition);
    const template = defineTemplate(definition);
    return (text: string) =>
      toLayoutInput(parseAdventure(text, { template }).model, defaultLayoutOptions, project, template);
  };
  // Sabaoth with one line rewritten.
  const edited = (from: string | RegExp, to: string) => {
    const text = sabaoth();
    const out = text.replace(from, to);
    expect(out).not.toBe(text);
    return out;
  };
  const columns = (input: ReturnType<typeof layout>) => ({ main: input.night.main, side: input.night.side });
  const sceneColumns = (input: ReturnType<typeof layout>) => input.scenes.map((s) => [s.main, s.side]);

  it('puts every part in today\'s column when the text has no mark', () => {
    const input = layout(sabaoth());
    expect(columns(input)).toEqual({ main: ['clock', 'truths'], side: ['reminders', 'revelations'] });
    const s1 = input.scenes[0]!;
    expect([s1.mustHave, s1.happens, s1.cast, s1.clues].every((f) => f !== null)).toBe(true);
    expect(s1.main).toEqual(['happens', 'clues']);
    expect(s1.side).toEqual(['mustHave', 'cast']);
  });

  it('moves a night section each way with a mark', () => {
    expect(columns(layout(edited(/^## Orologio$/m, '## Orologio {laterale}')))).toEqual({
      main: ['truths'],
      side: ['reminders', 'revelations', 'clock'],
    });
    expect(columns(layout(edited(/^## Da non perdere stasera$/m, '## Da non perdere stasera {principale}')))).toEqual({
      main: ['reminders', 'clock', 'truths'],
      side: ['revelations'],
    });
  });

  it('moves the revelations with a mark on their label', () => {
    const input = layout(edited(/^\*\*Rivelazioni\*\*$/m, '**Rivelazioni** {principale}'));
    expect(columns(input)).toEqual({ main: ['revelations', 'clock', 'truths'], side: ['reminders'] });
    expect(markdown(input.night.revelations?.blocks)).toMatch(/^- \*\*R1\.\*\*/);
    expect(markdown(input.night.overview?.blocks)).not.toContain('Rivelazioni');
  });

  it('starts the revelations at their label', () => {
    const text = sabaoth();
    const input = layout(text);
    expect(text.slice(input.night.revelations!.from)).toMatch(/^\*\*Rivelazioni\*\*\n/);
  });

  it('moves a field in its scene only', () => {
    const input = layout(edited('**Da non perdere qui**', '**Da non perdere qui** {principale}'));
    expect(sceneColumns(input).slice(0, 2)).toEqual([
      [['mustHave', 'happens', 'clues'], ['cast']],
      [['happens', 'clues'], ['mustHave', 'cast']],
    ]);
    expect(markdown(input.scenes[0]!.mustHave?.blocks)).toMatch(/^- \[ \] Neri pronuncia/);
  });

  it('moves the parts a template sets, with no mark in the text', () => {
    const moved = withTemplate((t) => {
      t.sections.find((s) => s.role === 'clock')!.pdf = { column: 'side' };
      t.sections.find((s) => s.role === 'reminders')!.pdf = { column: 'main' };
      t.overview.column = 'main';
      t.sceneFields.find((f) => f.role === 'cast')!.column = 'main';
      t.sceneFields.find((f) => f.role === 'happens')!.column = 'side';
    });
    const input = moved(sabaoth());
    expect(columns(input)).toEqual({ main: ['revelations', 'reminders', 'truths'], side: ['clock'] });
    expect(input.scenes[0]!.main).toEqual(['cast', 'clues']);
    expect(input.scenes[0]!.side).toEqual(['mustHave', 'happens']);
  });

  it('lets a mark beat the template, and an unknown word leave the template\'s column', () => {
    const moved = withTemplate((t) => {
      t.sections.find((s) => s.role === 'clock')!.pdf = { column: 'side' };
    });
    expect(columns(moved(edited(/^## Orologio$/m, '## Orologio {principale}'))).main).toEqual(['clock', 'truths']);
    expect(columns(moved(edited(/^## Orologio$/m, '## Orologio {latterale}'))).side).toEqual([
      'reminders',
      'revelations',
      'clock',
    ]);
    expect(columns(layout(edited(/^## Orologio$/m, '## Orologio {latterale}'))).main).toEqual(['clock', 'truths']);
  });

  it('leaves a missing section, a section left out and a missing field out of both columns', () => {
    const missing = layout(edited(/^## Verità del mondo$[\s\S]*?(?=^## Inizio forte$)/m, ''));
    expect(columns(missing)).toEqual({ main: ['clock'], side: ['reminders', 'revelations'] });
    const leftOut = withTemplate((t) => {
      t.sections.find((s) => s.role === 'reminders')!.pdf = { print: false };
    });
    expect(columns(leftOut(sabaoth()))).toEqual({ main: ['clock', 'truths'], side: ['revelations'] });
    const noCast = layout(edited(/^\*\*Chi c'è\*\*$[\s\S]*?(?=^\*\*Indizi qui\*\*$)/m, ''));
    expect(noCast.scenes[0]!.side).toEqual(['mustHave']);
    expect(noCast.scenes[1]!.side).toEqual(['mustHave', 'cast']);
  });

  it('keeps the side column\'s order: «Da non perdere stasera» first, then the text', () => {
    const text = edited(/^## Orologio$/m, '## Orologio {laterale}').replace(
      /^## Verità del mondo$/m,
      '## Verità del mondo {laterale}',
    );
    expect(columns(layout(text))).toEqual({ main: [], side: ['reminders', 'revelations', 'clock', 'truths'] });
    // The reminders after the clock in the text still head the side column.
    const reordered = (() => {
      const doc = sabaoth();
      const reminders = /^## Da non perdere stasera$[\s\S]*?(?=^## Orologio$)/m.exec(doc)![0];
      return doc
        .replace(reminders, '')
        .replace(/^## Orologio$/m, '## Orologio {laterale}')
        .replace(/^## Inizio forte$/m, `${reminders}## Inizio forte`);
    })();
    expect(columns(layout(reordered)).side).toEqual(['reminders', 'revelations', 'clock']);
  });

  it('keeps the text\'s order in the main column', () => {
    const doc = sabaoth();
    const clock = /^## Orologio$[\s\S]*?(?=^## Verità del mondo$)/m.exec(doc)![0];
    const reordered = doc.replace(clock, '').replace(/^## Inizio forte$/m, `${clock}## Inizio forte`);
    expect(columns(layout(reordered)).main).toEqual(['truths', 'clock']);
  });

  it('prints no lone revelations label, the starting document\'s', () => {
    const text =
      "---\ntitolo: Nuova\n---\n\n## A colpo d'occhio\n\n**Rivelazioni** {laterale}\n\n## Da non perdere stasera {laterale}\n\n- [ ] Una cosa.\n";
    const input = layout(text);
    expect(input.night.revelations).toBeNull();
    expect(input.night.overview?.blocks).toEqual([]);
    expect(columns(input)).toEqual({ main: [], side: ['reminders'] });
    // A label followed by other text is an ordinary paragraph and prints.
    const prose = layout(text.replace('**Rivelazioni** {laterale}', '**Rivelazioni** da scrivere.'));
    expect(markdown(prose.night.overview?.blocks)).toBe('**Rivelazioni** da scrivere.');
  });

  it('never prints a revelations label\'s mark', () => {
    const head = "---\ntitolo: Nuova\n---\n\n## A colpo d'occhio\n\n";
    // A label over a list with no revelation ids prints as today, without its mark.
    const plain = layout(`${head}**Rivelazioni** {principale}\n\n- una cosa da scoprire\n`);
    expect(plain.night.revelations).toBeNull();
    expect(markdown(plain.night.overview?.blocks)).toBe('**Rivelazioni**\n\n- una cosa da scoprire');
    // A lone label before the real list does not print; nor does an unknown word.
    const twice = layout(
      `${head}**Rivelazioni** {latterale}\n\nIl lago tace.\n\n**Rivelazioni** {principale}\n\n- **R1.** Ottavio è vivo.\n`,
    );
    expect(markdown(twice.night.overview?.blocks)).toBe('Il lago tace.');
    expect(markdown(twice.night.revelations?.blocks)).toBe('- **R1.** Ottavio è vivo.');
    expect(JSON.stringify([plain, twice])).not.toMatch(/\{(laterale|principale|latterale)\}/);
  });
});

describe('the order of the pieces', () => {
  const body: Record<string, string> = {
    scenes: '### S1. Il porto\n\nTesto.\n\n### S2. Il faro\n\nTesto.',
    sheets: '### Capitano\n\n- **Tipo:** Minaccia',
  };
  const PREGENERATED = '\n\n### Pregenerati\n\n#### Ada\n\nTesto.';
  // A document with these role sections in this order, on a template that
  // lists them so. Any other name is a section without a role; «-role» is a
  // section the template leaves out.
  const inOrder = (names: string[], extra = '') => {
    const builtin = templates.avventura.sections;
    const sections = names.map((name) => {
      const found = builtin.find((s) => s.role === name.replace(/^-/, ''));
      if (!found) return { name, requirement: 'optional' as const };
      return { ...found, ...(name.startsWith('-') ? { pdf: { print: false } } : {}) };
    });
    const text = sections
      .map((s) => {
        const role = 'role' in s ? s.role! : '';
        return `## ${s.heading ?? s.name}\n\n${body[role] ?? 'Testo.'}${role === 'sheets' ? extra : ''}\n\n`;
      })
      .join('');
    return withTemplate((t) => {
      t.sections = sections;
    })(`---\ntitolo: Prova\n---\n\n${text}`);
  };
  const kinds = (input: LayoutInput) => input.pieces.map((p) => [p.kind, ...p.own.map((s) => s.title)].join(' + '));
  const mark = (input: LayoutInput, kind: string) => input.pieces.find((p) => p.kind === kind)!.mark;

  it('is the classic one for Sabaoth, the references as one part', () => {
    const input = layout(sabaoth());
    expect(kinds(input)).toEqual(['opening', 'night', 'start', 'scenes', 'page', 'clues', 'npcs', 'sheets', 'pregenerated', 'before']);
    expect(input.pieces.map((p) => p.part && [p.part.id, p.part.label, p.part.newPage])).toEqual([
      ['cover', 'Cover', false],
      ['night', 'Apertura', false],
      ['start', 'Inizio', true],
      null,
      ['references', 'Schede', true],
      null,
      null,
      null,
      ['pregenerated', 'Pregenerati', true],
      ['before', 'Prima della sessione', true],
    ]);
    // Only the opening and the references name the tab and the footer.
    expect(input.pieces.flatMap((p) => p.mark ?? [])).toEqual([
      { tab: 0, section: 'Apertura' },
      { tab: 6, section: 'Schede e riferimenti' },
    ]);
  });

  it('keeps the place of a missing night in the classic order only', () => {
    const night = inOrder(['synopsis', 'strongStart', 'scenes', 'npcs']).pieces[1]!;
    expect(night).toMatchObject({ kind: 'night', part: { id: 'night', label: 'Apertura', newPage: true }, mark: null });
    expect(kinds(inOrder(['synopsis', 'npcs', 'scenes', 'sheets']))).not.toContain('night');
  });

  it('puts the NPCs before the scenes, under the opening\'s tab', () => {
    const input = inOrder(['synopsis', 'npcs', 'strongStart', 'scenes', 'sheets']);
    expect(kinds(input)).toEqual(['opening', 'npcs', 'start', 'scenes', 'page', 'sheets']);
    expect(input.pieces[1]).toMatchObject({ part: { id: 'npcs', label: 'PNG', newPage: true }, mark: { tab: 0, section: 'PNG' } });
    expect(mark(input, 'start')).toEqual({ tab: 0, section: 'Inizio forte' });
    expect(input.tabs).toEqual(['Apertura', 'S1', 'S2', 'Schede']);
    expect(mark(input, 'page')).toEqual({ tab: 3, section: 'Schede e riferimenti' });
  });

  it('puts the sheets before the scenes, and their tab too', () => {
    const input = inOrder(['synopsis', 'sheets', 'scenes', 'npcs', 'rules']);
    expect(kinds(input)).toEqual(['opening', 'page', 'sheets', 'scenes', 'npcs', 'rules']);
    expect(input.tabs).toEqual(['Apertura', 'Schede', 'S1', 'S2']);
    expect(mark(input, 'page')!.tab).toBe(1);
    expect(input.scenes.map((s) => s.tab)).toEqual([2, 3]);
    // What follows the scenes is under the last one's tab.
    expect(mark(input, 'npcs')).toEqual({ tab: 3, section: 'PNG' });
    expect(mark(input, 'rules')).toEqual({ tab: 3, section: 'Regole della notte' });
  });

  it('marks the last of the references when no sheet prints', () => {
    const input = inOrder(['synopsis', 'npcs', 'scenes', 'clues']);
    expect(kinds(input)).toEqual(['opening', 'npcs', 'scenes', 'page', 'clues']);
    expect(input.tabs.at(-1)).toBe('Schede');
  });

  it('keeps a section without a role between the two pieces it stands between', () => {
    const input = inOrder(['synopsis', 'npcs', 'Rivelazioni', 'scenes', 'sheets']);
    expect(kinds(input)).toEqual(['opening', 'npcs + Rivelazioni', 'scenes', 'page', 'sheets']);
  });

  it('joins references with only a section without a role between them', () => {
    const input = inOrder(['synopsis', 'npcs', 'Voci', 'clues', 'scenes', 'sheets']);
    expect(kinds(input)).toEqual(['opening', 'npcs', 'clues + Voci', 'scenes', 'page', 'sheets']);
    expect(input.pieces[2]!.part).toBeNull();
  });

  it('starts a page after the pregenerated characters and after the preparation', () => {
    const input = inOrder(['synopsis', 'sheets', 'before', 'npcs', 'Voci', 'clues'], PREGENERATED);
    expect(kinds(input)).toEqual(['opening', 'page', 'sheets', 'pregenerated', 'before', 'npcs', 'clues + Voci']);
    expect(input.pieces.map((p) => p.part?.id ?? null)).toEqual(['cover', 'references', null, 'pregenerated', 'before', 'npcs', null]);
  });

  it('drops a piece left out, and joins the references around it', () => {
    const input = inOrder(['synopsis', 'npcs', '-rules', 'sheets', 'scenes']);
    expect(kinds(input)).toEqual(['opening', 'page', 'npcs', 'sheets', 'scenes']);
    // Its own sections still print where they stand.
    const own = inOrder(['synopsis', 'npcs', '-rules', 'Voci', 'sheets', 'scenes']);
    expect(kinds(own)).toEqual(['opening', 'npcs', 'page + Voci', 'page', 'sheets', 'scenes']);
  });

  it('gives no tab to a section after a preparation left out', () => {
    const input = inOrder(['synopsis', 'scenes', '-before', 'Voci']);
    expect(kinds(input)).toEqual(['opening', 'night', 'scenes', 'page + Voci']);
    expect(input.tabs).toEqual(['Apertura', 'S1', 'S2']);
  });

  it('keeps the opening first, and the night on an empty cover only when it follows it', () => {
    expect(kinds(inOrder(['npcs', 'synopsis', 'scenes']))).toEqual(['opening', 'page', 'npcs', 'scenes']);
    expect(inOrder(['overview', 'scenes']).pieces[1]!.part!.newPage).toBe(false);
    const after = inOrder(['npcs', 'overview', 'scenes', 'sheets']);
    expect(kinds(after)).toEqual(['opening', 'npcs', 'night', 'scenes', 'page', 'sheets']);
    expect(after.pieces[2]!.part!.newPage).toBe(true);
  });
});
