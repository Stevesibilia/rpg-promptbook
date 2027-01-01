import { defineTemplate, templates, type AdventureTemplate, type AdventureTemplateInput } from 'promptbook-format';
import own from '../../format/test/open-world.json?raw';

// The open-world Not the End template of the format tests, with the role
// challenges: what open-world.json sets, over the built-in adventure.
export function openWorldWith(change: (t: AdventureTemplateInput) => void = () => {}): AdventureTemplate {
  const input = structuredClone({
    ...templates.avventura,
    ...(JSON.parse(own) as Partial<AdventureTemplateInput>),
  }) as AdventureTemplateInput;
  change(input);
  return defineTemplate(input);
}

export const openWorld = openWorldWith();
