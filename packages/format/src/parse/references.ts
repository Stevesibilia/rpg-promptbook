import type { Model, Scene, Sheet } from '../model.js';
import { slug } from './source.js';

const norm = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

// The sheets a reference target can mean: by full title first, then by the
// part before the comma (its name or its id). One result is a resolution,
// none is unresolved, more than one is ambiguous.
export function findSheets(sheets: Sheet[], target: string): Sheet[] {
  const full = sheets.filter((s) => norm(s.title) === norm(target));
  if (full.length > 0) return full;
  const name = norm(target.split(',')[0]!);
  if (!name) return [];
  const id = slug(name);
  return sheets.filter((s) => norm(s.name) === name || (id !== '' && s.id === id));
}

// The ids of the challenges a target names: one id, or several separated by
// commas. Null unless every one names a challenge.
function findChallenges(challenges: Scene[], target: string): string[] | null {
  const ids = target.split(',').map((part) => challenges.find((c) => c.id !== null && norm(c.id) === norm(part))?.id ?? null);
  return ids.every((id) => id !== null) ? ids : null;
}

// Fills `sheet` on every reference that resolves to exactly one sheet, and
// `challenges` on those that match no sheet and name challenges, in scenes and
// in challenges.
export function resolveReferences(model: Model): void {
  for (const scene of [...model.scenes, ...model.challenges]) {
    for (const reference of scene.references) {
      const found = findSheets(model.sheets, reference.target);
      if (found.length === 1) reference.sheet = found[0]!.id;
      else delete reference.sheet;
      const challenges = found.length === 0 ? findChallenges(model.challenges, reference.target) : null;
      if (challenges) reference.challenges = challenges;
      else delete reference.challenges;
    }
  }
}
