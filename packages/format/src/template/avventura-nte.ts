import { avventura } from './avventura.js';
import { nteChallengeFields, openWorldNte } from './open-world-nte.js';
import { defineTemplate, type Place } from './schema.js';

// Template "Avventura Not the End", version 1: the chain of scenes (S1, S2…)
// of "Avventura", with challenges (SF1, SF2…) beside it and no clue table.
// The boxes are those of the open world, but for a read-aloud in every scene
// and challenge and more places for the side box.
export const avventuraNte = defineTemplate({
  id: 'avventura-nte',
  version: 1,
  name: 'Avventura Not the End',
  kind: 'adventure',
  system: 'Not the End',
  ids: { scene: 'S', revelation: 'R', clue: 'I', challenge: 'SF' },
  units: { scene: 'Scena', challenge: 'Sfida' },
  meta: avventura.meta,
  sections: [
    { name: 'La vicenda in breve', requirement: 'required', role: 'synopsis' },
    { name: 'Antefatto', requirement: 'optional', role: 'backstory' },
    { name: "A colpo d'occhio", requirement: 'recommended', role: 'overview' },
    { name: 'Da non perdere stasera', requirement: 'recommended', role: 'reminders' },
    { name: 'Orologio', requirement: 'required', role: 'clock' },
    { name: 'Verità del mondo', requirement: 'optional', role: 'truths' },
    { name: 'Inizio forte', requirement: 'required', role: 'strongStart' },
    { name: 'Mappa delle scene', requirement: 'recommended', role: 'sceneMap' },
    { name: 'Regole al tavolo', requirement: 'optional', role: 'rules' },
    { name: 'Scene', requirement: 'required', role: 'scenes' },
    { name: 'Sfide', requirement: 'recommended', role: 'challenges' },
    { name: 'PNG', requirement: 'required', role: 'npcs' },
    { name: 'Schede', requirement: 'optional', role: 'sheets' },
    { name: 'Prima della sessione', requirement: 'optional', role: 'before' },
    {
      name: 'Appendice',
      heading: 'Appendice: immagini e musica',
      requirement: 'required',
      role: 'appendix',
    },
  ],
  sceneFields: [
    { label: 'Luogo e momento', form: 'inline', requirement: 'required', climax: false, role: 'place' },
    { label: 'In gioco', form: 'inline', requirement: 'required', climax: false, role: 'inPlay' },
    { label: 'Obiettivo', form: 'inline', requirement: 'recommended', climax: false },
    { label: 'Da non perdere qui', form: 'block', requirement: 'required', climax: false, role: 'mustHave' },
    { label: 'Cosa succede da sé', form: 'block', requirement: 'required', climax: false, role: 'happens' },
    { label: "Chi c'è", form: 'block', requirement: 'optional', climax: false, role: 'cast' },
    { label: 'Indizi qui', form: 'block', requirement: 'optional', climax: false, role: 'clues' },
    { label: 'Sfide in scena', form: 'block', requirement: 'recommended', climax: false },
    { label: 'Difficoltà e pericolo delle prove', form: 'inline', requirement: 'optional', climax: false, role: 'tests' },
    { label: 'Complicazioni pronte', form: 'block', requirement: 'optional', climax: false },
    { label: 'Se deragliano', form: 'inline', requirement: 'required', climax: false, role: 'derail' },
    { label: 'Regole della situazione', form: 'block', requirement: 'optional', climax: true, role: 'situation' },
    { label: 'Cosa decide la fine', form: 'inline', requirement: 'optional', climax: true, role: 'decides' },
  ],
  challengeFields: nteChallengeFields,
  callouts: openWorldNte.callouts.map((callout) => {
    if (callout.role === 'readAloud') return { ...callout, perPlace: { min: 1, max: null } };
    if (callout.column === 'side') {
      return { ...callout, allowedIn: ['scene', 'challenge', 'overview', 'rules', 'anySection'] satisfies Place[] };
    }
    return callout;
  }),
  references: { marker: '→ Sfide:' },
  assets: avventura.assets,
  overview: avventura.overview,
  tables: openWorldNte.tables,
  sheets: avventura.sheets,
  appendix: avventura.appendix,
  limits: {
    synopsisWords: { min: 300, max: 600 },
    preambleWords: 700,
    reminders: 5,
    revelationClues: 1,
    revelationScenes: 1,
  },
  style: avventura.style,
});
