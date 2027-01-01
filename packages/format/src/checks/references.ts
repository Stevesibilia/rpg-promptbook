import type { Problem } from '../model.js';
import { findSheets } from '../parse/references.js';
import type { Check } from './index.js';
import { problem } from './util.js';

// "→ Schede:" targets that match no sheet and no challenge, or several sheets,
// and sheets with a kind cited in a scene without being listed among its cast.
// A challenge has no cast and no threat boxes, so it is not warned about. The
// parser has already put what it resolves to on each reference.
export const checkReferences: Check = ({ model, template }) => {
  const out: Problem[] = [];
  const cast = template.sceneFields.find((f) => f.role === 'cast')?.label;
  const withKind = new Set(model.sheets.filter((s) => s.kind).map((s) => s.id));

  const nothing = template.ids.challenge === undefined ? 'No sheet matches' : 'No sheet and no challenge matches';

  for (const scene of [...model.scenes, ...model.challenges]) {
    const isChallenge = model.challenges.includes(scene);
    const sceneId = scene.id ?? undefined;
    const inCast = new Set(scene.references.filter((r) => r.sheet && r.field === cast).map((r) => r.sheet!));
    const warned = new Set<string>();
    for (const reference of scene.references) {
      if (reference.challenges) continue;
      if (!reference.sheet) {
        const found = findSheets(model.sheets, reference.target);
        out.push(
          found.length === 0
            ? problem('ref.unresolved', 'error', `${nothing} "${reference.target}".`, reference.range, { sceneId })
            : problem(
                'ref.ambiguous',
                'error',
                `"${reference.target}" matches ${found.length} sheets: ${found.map((s) => `"${s.title}"`).join(', ')}.`,
                reference.range,
                { sceneId },
              ),
        );
      } else if (!isChallenge && withKind.has(reference.sheet) && !inCast.has(reference.sheet) && !warned.has(reference.sheet)) {
        warned.add(reference.sheet);
        const sheet = model.sheets.find((s) => s.id === reference.sheet)!;
        out.push(
          problem(
            'ref.threat.outside',
            'warning',
            `"${sheet.name}" is a sheet with a kind (${sheet.kind!.kind}) but is not listed under "${cast ?? 'the cast'}" in ${scene.id ?? 'this scene'}, so it gets no threat box.`,
            reference.range,
            { sceneId },
          ),
        );
      }
    }
  }
  return out;
};
