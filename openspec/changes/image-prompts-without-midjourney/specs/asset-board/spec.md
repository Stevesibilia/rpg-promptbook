## MODIFIED Requirements

### Requirement: Board wording follows the generation setting

The board SHALL use the image wording for every account, whatever its
generation setting. The image wording SHALL be: the section label «Images»;
the editors' labels «Image prompt for <label>»; the placeholder «An image
prompt for <scene>…»; «No image prompt yet. Ask Claude, or write one.»; the
PCs, NPCs and Handouts tabs ending «a name, then an image prompt.»; the Add
toast «Added <label>.» with nothing after; and the Claude card naming
«image prompts». The board SHALL NOT show the word «Midjourney» outside the
help on how dropped files find their prompt.

#### Scenario: Account with a key

- **WHEN** a user whose OpenRouter key is saved opens a board and adds the
  NPC «Padre Anselmo»
- **THEN** the scene rows' image half is labelled «Images», the Add editor
  is labelled «Image prompt for the new NPC», and the toast reads «Added
  NPC · Padre Anselmo.»

#### Scenario: Account without a key

- **WHEN** a user with no key or token saved opens a board and adds the NPC
  «Padre Anselmo»
- **THEN** the scene rows' image half is labelled «Images» and the toast
  reads «Added NPC · Padre Anselmo.»
