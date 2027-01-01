## MODIFIED Requirements

### Requirement: Image prompt rules follow the generation setting

The server SHALL give every account the same image prompt rules, whatever
its generation setting. `get_board` SHALL answer `imageRules` with the
style `generator` and the rules. The rules SHALL ask for natural prose in
English, quoted text for words in the image, exclusions as a sentence, and
no flags except a final `--ar` of 16:9, 3:2, 1:1 or 2:3. They SHALL NOT
name Midjourney and SHALL NOT say that the account generates on the board.

#### Scenario: Account that generates on the board

- **WHEN** an account whose OpenRouter key is saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules name `--ar 2:3`
  and do not name `--v 8.1`

#### Scenario: Account without a key

- **WHEN** an account with no key or token saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules are the same as
  for an account with a key

#### Scenario: No Midjourney in the rules

- **WHEN** any account calls `get_board`
- **THEN** the text of `imageRules.rules` does not contain «Midjourney»

### Requirement: Adding an image prompt

`add_image_prompt` SHALL need edit access, count as a write and store no
snapshot. It SHALL take a category (`scene`, `general`, `pc`, `npc` or
`handout`), a scene id for a scene prompt or a name for the others, and the
prompt, and append it to its scene or category, marked as Claude's and
dated now. It SHALL refuse the category `scene` on a campaign
(`not_an_adventure`) and a scene id with no appendix row (`unknown_scene`).
For every account, a prompt with flags other than `--ar` SHALL be written
with a warning that they are left out of what is sent. A prompt whose first
words are another prompt's SHALL be written with no warning.

#### Scenario: NPC added

- **WHEN** Claude calls `add_image_prompt` with the category `npc`, the name
  «Padre Anselmo» and a prompt
- **THEN** the board's NPCs tab shows his card «by Claude · just now» without
  a reload, and the answer holds the new prompt's id

#### Scenario: General image added

- **WHEN** Claude calls `add_image_prompt` with the category `general`, the
  name «Copertina» and a prompt
- **THEN** the board's General tab shows its card «by Claude · just now»

#### Scenario: General image on a campaign

- **WHEN** Claude calls `add_image_prompt` on the campaign «Kulthos» with
  the category `general`, the name «Copertina della campagna» and a prompt
- **THEN** the campaign's board shows its card on General «by Claude · just
  now» without a reload

#### Scenario: Scene prompt on a campaign

- **WHEN** Claude calls `add_image_prompt` on a campaign with the category
  `scene`
- **THEN** the tool answers `not_an_adventure` and nothing is written

#### Scenario: Second shot of a scene

- **WHEN** Claude calls `add_image_prompt` with the category `scene`, the
  scene S1, which has one prompt, and a prompt
- **THEN** S1 shows Prompt 1 and Prompt 2

#### Scenario: Same first words

- **WHEN** Claude adds the NPC Za' Nina with a prompt
  starting «portrait of an old Sicilian fisherwoman singing» while S4's
  prompt 2 starts the same
- **THEN** the prompt is written and the answer holds no warning

#### Scenario: Flags other than --ar

- **WHEN** an account, with or without a key saved, adds a prompt ending
  `--ar 2:3 --v 8.1`
- **THEN** the prompt is written and the answer warns «Flags other than --ar
  are left out of what is sent: --v 8.1. Say it in words instead.»

### Requirement: Changing or removing an image prompt

`update_image_prompt` and `remove_image_prompt` SHALL need edit access, count
as writes and store no snapshot. `update_image_prompt` SHALL take a prompt id
and a new text, a new name (not for a scene prompt), or both, and a new text
with flags other than `--ar` SHALL be written with the warning of
`add_image_prompt`, for every account.
`remove_image_prompt` SHALL take a prompt id, remove the prompt and send its
images to the Unmatched tray, deleting no file. An id that names no prompt
SHALL answer `unknown_prompt`.

#### Scenario: Prompt removed

- **WHEN** Claude calls `remove_image_prompt` on S1's prompt 2, which has four
  images
- **THEN** S1 keeps its other prompts, the four images wait in Unmatched, and
  the answer says 4 images moved to Unmatched

#### Scenario: New text with flags

- **WHEN** an account with no key saved changes a prompt's text to one ending
  `--ar 2:3 --v 8.1`
- **THEN** the text is written and the answer warns «Flags other than --ar are
  left out of what is sent: --v 8.1. Say it in words instead.»

#### Scenario: Read scope

- **WHEN** a client with a `read` grant calls `remove_image_prompt`
- **THEN** the call fails with `insufficient_scope` and the prompt stays

### Requirement: Board tool descriptions

The board tools' descriptions SHALL give the shared core of the image prompt
rules (English, most important first, concrete words, no quality tokens, one
idea per prompt) and SHALL say that the rest of the rules is read
from `get_board`'s `imageRules`, the same for every account. They SHALL
give the Suno rules: prompts in English with 4 to 7 style descriptors,
lyrics of meta tags ending `[End]`, instrumental unless asked; and a music
title unique in the project, scenes and General together, since it becomes
the download's filename that matches the track. The server instructions
SHALL name the five image categories, the General music prompts and the
tools that write them, say that image prompts follow the rules in
`imageRules`, and say that a campaign's board has no scenes: General, PCs,
NPCs and Handouts, and General music for the whole campaign.

#### Scenario: Rules in the description

- **WHEN** a client reads `add_image_prompt`'s description
- **THEN** it names `imageRules` and `get_board`, and no `--v`, and does not name
  Midjourney

#### Scenario: Music rules

- **WHEN** a client reads `set_scene_prompts`' or `add_music_prompt`'s
  description
- **THEN** it names `[End]` and that the title must be unique in the project

#### Scenario: Campaigns in the instructions

- **WHEN** a client reads the server instructions
- **THEN** they say that a campaign's board has no scenes and holds General,
  PCs, NPCs and Handouts and General music
