import type { Settings } from 'promptbook-project';
import type { TemplateEntry } from '../templates/list.js';

// What the New project dialog shows, told apart from the dialog so that it
// does not depend on when the settings and the templates arrive.

// The System field (nte-builtin-templates design decision D6): what the user
// typed, an emptied field included; else the system of the template picked in
// the select; else the settings'; else the preselected template's. A picked
// template without a system leaves the settings' one.
export function systemShown({
  typed,
  template,
  picked,
  settings,
}: {
  // Null until the user types in the field.
  typed: string | null;
  // The template the select shows, and whether the user picked it there.
  template: Pick<TemplateEntry, 'system'>;
  picked: boolean;
  // Null until they are in.
  settings: Pick<Settings, 'system'> | null;
}): string {
  if (typed !== null) return typed;
  return (picked && template.system) || settings?.system || template.system;
}

// A template in the select. A built-in says so: an own template may have the
// same name.
export const templateOption = (t: Pick<TemplateEntry, 'name' | 'version' | 'builtin' | 'isDefault'>): string =>
  `${t.name}${t.builtin ? ' · built-in' : ''} · v${t.version}${t.isDefault ? ' (default)' : ''}`;
