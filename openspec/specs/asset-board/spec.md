# asset-board Specification

## Purpose

TBD - created by archiving change asset-board. Update Purpose after archive.

## Requirements

### Requirement: Board view

The rail's Images and music entry SHALL open `/projects/<id>/board` for an
adventure, a one-shot or a campaign, following
[docs/mockups/board.html](../../../docs/mockups/board.html): the heading
«Images and music», the lead (for an adventure or one-shot «Images and
music for each scene and for the whole adventure, with PCs, NPCs and
handouts. For the table and the CueBard export.»; for a campaign see
Campaign board), «How matching works», «Export for CueBard…» and «Add
files…», then the category tabs. The Scenes tab SHALL show one row per
`### S…` of the appendix, in its order.

#### Scenario: Rows from the appendix

- **WHEN** the user opens the board of «L'Ancora di Sabaoth», whose appendix
  has rows S1 to S6
- **THEN** the Scenes tab shows six rows, each with its id and title and
  «Open the scene in the document»

#### Scenario: Rows follow the document

- **WHEN** the user renames S4's appendix row in the Document view and opens
  the board
- **THEN** the S4 row shows the new title and keeps its prompts and files

#### Scenario: Export from the board

- **WHEN** the user clicks «Export for CueBard…» in the board's header
- **THEN** the dialog «Export for CueBard» opens with the summary of the
  pack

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

### Requirement: Status per half

Each image prompt SHALL have a status derived from its images and never
stored: Wanted (no image), Received (images, none chosen) or Chosen; each
scene's music and each General music prompt SHALL have the same status from
its tracks. The summary line and the filters All, Wanted, Received and
Chosen SHALL work inside the active tab: on Scenes the summary SHALL count
the scenes, the image prompts by status and the music by status, and a
filter SHALL keep the rows with at least one image prompt or the music in
that state, dimming the rest; on General the summary SHALL count the images
by status and the music by status, and a filter SHALL keep the cards of
either section in that state; on PCs, NPCs and Handouts the summary SHALL
count that tab's prompts by status and a filter SHALL keep the cards in
that state.

#### Scenario: Filter Wanted

- **WHEN** S4 has a prompt with images, a prompt with none, and tracks, and
  the user picks Wanted
- **THEN** S4 shows with its first prompt and its music half dimmed

#### Scenario: Summary

- **WHEN** six scenes hold eight image prompts, three with a chosen image,
  four with images and one with none
- **THEN** the Scenes summary reads «6 scenes · 8 image prompts: 3 chosen, 4
  received, 1 wanted · music …»

#### Scenario: Summary on General

- **WHEN** General holds three images (one chosen, one received, one wanted)
  and three music prompts (one chosen, one received, one wanted)
- **THEN** the summary reads «3 images: 1 chosen, 1 received, 1 wanted · 3
  music: 1 chosen, 1 received, 1 wanted» and the filter Wanted shows 2

#### Scenario: Summary on NPCs

- **WHEN** of six NPCs one has a chosen image, two have images and three have
  none, and the user opens NPCs
- **THEN** the summary reads «6 NPCs · 1 chosen, 2 received, 3 wanted»

#### Scenario: Filter with nothing in it

- **WHEN** no handout is wanted and the user picks Wanted on Handouts
- **THEN** the tab says «No Handouts are wanted.» with «Show all»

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

### Requirement: Edit a prompt by hand

Edit SHALL open the prompt in place: a text area for an image prompt, with
Name above it for a General image, a PC, an NPC or a handout, and the hint
«Claude can rewrite it later.»; or Title, Style and Lyrics with «Suno names
the download after the title.» for a scene's music or a General music
prompt; then Cancel and Save. Save SHALL overwrite the prompt as the
user's, dated now, and toast «Saved.». Saving an empty image prompt SHALL be
refused with «Write the prompt first: its first words are how its images find
it.»; saving a General music prompt with an empty title SHALL be refused
with «Write the title first: it is how its tracks find it.»; an empty name
SHALL become «New image», «New PC», «New NPC» or «New Handout». Prompts
SHALL NOT be versioned.

#### Scenario: Save

- **WHEN** the user edits S2's prompt 1 and presses Save
- **THEN** the block shows the new prompt «edited by you · just now» and the
  toast says «Saved.»

#### Scenario: Cancel

- **WHEN** the user changes S2's style and presses Cancel
- **THEN** the style is unchanged and nothing is written

#### Scenario: Rename an NPC

- **WHEN** the user edits Turi's card, changes the name to «Turi Lo Presti»
  and presses Save
- **THEN** the card is titled «Turi Lo Presti» and keeps its prompt and
  images

#### Scenario: Retitle a General music prompt

- **WHEN** the user edits «Tra le macerie», changes the title to «Tra le
  rovine» and presses Save
- **THEN** the card is titled «Tra le rovine», keeps its tracks, and the
  toast says «Saved.»

### Requirement: No appendix

When the document has no appendix, or one with no rows, the Scenes tab SHALL
show «No scenes for the board yet» with the example appendix, «Add the
appendix» and «Open the document». Add the appendix SHALL write `## Appendice:
immagini e musica` (or use the one there) and one row per scene with empty
`visual:` and `mood:` lines, and toast «Appendix added with N scenes. Fill in
visual: and mood:, or ask Claude.». The PCs, NPCs and Handouts tabs, «Add
files…», «How matching works» and dropping files SHALL work without an
appendix.

#### Scenario: Add the appendix

- **WHEN** a one-shot with six scenes and no appendix opens the board and the
  user presses Add the appendix
- **THEN** the document ends with the appendix heading and rows S1 to S6, and
  the Scenes tab shows six rows with «visual: empty»

#### Scenario: NPCs without an appendix

- **WHEN** a document has no appendix and the user adds the NPC «Padre
  Anselmo» and drops four images named after his prompt
- **THEN** the NPCs tab shows his card with the four images

### Requirement: Adding files

Files dropped anywhere on the board, or picked with Add files…, SHALL be
added to the project. While files are dragged over the board an overlay SHALL
say «Drop images and tracks», «They find their prompt by filename, in any
category.», «Files that match no prompt, or more than one, wait in
Unmatched.» and the count of images and tracks. Only PNG, JPEG and WebP
images and MP3, M4A, AAC, WAV, Ogg and FLAC tracks SHALL be taken.

#### Scenario: Drop a batch

- **WHEN** the user drags 18 files, 14 images and 4 tracks, over the board
- **THEN** the overlay reads «18 files · 14 images, 4 tracks»

### Requirement: Midjourney images find their prompt

An image named `<user>_<words>_<job uuid>[_<n>].<png|jpg|jpeg|webp>` SHALL go
to the image prompt, in any category, whose text starts with those words,
compared without case, accents, spaces or punctuation. Scene prompts whose
scene has no appendix row and prompts with no text SHALL NOT be matched. With
no such prompt it SHALL go to the Unmatched tray saying «No prompt starts
with "<first words>".»; with two or more it SHALL go to the tray marked
«matches N prompts» with those prompts named.

#### Scenario: Four images to one scene

- **WHEN** the user drops the four files
  `steve_ruined_doctors_office_in_1908_Messina_anatomical_<uuid>_0.png` to
  `…_3.png` and S2's prompt 1 starts «ruined doctor's office in 1908 Messina,
  anatomical…»
- **THEN** the four images are in S2's prompt 1, matched by the prompt's
  first words

#### Scenario: An NPC portrait

- **WHEN** the user drops `steve_portrait_of_an_old_Sicilian_priest_<uuid>_0.png`
  and the NPC Padre Anselmo's prompt starts «portrait of an old Sicilian
  priest in a torn cassock»
- **THEN** the image is on Padre Anselmo's card

#### Scenario: Two prompts start alike

- **WHEN** S4's prompt 2 and the NPC Za' Nina's prompt both start «portrait
  of an old Sicilian fisherwoman singing» and an image with those words is
  dropped
- **THEN** it waits in Unmatched with «matches 2 prompts» and «S4 · prompt 2
  and NPC · Za' Nina. Pick one.»

#### Scenario: Prompt changed in Midjourney

- **WHEN** an image's words start no prompt
- **THEN** it waits in Unmatched with «No prompt starts with "a vast
  cathedral nave flooded".»

### Requirement: Suno tracks find their scene

A track SHALL go to the scene, or to the General music prompt, whose music
title equals its file name without the extension and a trailing « (n)»,
compared without case, accents, spaces or punctuation; otherwise it SHALL
wait in Unmatched with «No track title "<name>".». A title held by two or
more scenes or General music prompts SHALL show the warning «Title used
twice» on each of them, and its tracks SHALL wait in Unmatched with
«Several music prompts have the track title "<title>".».

#### Scenario: Second take

- **WHEN** the user drops `dominus deus sabaoth (1).mp3` and S5's title is
  «Dominus Deus Sabaoth»
- **THEN** the track is in S5 as a second take

#### Scenario: A General track

- **WHEN** the user drops `tra le macerie.mp3` and the General music prompt
  «Tra le macerie» exists
- **THEN** the track is on that card as its first take

#### Scenario: Same title twice

- **WHEN** S3 and S4 both have the title «Ordini del Re»
- **THEN** both rows warn that the title is used twice, and a track named
  `ordini del re.mp3` waits in Unmatched

#### Scenario: Same title in a scene and in General

- **WHEN** S1's title and a General music prompt's title are both «Cinque e
  venti»
- **THEN** S1's row and the General card warn that the title is used twice,
  and `cinque e venti.mp3` waits in Unmatched

### Requirement: Files already in the project

A file whose content is already in the project SHALL be skipped and counted
as already here; the file on the user's disk SHALL never be touched.

#### Scenario: Same batch twice

- **WHEN** the user drops the same 14 files a second time
- **THEN** nothing is added and the result line says the 14 are already here

### Requirement: Result of a drop

After a drop the board SHALL show the line «N files added: M matched, K to
assign.» followed by the files per scene («S3: 4 images, 2 tracks») and per
General item, PC, NPC or handout («NPCs · Padre Anselmo: 4 images»,
«General · Tra le macerie: 1 track»), each a link to its tab, and «New files
are marked.», with a button to dismiss it; the new files SHALL carry the
mark «new» until the next drop or until the board is left, and a tab
holding a new file SHALL show a dot.

#### Scenario: Batch result

- **WHEN** 18 files are dropped and 15 match S3, S5 and Padre Anselmo
- **THEN** the line reads «18 files added: 15 matched, 3 to assign.» with the
  counts for S3, S5 and «NPCs · Padre Anselmo», the 15 files are marked new,
  and the Scenes and NPCs tabs show a dot

#### Scenario: A General track in the batch

- **WHEN** a drop holds `tra le macerie (1).mp3` and «Tra le macerie» is a
  General music prompt
- **THEN** the line names «General · Tra le macerie: 1 track» and the
  General tab shows a dot

### Requirement: Unmatched tray

The tray «Unmatched» SHALL hold files with no prompt or scene, files whose
prompt was removed, and files of a scene with no appendix row, pinned
above the tab's content on every tab, with «N files», «Their names match no
prompt or track title, or more than one prompt.», «Match again» and «How
matching works». Each file SHALL show its name, its kind and the reason
(«Its prompt was removed.» for a removed prompt's image or a removed General
music prompt's track), «Assign to prompt…» for an image (every prompt
grouped by Scenes, General, PCs, NPCs and Handouts; for an image matching
several prompts, those first under «Its name matches») or «Assign to scene
or music…» for a track (the scenes, then the General music prompts), and
Remove. Match again SHALL assign each tray file that now matches exactly one
prompt, scene or General music prompt.

#### Scenario: Assign by hand

- **WHEN** the user assigns an unmatched image to the NPC Padre Anselmo
- **THEN** it leaves the tray, shows on his card marked new, and the toast
  says «Assigned to NPCs · Padre Anselmo.»

#### Scenario: Assign a track to General music

- **WHEN** the user assigns the unmatched track `untitled track.mp3` to the
  General music prompt «La scossa»
- **THEN** it leaves the tray, shows on that card marked new, and the toast
  says «Assigned to General · La scossa.»

#### Scenario: Assign an ambiguous image

- **WHEN** the user opens «Assign to prompt…» on an image marked «matches 2
  prompts» and picks «NPCs · Za' Nina» from «Its name matches»
- **THEN** it leaves the tray, shows on Za' Nina's card marked new, and the
  toast says «Assigned to NPCs · Za' Nina.»

#### Scenario: Scene dropped from the appendix

- **WHEN** S6's appendix row is deleted while S6 has a prompt with four
  images and two tracks
- **THEN** the six files wait in Unmatched with «Scene S6 is not in the
  appendix.» and S6's prompts are kept, not shown, until the row returns

### Requirement: How matching works

«How matching works», in the header and in the tray, SHALL open the popover
«How files find their prompt» with the Midjourney rule, the Suno rule,
«Two matches» and «Other files» as in the mockup, the examples built from
the project's own first scene prompt, first General, PC, NPC or handout
prompt, first scene music title and first General music title when it has
them. On an adventure or one-shot the rules SHALL name Scenes, General,
PCs, NPCs and Handouts and the track title of a scene or of a General music
prompt; on a campaign they SHALL name only General, PCs, NPCs and Handouts
and the track title of a General music prompt.

#### Scenario: Help from the tray

- **WHEN** the user presses How matching works in the Unmatched tray
- **THEN** the popover opens at the top of the board

#### Scenario: General example

- **WHEN** the project has the General music prompt «Tema di Sabaoth» and
  the user opens the popover
- **THEN** the Suno rule shows `tema di sabaoth.mp3` going to «General ·
  Tema di Sabaoth»

#### Scenario: Help on a campaign

- **WHEN** the user opens the popover on a campaign
- **THEN** the Midjourney rule reads «…in any category: General, PCs, NPCs
  or Handouts.», the Suno rule «The filename is the track title of a
  General music prompt. A second take gets "(1)".», and no example names a
  scene

### Requirement: Choosing a file

Each image SHALL have a round badge that chooses it for its prompt or, when
chosen, unchooses it; each track SHALL have Choose, or «✓ Chosen» to
unchoose. One image per image prompt and one track per scene or General
music prompt at most SHALL be chosen, and the prompt's other images SHALL
dim.

#### Scenario: Choose an image

- **WHEN** the user presses the badge of the second image of S3's prompt 1
- **THEN** that prompt's status is Chosen and its other three images dim,
  and S3's other prompts are unchanged

#### Scenario: Choose a General track

- **WHEN** the user presses Choose on the second take of «Tema di Sabaoth»
- **THEN** that card's status is Chosen and its first take reads Choose

### Requirement: Image viewer

Opening an image SHALL show the viewer: the image in its own shape, «2 of 4»
with previous and next (also ← and →) through its prompt's images, the scene
and title or the category and name, the file name, Prompt, Size, Dimensions,
Matched by, Added, Status («Chosen for this prompt», «Another image is
chosen», «None chosen yet»), the strip of the prompt's images, «Choose for
this prompt» (or «✓ Chosen · click to unchoose»), «Move to another prompt…»
with every other prompt grouped by category, and Remove. Esc SHALL close it.
For a generated image, Matched by SHALL give way to Source «Generated», Model
with the model's full name, and Cost in dollars with three decimals, or
«unknown» when OpenRouter reported none.

#### Scenario: Move

- **WHEN** the user moves the second image of S3's prompt 1 to the NPC Turi
  from the viewer
- **THEN** it shows on Turi's card and the toast says «Moved to NPC · Turi.»

#### Scenario: A generated image

- **WHEN** the user opens an image of S1's prompt 2 generated with GPT Image
  2.6 Sunburst at a cost of $0.033
- **THEN** the viewer shows Source «Generated», Model «GPT Image 2.6
  Sunburst» and Cost «$0.033», and no Matched by

### Requirement: Removing a file

Remove SHALL ask «Remove this image?», «Image 2 leaves S3 · <title> · prompt
1.» (for a PC, NPC or handout «Image 2 leaves NPC · <name>.»; for a track
«Remove this track?», «Take 2 leaves S3 · <title>.») with «The file in your
Downloads folder is not touched.», then take the file off the project (a
chosen one leaves its prompt or scene unchosen) and toast «Image removed.»
(or «Track removed.»); from the tray it SHALL remove at once and toast
«Removed <name>.».

#### Scenario: Remove the chosen image

- **WHEN** the user removes the chosen image of S1's prompt 1 and confirms
- **THEN** that prompt's status is Received and the toast says Image
  removed.

#### Scenario: Remove a track

- **WHEN** the user removes S1's second take from its menu and confirms
- **THEN** S1 lists one take and the toast says Track removed.

### Requirement: Tracks

Each track SHALL show Play (Pause while it plays, one track at a time), its
file name, «Take n», its duration, Choose, and a small menu with «Move to
another scene or music…» (the scenes, then the General music prompts) and
«Remove», the image viewer's actions. Playing SHALL stream the file with
seeking.

#### Scenario: Play and seek

- **WHEN** the user plays S1's first take and moves to its middle
- **THEN** the track plays from there and any other track stops

#### Scenario: Move a track

- **WHEN** the user picks Move to another scene or music… on S3's second
  take and chooses S4
- **THEN** the track shows in S4 and the toast says «Moved to S4 · Torre Faro
  e la canzone.»

#### Scenario: Move a track to General music

- **WHEN** the user moves S2's track to the General music prompt «Tra le
  macerie»
- **THEN** the track shows on that card and the toast says «Moved to General
  · Tra le macerie.»

### Requirement: Uploading in the browser

In the browser files SHALL be uploaded as they are added, with «Uploading n
of N», and SHALL appear in the project for other devices only once uploaded.
A failed upload SHALL stay on the board with Retry until the page is closed.

#### Scenario: Upload fails

- **WHEN** the server stops during a drop of 14 files after 9 uploads
- **THEN** 9 files are in the project, 5 show Retry, and Retry once the
  server is back adds them

### Requirement: File upload route

`PUT /api/projects/:id/files/:sha256` SHALL take the raw bytes with their
length, stream them to disk, and keep them only when their SHA-256 is the
one named, answering 201, or 200 when the project already has them. It SHALL
answer 400 `hash_mismatch`, 404 for a project that is not the user's or is
in the bin, 411 without a length, and 413 `file_too_large`.

#### Scenario: Wrong hash

- **WHEN** a client uploads bytes whose SHA-256 is not the one in the path
- **THEN** the server answers 400 `hash_mismatch` and keeps nothing

#### Scenario: Retry

- **WHEN** a client uploads the same file to the same project twice
- **THEN** the second answer is 200 and one copy is kept

### Requirement: File types and limits

The server SHALL decide the type from the first bytes, not from the name or
header: PNG, JPEG and WebP images up to 40 MB, MP3, M4A, AAC, WAV, Ogg and
FLAC tracks up to 80 MB; anything else SHALL be refused with 415
`unsupported_type`. A user's files SHALL fit in the quota, counted once per
content, else 507 `quota`.

#### Scenario: Not an image

- **WHEN** a client uploads a PDF renamed `scene.png`
- **THEN** the server answers 415 `unsupported_type`

#### Scenario: Quota reached

- **WHEN** a user at 19.99 GB of a 20 GB quota uploads a 30 MB image
- **THEN** the server answers 507 `quota` and keeps nothing

### Requirement: File download route

`GET /api/projects/:id/files/:sha256` SHALL serve a file the project has,
only to its owner, with its type, `nosniff`, `Cache-Control: private,
max-age=31536000, immutable`, and byte ranges (206, 416); `HEAD` SHALL answer
the same without the body, so a client skips uploading what the project
links. A file the project does not link SHALL answer 404 even when another
project has it.

#### Scenario: Another user's file

- **WHEN** user B asks user A's project for a file
- **THEN** the server answers 404

#### Scenario: Range

- **WHEN** the audio player asks for bytes 1 000 000 onward of a track
- **THEN** the server answers 206 with those bytes

### Requirement: Unused files are removed

A daily sweep SHALL keep a project's link to a file while the project's
current document lists it, and SHALL drop the link once the document has not
listed it for the grace period (`PROMPTBOOK_FILES_GRACE_DAYS`, default 30).
A file's bytes SHALL be deleted once no project links it. Removing a project
for good SHALL drop its links.

#### Scenario: Removed image collected

- **WHEN** an image was removed from the board 31 days ago and no other
  project lists it
- **THEN** the next sweep deletes its bytes

#### Scenario: Dropped again within the grace period

- **WHEN** the user removes an image and drops the same file again 10 days
  later
- **THEN** the board shows it at once, without uploading it again

#### Scenario: Used by another project

- **WHEN** an image removed 31 days ago from one project is still on another
  project's board
- **THEN** its bytes stay and the other project still shows it

### Requirement: Narrow windows

Below 760 px of width the board SHALL hide the rail and the status bar, keep
its tabs in one row, scrolling it sideways when they do not fit, stack each
row's halves, show the General, PC, NPC and handout cards one per line, show
two landscape images per line (four portrait ones), keep the tray in the
flow, and always show the choose badges; below 900 px the viewer SHALL put
its details under the image.

#### Scenario: Phone

- **WHEN** the board opens on a 390 px wide screen
- **THEN** the tabs sit in one row, the halves stack and landscape images
  show two per line

#### Scenario: Campaign on a phone

- **WHEN** a campaign's board opens on a 390 px wide screen
- **THEN** its four tabs sit in one row and the General cards show one per
  line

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

### Requirement: Removing an image prompt

Each image prompt SHALL have a Remove button that asks «Remove this image
prompt?», «<prompt> leaves the board.» and «Its N images move to Unmatched,
where you can assign them to another prompt.» (or «It has no images yet.»),
then removes the prompt and toasts «Prompt removed. N images in Unmatched.»
(or «Prompt removed.»). Its images SHALL wait in Unmatched with «Its prompt
was removed.»; no file SHALL be deleted.

#### Scenario: Remove a prompt with images

- **WHEN** the user removes S1's prompt 2, which has four images, and
  confirms
- **THEN** S1 shows its other prompts renumbered, the four images wait in
  Unmatched with «Its prompt was removed.», and the toast says «Prompt
  removed. 4 images in Unmatched.»

### Requirement: Existing boards keep their prompts

A board written before image categories SHALL open with each scene's image
prompt as that scene's prompt 1, with its images, its chosen image, its
author and date, and the music unchanged, on the web, in the desktop app
offline, and through the connector. The conversion SHALL run on every
replica without losing an edit made on another. A removed prompt 1 SHALL stay
removed.

#### Scenario: Board from v0.6

- **WHEN** a project whose S3 had one image prompt, four images and the
  second chosen is opened after the update
- **THEN** S3 shows Prompt 1 with that prompt, the four images and the second
  chosen

#### Scenario: Converted on two devices at once

- **WHEN** the desktop app, offline, opens that project and edits S3's
  prompt 1 while the server converted it too, and the app comes back online
- **THEN** S3 has one prompt 1 holding the desktop's edit, on both

#### Scenario: Written later by an older app

- **WHEN** an older app writes S3's image prompt or gives S3 an image after the
  conversion
- **THEN** they join S3's prompt 1, the later prompt text winning; if S3's
  prompt 1 was removed, the images wait in Unmatched with «Its prompt was
  removed.»

#### Scenario: Removed while converted elsewhere

- **WHEN** the user removes S3's prompt 1 on the web while the desktop app,
  offline, had converted the same board, and the app comes back online
- **THEN** S3's prompt 1 stays removed on both, and its images wait in
  Unmatched with «Its prompt was removed.»

### Requirement: Generate on every image prompt

Every image prompt with text, in every category, SHALL have a **Generate**
button after Copy and Edit. It SHALL open the panel «Generate images» with:
the two models as cards, «GPT Image 2.6» («Best detail and text», «≈ $0.04 ·
53 s per image») and «Nano Banana 2.1» («Fast draft», «≈ $0.04 · 17 s per
image»); «Images» from 1 to 4; «Shape» among 16:9, 3:2, 1:1 and 2:3 with
where its default comes from; «What is sent»; and a footer with the
estimated price and the resolution («About $0.08 · 1K»), Cancel and «Generate
N». The panel SHALL start from the user's defaults for Generate and keep the
last model and count chosen for the rest of the page session. The shape
SHALL default to the prompt's `--ar` when it is one of the four, else the
nearest of them by ratio, else 16:9 for a scene, 2:3 for a PC or an NPC and
1:1 for a handout. A prompt with no image SHALL read «No images yet. Generate
them, or drop downloaded files here.»

#### Scenario: Defaults

- **WHEN** the user's defaults are GPT Image 2.6 and 2 images, and the user
  presses Generate on S2's prompt 1, whose text has no flags
- **THEN** the panel shows GPT Image 2.6 chosen, 2 images, 16:9 with «default
  for Scenes», and «About $0.08 · 1K»

#### Scenario: An NPC's portrait

- **WHEN** the user presses Generate on Capitano Donato's card in NPCs
- **THEN** the panel opens with the shape 2:3 and «default for NPCs»

#### Scenario: Last choice kept

- **WHEN** the user picks Nano Banana 2.1 and 4 images on one prompt,
  closes the panel and opens it on another prompt
- **THEN** the panel shows Nano Banana 2.1 and 4 images

#### Scenario: Shape from the prompt

- **WHEN** a prompt ends `--ar 3:2 --v 8.1`
- **THEN** the panel's shape is 3:2 with «from the prompt's --ar»

#### Scenario: Shape near the prompt's

- **WHEN** a scene prompt ends `--ar 21:9`
- **THEN** the panel's shape is 16:9

### Requirement: What is sent to the model

The text sent SHALL be the prompt's text before its first Midjourney flag
(a space, `--` and a letter), trimmed. A `--no` list SHALL become the
sentence «No <list>.» at the end, its last «, » turned into « or »; every
other flag SHALL be left out. A prompt without flags SHALL be sent as it is,
trimmed. «What is sent» SHALL show that text; for a prompt with flags it
SHALL be open, read «What is sent: flags left out», mark the added sentence
and show the dropped flags struck through.

#### Scenario: A Midjourney prompt with --no

- **WHEN** the user opens Generate on a prompt ending «smoke and grey sky,
  desaturated --ar 3:2 --v 8.1 --no text, letters, modern buildings»
- **THEN** «What is sent» is open and the text sent ends «smoke and grey
  sky, desaturated. No text, letters or modern buildings.»

#### Scenario: A prose prompt

- **WHEN** the user generates from a prompt with no flags
- **THEN** OpenRouter receives the prompt's text unchanged

### Requirement: Generation runs on the server

Generate SHALL ask the server, which SHALL call OpenRouter once per image,
the images in parallel, and keep going when the page is left. While a job
runs, every device with the board open SHALL show, on that prompt, the
images arrived so far, one placeholder per image still to come, and the line
«Generating i of n with <model> · Ns. It keeps going if you leave this
page.», and Generate SHALL be disabled on that prompt. A job not finished
after 15 minutes SHALL be treated as ended.

#### Scenario: Progress on another device

- **WHEN** the user starts 4 images on S2's prompt 1 in the browser and opens
  the same board in the desktop app
- **THEN** the desktop shows the images already arrived, placeholders for
  the others and the «Generating» line, and the images arrive there by sync

#### Scenario: Leaving the page

- **WHEN** the user starts a job and goes to the document before it ends
- **THEN** the images are on the board when the user comes back

#### Scenario: One job per prompt

- **WHEN** a job runs on a prompt and a second Generate for it reaches the
  server
- **THEN** the server refuses it with 409 `busy` and the first job goes on

### Requirement: Generated images on the board

Each generated image SHALL land on its prompt as a received image, like a
dropped file, marked new on the board that watched it arrive, named
`<label>-<model>-<n>.<ext>`, with its width and height, the model that made
it and the cost OpenRouter reported. Its thumbnail SHALL show the badge «GPT ·
$0.04» or «Nano Banana · $0.04», or «… · cost unknown» when no cost was
reported. A file dropped from Midjourney SHALL get no such badge. When a job
the user started ends without an error, the board SHALL toast «<n> images for
<prompt> · $x.xx».

#### Scenario: Two images arrive

- **WHEN** the user generates 2 images with GPT Image 2.6 on S2's prompt 1
  and OpenRouter reports $0.041 and $0.033
- **THEN** S2's prompt 1 is Received with two images marked new, badged «GPT
  · $0.04» and «GPT · $0.03», and the toast reads «2 images for S2 · prompt 1
  · $0.07»

#### Scenario: Exported like any image

- **WHEN** a board with generated images is exported for CueBard
- **THEN** the pack holds the chosen generated image as it holds a dropped
  one

### Requirement: Generation errors

A failed image SHALL record the cost OpenRouter reported for it, if any, so that spending matches what OpenRouter billed. When images of a job fail, the prompt
SHALL show OpenRouter's reason in plain words with «Try again», which opens
the panel, and a dismiss button, on every device, until dismissed or until
the next Generate on that prompt: «OpenRouter rejected your key. Check it in
Settings → Image generation.» for 401; «OpenRouter refused: your key has no
credit left. Add credit on openrouter.ai, then try again.» for 402;
«OpenRouter is busy (rate limit). Try again in a minute.» for 429;
«OpenRouter refused this prompt (content policy).» for a moderation refusal;
«OpenRouter did not answer. Try again.» for a timeout, a server error or no
answer. Images of the job that arrived SHALL stay, and the reason SHALL then
read «<f> of <n> images failed: <reason>». When no image of the job arrived and OpenRouter billed none of them, the server SHALL end the reason with «Nothing was charged.»; the board SHALL show the reason as the server wrote it.

#### Scenario: No credit left

- **WHEN** OpenRouter answers 402 to every image of a job
- **THEN** the prompt shows «OpenRouter refused: your key has no credit left.
  Add credit on openrouter.ai, then try again. Nothing was charged.» with Try
  again, and the spending does not change

#### Scenario: Some images fail

- **WHEN** 2 of 4 images time out
- **THEN** the two that arrived stay on the prompt and the line reads «2 of 4
  images failed: OpenRouter did not answer. Try again.»

#### Scenario: Not an image

- **WHEN** OpenRouter answers 200 with no image in `data`
- **THEN** that image counts as failed and the others of the job still land

#### Scenario: Billed, then refused here

- **WHEN** OpenRouter bills an image and the user's quota is full when the server stores it
- **THEN** the image does not land, the reason does not end with «Nothing was charged.», and the spending's cost includes the image while its image count does not

### Requirement: Generate without a key

While the user has no OpenRouter key, Generate SHALL still show, and its panel
SHALL say «Add your OpenRouter key first. Images are billed to your
OpenRouter account.» with «Open Settings → Image generation». While the
server is not configured for image generation, the panel SHALL say «This
server is not set up for image generation.».

#### Scenario: First Generate

- **WHEN** a user without a key presses Generate and then «Open Settings →
  Image generation»
- **THEN** Settings opens on Image generation with the key input

### Requirement: Generate route

The server SHALL answer
`POST /api/projects/:id/image-prompts/:promptId/generate` with `model`
(`gpt` or `nb`), `count` (1 to 4) and `shape` with 202 and the job's id, and
run the job in the background. It SHALL check, in this order: a
session (401); the project is the user's and not in the bin (404); the server
is configured (503 `not_configured`); the user has a key that can be read
(409 `no_key`); the prompt exists and is not removed (404), and has text
(400); no job runs on it (409 `busy`); fewer than three jobs of the user are running (429 `too_many_jobs`); the user's quota has room for 20 MB
per image (507 `quota`). It SHALL send OpenRouter the model's id, the text of
«What is sent», the shape and the resolution `1K`.

#### Scenario: No key

- **WHEN** a user without a key posts to the generate route
- **THEN** the server answers 409 `no_key` and calls nothing

#### Scenario: Prompt removed

- **WHEN** the prompt was removed before the request
- **THEN** the server answers 404 and starts no job

#### Scenario: Three already running

- **WHEN** a user with three running jobs posts to the generate route for a fourth prompt
- **THEN** the server answers 429 `too_many_jobs` with «Three generations are already running. Wait for one to finish.» and calls nothing

#### Scenario: What OpenRouter receives

- **WHEN** the user generates 2 images with Nano Banana 2.1 in 3:2
- **THEN** OpenRouter receives two calls with the model
  `google/gemini-nano-banana-2.1`, `aspect_ratio` `3:2` and `resolution`
  `1K`

### Requirement: Spending of a project

Each image asked of OpenRouter SHALL be recorded with its project, prompt,
model, cost and whether it arrived. `GET /api/projects/:id/image-spending`
SHALL answer, all time and to its owner only, the number of the project's images that arrived and the total cost OpenRouter billed for the project, arrived or not. The board's header SHALL show «Generated here: N
images · $x.xx» from it, hidden when both the number and the cost are 0, and while offline. Removing an
image SHALL NOT remove its cost.

#### Scenario: Header total

- **WHEN** the project has three generated images that cost $0.12
- **THEN** the board's header reads «Generated here: 3 images · $0.12»

#### Scenario: Removed image keeps its cost

- **WHEN** the user removes one of those images
- **THEN** the header still reads «Generated here: 3 images · $0.12»

#### Scenario: Nothing generated

- **WHEN** the project has no generated image
- **THEN** the header shows no total

### Requirement: Thumbnails of generated images

A generated image SHALL arrive without a thumbnail and SHALL show the
original scaled until one exists. The first device that shows it on the
board SHALL make its 480 px thumbnail, store it and record it, only if no
other device did first.

#### Scenario: Thumbnail made once

- **WHEN** a generated image arrives while the board is open in two browsers
- **THEN** the image ends with one thumbnail, and both show it

### Requirement: Generate through Atelier

When the account's provider is Atelier, Generate SHALL start one Atelier
generation with the text, model, shape and count it would send to OpenRouter,
into the project's Atelier collection (made on the first Generate, named after
the project), and SHALL add each image to the board as it arrives, with its
model, Atelier's cost and the Atelier image's id. Images missing at the end
SHALL fail with Atelier's reason.

#### Scenario: Two images through Atelier

- **WHEN** the account generates through Atelier and the user generates 2
  Nano Banana images for S2 · prompt 1
- **THEN** both images appear on the board as received images with the badge
  "Nano Banana · $0.04", they are in the Atelier collection «L'Ancora di
  Sabaoth», and the viewer shows "Through: Atelier" with a link to the image in
  Atelier

#### Scenario: The collection is reused

- **WHEN** the user generates again in the same project
- **THEN** the images go into the same Atelier collection and no new
  collection is made

#### Scenario: Atelier's cap is reached

- **WHEN** Atelier refuses the generation because it would pass the monthly
  cap
- **THEN** the prompt shows Atelier's sentence followed by "Nothing was
  charged.", and no image is added

### Requirement: The provider on the panel and in the viewer

The Generate panel SHALL say which provider it goes through, with that
provider's price estimates. The viewer SHALL show the provider of a generated
image and link an Atelier image to Atelier.

#### Scenario: The panel names the provider

- **WHEN** the user opens Generate with Atelier chosen
- **THEN** the panel shows "Through Atelier · into the collection «<project
  title>» · $<spent> of $<cap> used this month" with a Change link, and the
  model prices are Atelier's estimates

### Requirement: Spending by provider

Each generated image's cost SHALL be recorded with its provider. The Settings
spending table SHALL show this month's cost per project for Atelier and
OpenRouter beside the total, and the board's "Generated here" SHALL name the
providers that billed the project's images. Images generated before this
change SHALL count as OpenRouter's.

#### Scenario: Both providers in one project

- **WHEN** a project has one image generated through OpenRouter and two
  through Atelier this month
- **THEN** its row in Settings shows both costs and their total, and
  "Generated here" says "as billed by OpenRouter and Atelier"

### Requirement: Images attached from Atelier

An image attached from Atelier through the connector SHALL land on its
prompt as a received image, like a dropped file, named
`<label>-atelier-<first 8 characters of the Atelier id>.<ext>`, with its
width and height, marked as Claude's, and SHALL keep the Atelier image's id.
It SHALL carry no model and no cost: its thumbnail SHALL show no badge, and
it SHALL add nothing to the project's or the account's spending. The viewer
SHALL show a row «From · Atelier» for it, with the link «No. <first 8> in
Atelier ↗» when the server's Atelier address is known, and SHALL show no
«Matched by» row for it. Its thumbnail SHALL be filled in like a generated
image's.

#### Scenario: An attached image on the board

- **WHEN** Claude attaches Atelier image `52f9552c-…` to the NPC prompt
  «Padre Anselmo»
- **THEN** the prompt is Received with one more image named
  `padre-anselmo-atelier-52f9552c.png`, without a badge, and the
  project's spending is unchanged

#### Scenario: The viewer links back

- **WHEN** the user opens that image in the viewer on a server with an
  Atelier address
- **THEN** a row reads «From · Atelier» with the link «No. 52f9552c in
  Atelier ↗»

#### Scenario: Exported like any image

- **WHEN** a board whose chosen image was attached from Atelier is exported
  for CueBard
- **THEN** the pack holds it as it holds a dropped one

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

### Requirement: General music prompts

The board SHALL hold any number of General music prompts, each a Suno
prompt with Title, Style and Lyrics, who wrote it and when, its tracks and
at most one chosen track. Each card SHALL show the title as its name, its
status, Remove, the parts with their Copy buttons and «The download's
filename. Used to match tracks.» under Title, the line «Instrumental: ON ·
Weirdness: low · Style Influence: strong», the author and age, Edit, and its
tracks as a scene's music half shows them. «Add music prompt» SHALL open a
card «New music prompt» with Title, Style and Lyrics, «Suno names the
download after the title.», Cancel and Add; Add SHALL refuse an empty title
with «Write the title first: it is how its tracks find it.» and otherwise
append the prompt as the user's and toast «Added General · <title>. Copy it
into Suno.». Nothing SHALL be written before Add.

#### Scenario: Add a music prompt

- **WHEN** the user presses Add music prompt, writes the title «La scossa»,
  a style and lyrics, and presses Add
- **THEN** the Music section shows the card «La scossa», Wanted, and the
  toast says «Added General · La scossa. Copy it into Suno.»

#### Scenario: Title missing

- **WHEN** the user presses Add on a new music prompt with no title
- **THEN** nothing is written and the toast says «Write the title first: it
  is how its tracks find it.»

#### Scenario: Copy a General title

- **WHEN** the user presses Copy beside the title of «Tema di Sabaoth»
- **THEN** the clipboard holds «Tema di Sabaoth» and the button reads
  «Copied»

### Requirement: Removing a General music prompt

Each General music prompt SHALL have a Remove button that asks «Remove this
music prompt?», «General · <title> leaves the board.» and «Its N tracks move
to Unmatched, where you can assign them to a scene or another music
prompt.» (or «It has no tracks yet.»), then removes the prompt and toasts
«Music prompt removed. N tracks in Unmatched.» (or «Music prompt
removed.»). Its tracks SHALL wait in Unmatched with «Its prompt was
removed.»; no file SHALL be deleted. A removal SHALL win over an edit of the
same prompt made at the same time on another device.

#### Scenario: Remove a music prompt with tracks

- **WHEN** the user removes «Tema di Sabaoth», which has two tracks, and
  confirms
- **THEN** its card leaves the board, the two tracks wait in Unmatched with
  «Its prompt was removed.», and the toast says «Music prompt removed. 2
  tracks in Unmatched.»

#### Scenario: Removed while edited elsewhere

- **WHEN** the user removes «La scossa» on the web while the desktop app,
  offline, edits its style, and the app comes back online
- **THEN** «La scossa» stays removed on both

### Requirement: Reference images on a prompt

An image prompt SHALL hold up to three reference images, each an image on the board of the same project, in any category. The references SHALL be saved in the project and sync like the prompt's text. The Generate panel
SHALL list the picked references with a way to remove each, SHALL offer the
board's images to pick from with the chosen images first, and SHALL NOT let
a fourth be picked. An image that is only on this device SHALL NOT be
pickable. A reference whose image is no longer on the board SHALL drop off
the prompt, and the panel SHALL say how many did. A prompt with references
SHALL show their labels on its card.

#### Scenario: Pick a portrait for a scene

- **WHEN** the user opens Generate on a prompt of S2, opens «+ Add» and
  clicks the chosen image of the NPC «Padre Anselmo»
- **THEN** the panel shows it under «References» with «1 of 3», the prompt's
  card reads «References: Padre Anselmo», and another device shows the same
  after sync

#### Scenario: Remembered

- **WHEN** the user closes the panel and opens Generate on the same prompt
  again
- **THEN** «Padre Anselmo» is still picked

#### Scenario: Three at most

- **WHEN** three references are picked
- **THEN** the «+ Add» tile is gone and the other images of an open grid are
  disabled

#### Scenario: The image is removed

- **WHEN** the image picked as a reference is removed from the board
- **THEN** the prompt's card no longer lists it and the panel says «1
  reference no longer on the board»

### Requirement: References sent with a generation

A generation SHALL send the prompt's references to the provider with the prompt's text, for every image of the run. Through OpenRouter the images SHALL travel as input references of the image request; through Atelier
they SHALL be passed as Atelier images, uploaded there first when the board
image did not come from Atelier. The server SHALL refuse the generation,
charging nothing, when a reference is not an image of the project, has not
reached the server, is not a PNG, JPEG or WebP, is over 20 MB, or when the
references are over 30 MB together, with a sentence that says which. The
panel's estimate SHALL say that the input images are extra, without a
figure.

#### Scenario: Generate with a reference

- **WHEN** the user generates 2 images on a prompt with one reference
  through OpenRouter
- **THEN** each of the two requests carries one input reference and the two
  images land on the prompt

#### Scenario: Through Atelier

- **WHEN** the provider is Atelier and the reference is a file dropped on
  the board
- **THEN** the server uploads it to Atelier and starts the generation with
  that image's id

#### Scenario: Not on the server yet

- **WHEN** a generation names a reference whose bytes the server does not
  hold
- **THEN** the answer is a refusal reading «A reference image has not
  reached the server yet. Wait for it to sync, or remove it.» and no image
  is requested

### Requirement: References of a generated image

A generated image SHALL record the references it was made with, and the viewer SHALL show them: the labels of those still on the board, and the count of those removed since.

#### Scenario: Viewer

- **WHEN** the user opens an image generated with «Padre Anselmo» as its
  reference
- **THEN** the viewer shows «References · Padre Anselmo» with the model and
  the cost

### Requirement: Campaign board

A campaign SHALL have a board with the tabs «General», «PCs», «NPCs» and
«Handouts», in that order, and no Scenes tab, opening on General when the
address names no tab. Its document SHALL never be read for an appendix. Its
lead SHALL read «Images and music for the whole campaign, with PCs, NPCs
and handouts. For the table and the CueBard export.» and its status bar
«Campaign · N image prompts · M general music». Every tab SHALL work as on
an adventure.

#### Scenario: Campaign board

- **WHEN** the user opens «Images and music» on the campaign «Kulthos»,
  which has two General images, three General music prompts, four PCs, six
  NPCs and three handouts
- **THEN** the board shows the tabs «General 5», «PCs 4», «NPCs 6» and
  «Handouts 3», General open, and the status bar reads «Campaign · 15 image
  prompts · 3 general music»

#### Scenario: Empty campaign board

- **WHEN** the user opens the board of a campaign with no prompt
- **THEN** it opens on General with the card «Prompts come from Claude» and
  «Nothing general yet», and every tab reads «none yet»

#### Scenario: No scenes on a campaign

- **WHEN** the user opens a campaign's board at `?tab=scenes`
- **THEN** General opens and no «Add the appendix» shows

#### Scenario: Files on a campaign

- **WHEN** the user drops `tema della campagna.mp3` on a campaign whose
  General music prompt is «Tema della campagna»
- **THEN** the track lands on that card, and a track whose title matches no
  General music prompt waits in Unmatched

### Requirement: Campaign wording

On a campaign the board SHALL say «campaign» where an adventure's says
«adventure»: the General hint, the PC, NPC and handout hints, the empty
General tab, and the example name «Copertina della campagna» of a new
General image. Where an adventure's board names scenes, a campaign's SHALL
not: the tray's «Assign to music…», the track menu's «Move to another music
prompt…», and removing a music prompt's «…where you can assign them to
another music prompt.».

#### Scenario: General hint on a campaign

- **WHEN** the user opens General on a campaign with General items
- **THEN** the hint reads «General images and music belong to the whole
  campaign, not to a scene. Their files find them by filename, like the
  others.»

#### Scenario: Assign a track on a campaign

- **WHEN** a track waits in Unmatched on a campaign with the General music
  prompt «Combattimento»
- **THEN** its select reads «Assign to music…» with the one group «General»
  holding «Combattimento»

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

### Requirement: Challenges on the board

An appendix row whose heading has a challenge's id SHALL be a row of the
board's Scenes tab like a scene's: it SHALL take image prompts, a music
prompt, images and tracks, and SHALL go in the CueBard export and the Markdown
export as a scene's row does. Add the appendix SHALL write one row per scene
and then one per challenge, and its toast SHALL count both. «Open the scene in
the document» on a challenge's row SHALL open the document at the challenge.

#### Scenario: Prompts on a challenge

- **WHEN** the appendix has the row `### S1. Ettore Brusa` of a challenge, and
  Claude writes an image prompt and a music prompt for S1
- **THEN** the board shows both on the S1 row, and the CueBard export has a cue
  group for it

#### Scenario: Add the appendix

- **WHEN** a document with the places L1 to L5 and the challenges S1 to S3 has
  no appendix, and the user presses Add the appendix
- **THEN** the document ends with the rows L1 to L5 and then S1 to S3

#### Scenario: From the board to the challenge

- **WHEN** the user presses «Open the scene in the document» on the row S1
- **THEN** the Document view opens with the heading of S1 in view
