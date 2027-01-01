import type { AdventureTemplate } from 'promptbook-format';

// The challenge id prefix («S») of a template with a section for challenges;
// null without one, and then nothing in the editor speaks of challenges
// (challenge-pages design decision D9).
export const challengePrefix = (template: AdventureTemplate): string | null =>
  template.sections.some((s) => s.role === 'challenges') ? (template.ids.challenge ?? null) : null;
