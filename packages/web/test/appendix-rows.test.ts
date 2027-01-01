import { parseAdventure, templates, type Model } from 'promptbook-format';
import { describe, expect, it } from 'vitest';
import { addedRows, rowsToAdd } from '../src/board/appendixRows.js';

const { scenes } = parseAdventure('## Scene\n\n### S1. A\n\n### S2. B\n\n### S2. C\n\n### D\n', {
  template: templates.avventura,
}).model;
const challenge = (id: string): Model['challenges'][number] => ({ ...scenes[0]!, id });

describe('what Add the appendix says', () => {
  it('counts the scenes alone without challenges', () => {
    expect(rowsToAdd({ scenes, challenges: [] })).toBe('one row per scene (S1 to S2)');
    expect(addedRows({ scenes, challenges: [] })).toBe('2 scenes');
    expect([rowsToAdd({ scenes: [], challenges: [] }), addedRows({ scenes: [], challenges: [] })]).toEqual(['one row per scene', '0 scenes']);
  });

  it('counts both, each id once', () => {
    const challenges = ['C1', 'C2', 'C3', 'C3'].map(challenge);
    expect(rowsToAdd({ scenes, challenges })).toBe('one row per scene (S1 to S2) and one per challenge (C1 to C3)');
    expect(addedRows({ scenes, challenges })).toBe('2 scenes and 3 challenges');
    expect(addedRows({ scenes: scenes.slice(0, 1), challenges: [challenge('C1')] })).toBe('1 scene and 1 challenge');
  });
});
