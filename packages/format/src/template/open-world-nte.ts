import { avventura } from './avventura.js';
import { defineTemplate, type AdventureTemplateInput } from './schema.js';

// Template "Open world Not the End", version 1: an adventure of places (L1,
// L2…) and challenges (S1, S2…), with no chain of scenes. What it shares with
// "Avventura" is read from there, since a built-in never changes in place.

// The fields of a challenge, the same in both templates for Not the End.
export const nteChallengeFields: NonNullable<AdventureTemplateInput['challengeFields']> = [
  { label: 'Dove', form: 'inline', requirement: 'required', role: 'where' },
  { label: 'Difficoltà e pericolo delle prove', form: 'block', requirement: 'recommended', role: 'tests' },
  { label: 'Possibili sventure', form: 'inline', requirement: 'optional' },
  { label: 'Possibili complicazioni', form: 'block', requirement: 'optional' },
  { label: 'Approfondimenti', form: 'block', requirement: 'optional' },
];

export const openWorldNte = defineTemplate({
  id: 'open-world-nte',
  version: 1,
  name: 'Open world Not the End',
  kind: 'adventure',
  system: 'Not the End',
  ids: { scene: 'L', revelation: 'R', clue: 'I', challenge: 'S' },
  units: { scene: 'Luogo', challenge: 'Sfida' },
  meta: avventura.meta,
  sections: [
    // The first three have no role: `synopsis` must be the document's first
    // section, and the cover prints the sections with a role before the others.
    // Without one a section starts a page, so these say that they do not.
    { name: "Voce d'apertura", requirement: 'optional', pdf: { newPage: false } },
    { name: "Dettagli dell'indagine", requirement: 'required', pdf: { newPage: false } },
    { name: 'Contesto', requirement: 'required', pdf: { newPage: false } },
    { name: 'PNG: moventi e scopi', requirement: 'required', role: 'npcs' },
    { name: 'Se nessuno interviene', requirement: 'recommended', role: 'clock' },
    { name: 'Rivelazioni e colpi di scena', requirement: 'recommended' },
    { name: 'Punti di partenza', requirement: 'recommended', role: 'strongStart' },
    { name: 'Regole al tavolo', requirement: 'optional', role: 'rules' },
    { name: 'Luoghi', requirement: 'required', role: 'scenes' },
    { name: 'Sfide', requirement: 'recommended', role: 'challenges' },
    { name: 'Come può finire', requirement: 'recommended' },
    { name: 'Tratti, risorse e nomi suggeriti', requirement: 'optional' },
    { name: 'Storico e inventato', requirement: 'optional' },
    { name: 'Schede', requirement: 'optional', role: 'sheets' },
    { name: 'Prima della sessione', requirement: 'optional', role: 'before' },
    {
      name: 'Appendice',
      heading: 'Appendice: immagini e musica',
      requirement: 'optional',
      role: 'appendix',
    },
  ],
  sceneFields: [
    { label: 'Che posto è', form: 'inline', requirement: 'required', climax: false, role: 'place' },
    { label: 'In gioco', form: 'inline', requirement: 'required', climax: false, role: 'inPlay' },
    { label: 'Da non perdere qui', form: 'block', requirement: 'optional', climax: false, role: 'mustHave' },
    { label: "Chi c'è", form: 'block', requirement: 'optional', climax: false, role: 'cast' },
    { label: 'Cosa si può scoprire', form: 'block', requirement: 'recommended', climax: false, role: 'clues' },
    { label: 'Come cambia nel tempo', form: 'block', requirement: 'optional', climax: false, role: 'happens' },
    { label: 'Difficoltà e pericolo delle prove', form: 'inline', requirement: 'optional', climax: false, role: 'tests' },
  ],
  challengeFields: nteChallengeFields,
  callouts: [
    {
      type: 'leggi',
      role: 'readAloud',
      column: 'main',
      label: 'Da leggere',
      title: 'none',
      allowedIn: ['scene', 'strongStart', 'challenge'],
      perPlace: { min: 0, max: null },
    },
    {
      type: 'documento',
      role: 'handout',
      column: 'main',
      label: 'Documento da consegnare',
      title: 'expected',
      allowedIn: ['scene', 'strongStart', 'challenge'],
      perPlace: { min: 0, max: null },
    },
    {
      type: 'riquadro',
      role: 'box',
      column: 'main',
      label: 'Riquadro',
      title: 'optional',
      allowedIn: ['scene', 'challenge', 'anySection'],
      perPlace: { min: 0, max: null },
    },
    {
      type: 'riquadro',
      meta: 'laterale',
      role: 'box',
      column: 'side',
      label: 'Riquadro laterale',
      title: 'optional',
      allowedIn: ['scene', 'challenge', 'anySection'],
      perPlace: { min: 0, max: null },
    },
  ],
  references: { marker: '→ Sfide:' },
  assets: avventura.assets,
  overview: avventura.overview,
  tables: {
    ...avventura.tables,
    reactions: { ...avventura.tables.reactions, requirement: 'optional' },
  },
  sheets: avventura.sheets,
  appendix: avventura.appendix,
  limits: {
    // Read by nothing here: no section has the role `synopsis`.
    synopsisWords: { min: 50, max: 600 },
    preambleWords: 3000,
    reminders: 5,
    revelationClues: 1,
    revelationScenes: 1,
  },
  style: avventura.style,
});
