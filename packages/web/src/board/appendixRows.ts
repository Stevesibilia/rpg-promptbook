import type { Model } from 'promptbook-format';

// What Add the appendix says it writes: a row per scene, then one per
// challenge, each id once.
type Units = Pick<Model, 'scenes' | 'challenges'>;

const idsOf = (units: Model['scenes']): string[] => [...new Set(units.flatMap((u) => (u.id ? [u.id] : [])))];

// «(S1 to S6)», «(S1)», or nothing without ids.
function range(ids: string[]): string {
  if (ids.length === 0) return '';
  return ids.length === 1 ? ` (${ids[0]})` : ` (${ids[0]} to ${ids.at(-1)})`;
}

// «one row per scene (L1 to L5) and one per challenge (S1 to S3)».
export function rowsToAdd({ scenes, challenges }: Units): string {
  const own = idsOf(challenges);
  return `one row per scene${range(idsOf(scenes))}${own.length > 0 ? ` and one per challenge${range(own)}` : ''}`;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// «5 scenes and 3 challenges»; the scenes alone without challenges.
export function addedRows({ scenes, challenges }: Units): string {
  const own = idsOf(challenges).length;
  return `${count(idsOf(scenes).length, 'scene')}${own > 0 ? ` and ${count(own, 'challenge')}` : ''}`;
}
