import type { Problem } from '../model.js';
import { escapeRegExp } from '../parse/source.js';
import type { Check } from './index.js';
import { labelRun, runTogether } from './scenes.js';
import { missingSeverity, problem } from './util.js';

// Challenge ids, missing fields and read-alouds, labels run together, and the
// places «Dove» names. A label the template does not know is a field of the
// author's own, and no problem.
export const checkChallenges: Check = ({ model, template, source }) => {
  const out: Problem[] = [];
  const definitions = template.challengeFields ?? [];
  const run = labelRun(definitions);
  const where = definitions.find((f) => f.role === 'where')?.label;
  const placeId = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(template.ids.scene)}\\d+(?![\\p{L}\\p{N}])`, 'gu');
  const places = new Set(model.scenes.map((s) => s.id));
  const readAloud = template.callouts.find((c) => c.role === 'readAloud' && c.allowedIn.includes('challenge'));
  const seen = new Set<string>();

  for (const challenge of model.challenges) {
    const sceneId = challenge.id ?? undefined;
    const name = `Challenge ${challenge.id ?? `"${challenge.heading}"`}`;
    if (challenge.id !== null) {
      if (seen.has(challenge.id)) {
        out.push(
          problem('challenge.id.duplicate', 'error', `Challenge id ${challenge.id} is used twice.`, challenge.headingRange, {
            sceneId,
          }),
        );
      } else seen.add(challenge.id);
    }

    for (const definition of definitions) {
      const severity = missingSeverity(definition.requirement);
      if (severity && !challenge.fields.some((f) => f.label === definition.label)) {
        out.push(
          problem('challenge.field.missing', severity, `${name} has no "${definition.label}" field.`, challenge.headingRange, {
            sceneId,
          }),
        );
      }
    }

    if (readAloud && challenge.readAlouds.length === 0) {
      out.push(
        problem(
          'challenge.readaloud.missing',
          'warning',
          `${name} has no "${readAloud.label}" [!${readAloud.type}${readAloud.meta ? `|${readAloud.meta}` : ''}] box.`,
          challenge.headingRange,
          { sceneId },
        ),
      );
    }

    for (const field of challenge.fields) {
      const paragraphs = field.blocks.filter((b) => b.kind === 'paragraph');
      if (run) {
        out.push(...runTogether(source, field.labelRange.start.offset, `"${field.label}"`, run, sceneId));
        for (const { range } of paragraphs) {
          out.push(...runTogether(source, range.start.offset, `a paragraph of "${field.label}"`, run, sceneId));
        }
      }
      if (field.label !== where) continue;
      // The field's own text and its blocks, without the boxes between them.
      const text = field.text === '' ? -1 : source.text.indexOf(field.text, field.labelRange.end.offset);
      const parts = [
        ...(text === -1 ? [] : [{ from: text, text: field.text }]),
        ...field.blocks.map((b) => ({ from: b.range.start.offset, text: b.text })),
      ];
      const named = new Set<string>();
      for (const part of parts) {
        for (const match of part.text.matchAll(placeId)) {
          const id = match[0];
          if (places.has(id) || named.has(id)) continue;
          named.add(id);
          const from = part.from + match.index;
          out.push(
            problem(
              'challenge.where.unknown',
              'warning',
              `"${field.label}" of ${challenge.id ?? `"${challenge.heading}"`} names ${id}, which does not exist.`,
              source.range(from, from + id.length),
              { sceneId },
            ),
          );
        }
      }
    }
  }
  return out;
};
