import { readFileSync } from 'node:fs';
import {
  defineTemplate,
  parseAdventure,
  templates,
  type AdventureTemplate,
  type AdventureTemplateInput,
  type ParseResult,
} from '../src/index.js';

// «Open world di prova», the template the tests change freely: what
// open-world.json sets, over a copy of the built-in adventure. It is not the
// built-in «Open world Not the End», and has shapes that one lacks. The helpers
// of the other packages read the same file.
const own = JSON.parse(readFileSync(new URL('./open-world.json', import.meta.url), 'utf8')) as Partial<AdventureTemplateInput>;

export const openWorldInput = (): AdventureTemplateInput =>
  structuredClone({ ...templates.avventura, ...own }) as AdventureTemplateInput;

export function openWorldWith(change: (t: AdventureTemplateInput) => void): AdventureTemplate {
  const input = openWorldInput();
  change(input);
  return defineTemplate(input);
}

export const openWorld: AdventureTemplate = defineTemplate(openWorldInput());

export const acquaSale = readFileSync(new URL('../fixtures/l-acqua-sale.md', import.meta.url), 'utf8');

export const parseOpen = (text: string, template = openWorld): ParseResult => parseAdventure(text, { template });
