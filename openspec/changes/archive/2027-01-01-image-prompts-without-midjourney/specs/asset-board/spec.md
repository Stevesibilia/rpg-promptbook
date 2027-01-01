## MODIFIED Requirements

### Requirement: Board wording follows the generation setting

The board SHALL use the image wording for every account, whatever its
generation setting. The image wording SHALL be: the section label «Images»;
the editors' labels «Image prompt for <label>»; the placeholder «An image
prompt for <scene>…»; «No image prompt yet. Ask Claude, or write one.»; the
PCs, NPCs and Handouts tabs ending «a name, then an image prompt.»; the Add
toast «Added <label>.» with nothing after; and the Claude card naming
«image prompts». The board SHALL NOT show the word «Midjourney» outside the
help on how dropped files find their prompt and the reason an unmatched file
shows.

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

### Requirement: The halves of a row

Each scene row SHALL have an «Images» half and a «Music · Suno»
half. The image half SHALL show the scene's `visual:` line read-only (or
«empty») with «Edit in the document», the count of its image prompts and of
those chosen («3 prompts · 1 chosen»), then one block per image prompt in
order, «Prompt 1», «Prompt 2»…, each with its status, its prompt, author and
age, Copy, Edit, Generate, a Remove button and its images, and under them
«Add image prompt». The music half SHALL stay as it is: the `mood:` line, one
Suno prompt, its tracks.

#### Scenario: Source line

- **WHEN** S2's appendix row has a `visual:` line and no `mood:` line
- **THEN** the image half shows the `visual:` text and the music half shows
  «mood: empty», each with «Edit in the document»

#### Scenario: Three prompts in a scene

- **WHEN** S1 has three image prompts, the first with a chosen image, the
  second with four images and the third with none
- **THEN** S1's image half reads «3 prompts · 1 chosen» and shows Prompt 1
  Chosen, Prompt 2 Received and Prompt 3 Wanted

### Requirement: Prompts with Copy

Every image prompt, in every category, SHALL show its text with
one Copy button. The music half SHALL show Title (with «The download's
filename. Used to match tracks.»), Style and Lyrics, each with its Copy
button, and the line «Instrumental: ON · Weirdness: low · Style Influence:
strong». Copy SHALL put the text on the clipboard and read «Copied» for a
moment.

#### Scenario: Copy the style

- **WHEN** the user presses Copy beside S3's Style
- **THEN** the clipboard holds the style text and the button reads «Copied»

#### Scenario: Copy an NPC's prompt

- **WHEN** the user presses Copy on Padre Anselmo's card
- **THEN** the clipboard holds his image prompt and the button reads
  «Copied»

### Requirement: Prompts come from Claude

The board SHALL show, while no image prompt in any category has text, no
scene has a music title and no General music prompt exists, the card
«Prompts come from Claude» on every tab, with the request, its Copy button
and the hint naming Settings → Connected apps. On an adventure or one-shot
it SHALL say that Claude writes image prompts for the scenes, the PCs,
the NPCs and the handouts, one Suno prompt per scene, and General images
and music for the whole adventure, with the request «Write the image and
music prompts for the board of «<project title>», with portraits of the PCs
and NPCs, the handouts, and general images and music». A scene with no
image prompt SHALL say «No image prompts yet. Ask Claude, or write one.»
with «Add image prompt»; a scene with no music prompt SHALL say «No Suno
prompt yet. Ask Claude, or write one.» with «Write by hand».

#### Scenario: New board

- **WHEN** the user opens the board of a project whose appendix has rows and
  no prompts
- **THEN** the Claude card shows with the project's title in the request

#### Scenario: Only General music

- **WHEN** the project's only prompt is the General music prompt «Tema di
  Sabaoth»
- **THEN** the Claude card does not show

#### Scenario: Campaign card

- **WHEN** the user opens the board of the campaign «Kulthos» with no
  prompt
- **THEN** the card says «Claude reads the campaign and writes General
  images and music for it, like a cover and a main theme, and image
  prompts for the PCs, the NPCs and the handouts. Ask in a chat on
  claude.ai:» with the request «Write the image and music prompts for the
  board of «Kulthos»: general images and music, portraits of the PCs and
  NPCs, and the handouts»

### Requirement: Image categories

The board SHALL hold any number of image prompts in five categories shown as
tabs «Scenes», «General», «PCs», «NPCs» and «Handouts», in that order; a
campaign SHALL show only the last four. Each tab SHALL show its number of
prompts (on General, image and music prompts together) and a second line:
«none yet», «N wanted», «N received» or «all chosen». The active tab SHALL
be kept in the address. Only Scene prompts SHALL be tied to a scene;
General, PCs, NPCs and Handouts SHALL be project-wide, each item a name and
an image prompt. Music SHALL be one Suno prompt per scene, plus any
number of General music prompts.

#### Scenario: Tab counts

- **WHEN** the project has four PCs, two of them without images
- **THEN** the PCs tab reads «PCs 4» with «2 wanted»

#### Scenario: General tab count

- **WHEN** General holds three images and three music prompts, two of the
  six without files
- **THEN** the General tab reads «General 6» with «2 wanted»

#### Scenario: Tab kept on reload

- **WHEN** the user opens General and reloads the page
- **THEN** the board opens on General

### Requirement: Several image prompts per scene

«Add image prompt» SHALL open a new block «New prompt» in the scene's stack
with a text area, the hint «Its first words are how its images find it.»,
Cancel and Add; Add SHALL append the prompt to the scene as the user's and
toast «Added S1 · prompt 3.»; nothing SHALL be
written before Add, and an empty prompt SHALL be refused with «Write the
prompt first: its first words are how its images find it.».

#### Scenario: Add a second shot

- **WHEN** the user presses Add image prompt under S2's prompt 1, writes a
  prompt and presses Add
- **THEN** S2 shows Prompt 1 and Prompt 2, the second Wanted

### Requirement: PCs, NPCs and Handouts

The PCs, NPCs and Handouts tabs SHALL show one card per item with its name,
status, prompt and images, a last card «Add PC», «Add NPC» or «Add handout»
opening a card with Name and Prompt, Cancel and Add, and the hint «NPCs
belong to the whole adventure, not to a scene.» (PCs, Handouts). A tab with
no items SHALL show «No PCs yet» («No NPCs yet», «No handouts yet»), what
the category is for, its Add button, and the hint that Claude can write them
too.

#### Scenario: Add an NPC

- **WHEN** on an empty NPCs tab the user presses Add NPC, names it «Padre
  Anselmo», writes a prompt and presses Add
- **THEN** the NPCs tab shows his card, Wanted, and the toast says «Added NPC
  · Padre Anselmo.»

### Requirement: General tab

The board SHALL have a tab «General», after Scenes on an adventure and
first on a campaign, holding images and music that belong to the whole
project and to no scene. It SHALL show a section «Images» with
«N images · M chosen», one card per General image prompt (a name and an
image prompt, as a PC's card) and the add card «Add image»; then a
section «Music · Suno» with «N music prompts · M chosen», one card per
General music prompt and the add card «Add music prompt»; then the hint
«General images and music belong to the whole adventure, not to a scene.
Their files find them by filename, like the others.» («the whole campaign»
on a campaign). With no General item it SHALL show «Nothing general yet»,
what General is for, «Add image», «Add music prompt» and the hint that
Claude can write them too. «Add image» SHALL work as «Add NPC», toasting
«Added General · <name>.»; an empty name SHALL
become «New image».

#### Scenario: General tab

- **WHEN** the project has three General images, one with a chosen image,
  and three General music prompts, one with a chosen track, and the user
  opens General
- **THEN** the tab shows the Images section «3 images · 1 chosen» with three
  cards and «Add image», and the Music section «3 music prompts · 1 chosen»
  with three cards and «Add music prompt»

#### Scenario: Empty General tab

- **WHEN** the project has no General item and the user opens General
- **THEN** the tab says «Nothing general yet» with «Add image» and «Add
  music prompt»

#### Scenario: Add a General image

- **WHEN** the user presses Add image, names it «Messina dopo il terremoto»,
  writes a prompt and presses Add
- **THEN** its card shows Wanted and the toast says «Added General · Messina
  dopo il terremoto.»

#### Scenario: Empty General tab on a campaign

- **WHEN** the campaign «Kulthos» has no General item and the user opens
  General
- **THEN** the tab says «Images and music for the whole campaign, not tied
  to a scene: establishing shots, a cover, a main theme, ambience, combat
  music.» and «Claude can write them too: ask for "the general images and
  music of «Kulthos»".»
