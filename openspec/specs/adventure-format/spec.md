# adventure-format Specification

## Purpose

How RPG Promptbook reads an adventure: the grammar of the document, the model built from it, the template definition it is checked against, and the problems the checks report.

## Requirements

### Requirement: Parsing returns a model and every problem

The format package SHALL provide a pure, synchronous function that takes the
text of an adventure and a template and returns a model and the list of all
problems found. It SHALL always return a model, even when the text has errors.
It SHALL run without I/O in Node, in Electron and in the browser.

#### Scenario: Document with errors

- **WHEN** a document with an unknown scene field and an unresolved sheet
  reference is parsed
- **THEN** the result holds a model with every scene, and a problem for each of
  the two errors

#### Scenario: Same input, same output

- **WHEN** the same text is parsed twice with the same template
- **THEN** both results are deeply equal

### Requirement: Nothing is dropped silently

Every block of the document SHALL either be placed in the model or produce a
problem that names it. Content the model cannot place SHALL be kept in the
model's list of unplaced content, with its position.

#### Scenario: Text before the first field of a scene

- **WHEN** a scene has a paragraph between its heading and its first field
  label
- **THEN** the paragraph is kept as unplaced content of that scene and an error
  points at it

#### Scenario: Unknown section

- **WHEN** the document has `## Note sparse`, which the template does not list
- **THEN** the section is kept in the model where it stands, as a plain section,
  and a warning names it

### Requirement: Problems carry code, severity, position and fixes

Each problem SHALL have a stable code, a severity (error or warning), a
message, and the start and end of the text it refers to as offsets and as
1-based line and column. A problem inside a scene SHALL carry the scene id.
Where the correction is unambiguous, a problem SHALL carry one or more fixes,
each a list of text edits.

#### Scenario: Unknown field with fixes

- **WHEN** scene S5 contains `**Se il tempo stringe:** …`
- **THEN** the problem has code `scene.field.unknown`, severity error, scene id
  `S5`, the range of the label, and a fix that turns the paragraph into a
  `[!riquadro] Se il tempo stringe` callout

### Requirement: Templates are data

The checks SHALL read the sections, their order, the scene fields, the callout types, the sheet's type key, the limits and the style rules from a template definition, validated when it is loaded, and the sheet kinds and lookup tables from a separate list of game systems. A template SHALL have an id, a version, a name and a kind: `adventure` for adventures and one-shots, `campaign` for campaigns. The package SHALL ship the
template `avventura` version 1, matching the `enhanced-avventure-rpg` model,
whose only sheet key is `Tipo`,
the template `campagna` version 1 (front matter keys and the sections
Premessa, Fronti, PNG ricorrenti, Fili aperti, Sessioni), the template
`campagna` version 2, matching the `campagna-rpg` model (the same front
matter keys; the sections Premessa, Verità del mondo, Fronti, Fazioni, PNG
ricorrenti, PG e agganci, Archi, Finali possibili, Fili aperti, Temi e
motivi, Prima della campagna, Aggiornamenti, and «Appendice: stile visivo e
sonoro» with the role `appendix`; Fronti, PNG ricorrenti, Archi and Fili
aperti on a new page), and the built-in game systems. Built-in templates
SHALL be found by id and version, and a built-in's latest version by its
id. Every
section and scene field that code outside the parser needs SHALL carry a
role, unique in its template, and code SHALL find them by role, never by
label. No template label SHALL be hard-coded in the parser, the checks, the
layout or the editor.

#### Scenario: Invalid template definition

- **WHEN** a template definition has a scene field without a label
- **THEN** loading it fails with a message naming the field

#### Scenario: A field added to the template

- **WHEN** `Se il tempo stringe` is added to the template's scene fields
- **THEN** the same S5 text parses without the unknown-field error

#### Scenario: A renamed field keeps its place

- **WHEN** a copy of `avventura` renames the field with the role `mustHave`
  to `Imperdibile`, and a scene writes `**Imperdibile**` with a list
- **THEN** the PDF prints that list in the scene's side column, as it prints
  «Da non perdere qui» with `avventura`

#### Scenario: Built-in template by id and version

- **WHEN** the registry is asked for `{ id: "avventura", version: 1 }`
- **THEN** it answers the built-in `avventura` template, and for an unknown
  id or version it answers none

#### Scenario: A saved template with the old sheet keys

- **WHEN** a user template saved before this change lists `Grado`,
  `Ferite` and the other old sheet keys
- **THEN** it still loads, and its sheets are read by the system's kinds

#### Scenario: Two versions of «Campagna»

- **WHEN** the registry is asked for `{ id: "campagna", version: 1 }`, then
  for the latest `campagna`
- **THEN** it answers v1 with the section Sessioni, then v2 with the
  appendix

### Requirement: Front matter holds the header

The header SHALL be YAML front matter. The template SHALL list its keys:
`titolo` (required), `sottotitolo`, `sistema`, `formato`, `durata`,
`giocatori`, `ambientazione`, `tempi`, `linguetta`, `campagna`, `arco`,
`fronti`, `fili`, `autore`, `copyright`, `licenza`. A missing required key
SHALL be an error, an unknown key a warning, invalid YAML an error at its line.
`licenza` SHALL accept an SPDX id or free text; an unknown SPDX-looking id
SHALL be a warning.

#### Scenario: No title

- **WHEN** the front matter has no `titolo`
- **THEN** an error with code `meta.required` names `titolo`

#### Scenario: Licence

- **WHEN** `licenza: CC-BY-NC-SA-4.0` is set
- **THEN** the model holds it as an SPDX id, with no problem

### Requirement: Sections follow the template

Level-2 headings SHALL be matched by name against the template's sections. A
missing required section SHALL be an error; sections out of the template's
order SHALL be an error listing the found order; «La vicenda in breve» SHALL
be the first section.

#### Scenario: Missing section

- **WHEN** the document has no `## Orologio`
- **THEN** an error with code `section.missing` names it

### Requirement: Scenes have ids and fields

Inside `## Scene`, each `### S<n>. Name` heading SHALL start a scene with id
`S<n>`. A level-3 heading without an id SHALL be an error, and so SHALL a
duplicate id. Each paragraph that starts with a bold label SHALL be matched
against the template's scene fields: inline fields (`**Label:** text`) and
block fields (`**Label**` followed by a list or a table). An unknown label
SHALL be an error. A missing required field SHALL be an error and a missing recommended field a warning. Climax-only
fields (`Regole della situazione`, `Cosa decide la notte`) SHALL be allowed in
any scene. A label that starts a line inside another paragraph SHALL be an
error saying a blank line is missing.

#### Scenario: Scene without id

- **WHEN** the scenes section contains `### La casa che cede`
- **THEN** an error with code `scene.id.missing` points at the heading

#### Scenario: Missing blank line

- **WHEN** `**In gioco:** …` follows the previous line with no blank line
  between them
- **THEN** an error with code `field.blank-line` points at the label

### Requirement: Callouts mark typed boxes

The parser SHALL read as a callout a blockquote whose first line is `[!type]`, `[!type] Title` or `[!type|meta] Title`. The template SHALL define the types:
`leggi` (read-aloud), `documento` (handout, title expected), `riquadro` (box)
and `riquadro|laterale` (box in the side column, allowed in scenes, «A colpo
d'occhio» and «Regole della notte»). Each scene and «Inizio
forte» SHALL have at least one `leggi`, and MAY have several; none SHALL be
an error, and the model SHALL keep every `leggi` of a place in the order
written. A `documento` without a title SHALL be a warning. An unknown type
SHALL be an error listing the valid ones. A plain blockquote inside a scene
SHALL be a warning asking whether it is a read-aloud or a handout. A callout
of a known type in a place its template definition does not allow SHALL be a
warning (`callout.place`).

#### Scenario: Read-aloud after a handout

- **WHEN** a scene has a `[!documento]` callout followed by a `[!leggi]`
  callout
- **THEN** the model's read-aloud is the `[!leggi]` one and the handout is the
  `[!documento]` one, with no problem

#### Scenario: Two read-alouds in a scene

- **WHEN** a scene has two `[!leggi]` callouts
- **THEN** the model holds both as the scene's read-alouds, in order, and no
  problem is reported

#### Scenario: Two read-alouds in «Inizio forte»

- **WHEN** «Inizio forte» has two `[!leggi]` callouts
- **THEN** the model holds both, in order, and no problem is reported

#### Scenario: Scene without a read-aloud

- **WHEN** a scene has no `[!leggi]` callout
- **THEN** an error with code `callout.count` names the scene

#### Scenario: Unknown callout type

- **WHEN** a scene has `> [!nota]`
- **THEN** an error with code `callout.type.unknown` lists the valid types

#### Scenario: Callout out of place

- **WHEN** «Orologio» holds a `[!riquadro|laterale]` callout
- **THEN** a warning with code `callout.place` names the places it is allowed

#### Scenario: Side box in «Regole della notte»

- **WHEN** «Regole della notte» holds a `[!riquadro|laterale]` callout
- **THEN** no `callout.place` problem is reported

### Requirement: Tables are recognised by their header

In a scene, the table whose first header cell starts with «Se i PG» SHALL be
the reactions table; a scene without one SHALL be an error. Any other table
SHALL be kept as a plain table where it stands. The scene map, the clue
tracker and the NPC table SHALL be read from their sections by their columns.

#### Scenario: Two tables in a scene

- **WHEN** a scene has a reactions table and another table
- **THEN** the model holds both, separately, and no problem is reported

### Requirement: Sheets hold threat data in their own keys

Under `## Schede`, each `### Name` SHALL be a sheet whose bullet items with
bold keys are its fields. When the front matter names a game system and the
sheet's `Tipo` names one of its sheet kinds, the sheet's fields SHALL be read
by that kind's blocks; otherwise the sheet is plain text. A type that names
no kind and begins with a kind's name followed by more words SHALL be a
warning (`sheet.kind.near`) on the type field, naming the kind; it SHALL
offer a fix only when the remaining words are one value of the kind's
required choice, not yet written on the sheet. Any
other type that names no kind SHALL be no problem. A
boxes field counted from a table, when written, SHALL agree with the table,
or a warning says how. Two sheets with the same name (the part before the
comma) SHALL be an error. Other bold keys are free and SHALL be kept as the
sheet's fields. A `####` heading inside a sheet, or an item that is not a
field of the kind and names a value of a table used by a required choice
field (Ordinaria, Straordinaria, Leggendaria in Kulthos), SHALL be a warning
suggesting a sheet of its own, since it gets no threat box. Under
`### Pregenerati`, `####` headings are pregenerated characters.

#### Scenario: Grade and counts disagree

- **WHEN** a Kulthos sheet has `Grado: Ordinaria` and `Ferite: 3 contatori
da 3`
- **THEN** a warning with code `sheet.grade.counts` says Ordinaria has 3
  wounds in one counter

#### Scenario: Threat written inside another sheet

- **WHEN** Salvi's sheet has an item `**Avatar di Sabaoth**, …: Minaccia
Straordinaria, risvegliata, …`
- **THEN** a warning with code `sheet.nested-threat` suggests a sheet of its own
  for the Avatar

#### Scenario: Two sheets with the same name

- **WHEN** two sheets are titled `Guardiano, il vecchio` and `Guardiano, il
custode`
- **THEN** an error with code `sheet.name.duplicate` points at the second
  heading, since sheet ids come from the name and must be unique

#### Scenario: A sheet of another kind

- **WHEN** a Kulthos adventure has a sheet with `Tipo: PNG alleato`
- **THEN** it is plain text, with no problem and no threat box

#### Scenario: A kind with its grade in the type

- **WHEN** a Kulthos adventure has a sheet with `Tipo: Minaccia Leggendaria`
  and no `Grado`
- **THEN** a warning with code `sheet.kind.near` names «Minaccia», and its fix
  writes `Tipo: Minaccia` and adds `Grado: Leggendaria`

#### Scenario: More words than a fix can keep

- **WHEN** a Not the End adventure has a sheet with `Tipo: sfida avanzata`
- **THEN** a warning with code `sheet.kind.near` names «Sfida», with no fix

#### Scenario: A comma after the kind

- **WHEN** a Not the End adventure has a sheet with `Tipo: sfida, con un
obiettivo`
- **THEN** a warning with code `sheet.kind.near` names «Sfida», with no fix

### Requirement: References to sheets resolve

`→ Schede: Name` SHALL resolve to exactly one sheet, by its full title or by
the part before the comma. A name that matches no sheet SHALL be tried as the
id of a challenge, or as several ids separated by commas. An unresolved or
ambiguous name SHALL be an error.
Every sheet with a kind referenced under a scene's `Chi c'è` SHALL be listed
once in that scene's threats. A sheet with a kind referenced elsewhere in a
scene and not under `Chi c'è` SHALL be a warning saying it gets no threat box.

#### Scenario: Reference by short name

- **WHEN** a scene has `→ Schede: Tenente Donato` and the sheet is titled
  `Tenente Donato, il Primo dei Quieti`
- **THEN** the reference resolves to that sheet

#### Scenario: Threat cited outside Chi c'è

- **WHEN** S5 cites `→ Schede: Sabaoth` only in `Da non perdere qui`
- **THEN** a warning with code `ref.threat.outside` names Sabaoth and S5

#### Scenario: A name that is neither

- **WHEN** a scene has `→ Schede: S9`, and no sheet and no challenge has that
  name or id
- **THEN** an error with code `ref.unresolved` points at the reference

### Requirement: Revelations and clues agree

The model SHALL read revelations (`- **R1.** …` under `**Rivelazioni**`),
clues written in scenes (`- **I1.** text (R1)`), the clue tracker and the scene
map. These SHALL be errors: a revelation with fewer clues than the
template's minimum (three in the built-ins); a clue
pointing at a missing revelation or scene; a tracker clue written in no scene;
a scene missing from the map or a map row without a scene; `Indizi qui` with
clue numbers but no text. These SHALL be warnings: all clues of a revelation in
fewer scenes than the template's minimum (two in the built-ins); a tracker clue not written in the scene the tracker gives. A minimum of zero SHALL turn
its check off.

#### Scenario: Too few clues

- **WHEN** R2 is linked by two clues in the tracker
- **THEN** an error with code `clue.revelation.count` says R2 has 2 clues
  (minimum 3)

#### Scenario: Minimum of zero

- **WHEN** a template's minimum of clues per revelation is 0 and R2 has none
- **THEN** no `clue.revelation.count` problem is reported

### Requirement: The appendix is keyed by scene id

Under `## Appendice`, each `### S<n>. Name` SHALL be matched to the scene or the
challenge with that id; a title that differs from the scene's or the
challenge's SHALL be a warning, not a lost row. A scene or a challenge with no
row SHALL be a warning, and so SHALL a row that matches neither. Each row SHALL hold `visual:` and `mood:`; a missing one SHALL be a
warning. `visual:` or `mood:` outside the appendix SHALL be an error. Images
written as `![alt](asset:<id>)` SHALL be read as references to the project's
assets.

#### Scenario: Renamed scene

- **WHEN** scene S3 is renamed and its appendix row keeps the old title
- **THEN** the row still belongs to S3 and a warning notes the old title

#### Scenario: A challenge's row

- **WHEN** the appendix has `### S1. Ettore Brusa` and S1 is a challenge with
  that title
- **THEN** the row belongs to S1 and no problem is reported

### Requirement: Limits and style rules

From the template's limits: «La vicenda in breve» outside 300–600 words SHALL
be a warning; more than 700 words from «A colpo d'occhio» to «Inizio forte»
SHALL be a warning; more than 5 items in «Da non perdere stasera» SHALL be an
error. From the template's style rules: an em dash or en dash in the text SHALL
be an error at its position.

#### Scenario: En dash

- **WHEN** a line contains `S2 – S4`
- **THEN** an error with code `style.dash` points at the dash

### Requirement: Section PDF options

A template section SHALL accept optional PDF options. In an adventure
template: `print`, for any section but the appendix; `newPage` and
`sideColumn`, for sections without a role. In a campaign template: `print`
and `newPage`, for any section but the appendix; never `sideColumn`.
Absent options SHALL read as their defaults: printed; a new page for an
adventure's section without a role, flowing in a campaign; no side column.
A template that sets `newPage` or `sideColumn` on an adventure's section
with a role, any option on the appendix, or `sideColumn` in a campaign
template SHALL be refused with the option's path. A campaign template
SHALL be refused, at the section's role, when a section has a role other
than `appendix`.

#### Scenario: Defaults

- **WHEN** a template adds «Atmosfera» with no options
- **THEN** it reads as printed, on a new page, without a side column

#### Scenario: Option on a role section

- **WHEN** a template sets `newPage` on «Inizio forte»
- **THEN** the template is refused at `sections.<n>.pdf.newPage`

#### Scenario: Campaign defaults

- **WHEN** a campaign template has «Fazioni» with no options
- **THEN** it reads as printed and flowing

#### Scenario: Side column in a campaign

- **WHEN** a campaign template sets `sideColumn` on «Fronti»
- **THEN** the template is refused at `sections.<n>.pdf.sideColumn` with
  «campaigns have no side column»

### Requirement: Side boxes in an own section

The checks SHALL NOT report `callout.place` for a `[!riquadro|laterale]` box in a section without a role whose template sets «Side column».

#### Scenario: Side box where the template asks for one

- **WHEN** «Atmosfera» has «Side column» on and holds a
  `[!riquadro|laterale] Suoni`
- **THEN** the checks report no `callout.place` for it, while the same box
  in «Atmosfera» with «Side column» off is reported

### Requirement: Problems from the game system

The checks SHALL warn, never block, when: the front matter names a system
that does not exist (`system.unknown`, on the front matter key); a sheet of a
kind lacks a required field (`sheet.field.required`, on the sheet heading;
the sheet then gets no threat box); a field's value cannot be read by its
block (`sheet.value.invalid`, on the field; the field then prints as
written). Missing recommended fields SHALL give no problem.

#### Scenario: Unknown system

- **WHEN** an adventure's front matter says `sistema: Altro`
- **THEN** a warning with code `system.unknown` names «Altro», and its
  sheets are plain text

#### Scenario: Required field missing

- **WHEN** a Kulthos sheet has `Tipo: Minaccia` and no `Grado`
- **THEN** a warning with code `sheet.field.required` names `Grado`, and the
  sheet gets no threat box

#### Scenario: Value outside the table

- **WHEN** a Kulthos sheet writes `Grado: Mitica`
- **THEN** a warning with code `sheet.value.invalid` says «Mitica» is not in
  the table «Gradi»

### Requirement: Reading a campaign

The package SHALL read a campaign's document with its campaign template
into its front matter, the text before the first `##`, and its `##`
sections in document order, each with its heading, its source range,
whether the template lists it, its PDF options and its blocks with their
source ranges. A `### X. Name` heading whose X is one to three capital
letters followed by a number SHALL be a subheading with the ID X and the
name; other `###` and deeper headings SHALL be subheadings without an ID.
Reading a campaign SHALL report no problems: campaigns are not checked.

#### Scenario: A front with an ID

- **WHEN** «## Fronti» holds `### F1. La Compagnia` and `### Note`
- **THEN** the section's blocks hold a subheading with ID «F1» and name «La
  Compagnia», and one with no ID named «Note»

#### Scenario: Unknown section

- **WHEN** a campaign on «Campagna» v2 has «## Appunti del master»
- **THEN** it is read as a section the template does not list, printed and
  flowing

### Requirement: Column marks in the text

The parser SHALL read a column mark, one word in braces, at the end of a level-2 heading and directly after the bold label of a block field or of the revelations list when nothing else follows in the paragraph. `{laterale}` SHALL mean the side column and `{principale}` the main
column, compared trimmed and without regard to case. The mark SHALL NOT be
part of the heading's or the label's name: sections and fields SHALL match
the template without it, and the model SHALL hold the mark's word, its
column and its position on the section, the field or the revelations label.
A marked label SHALL stay a block field and keep the list or table after
it. Braces in an inline field, in a level-3 heading, in a list item or
holding more than one word SHALL stay text, and a campaign document SHALL
have no marks.

#### Scenario: A mark on a section

- **WHEN** the document has `## Orologio {laterale}`
- **THEN** the section is «Orologio» with the role `clock`, its heading
  reads «Orologio», and its mark is the side column

#### Scenario: A mark on a block field

- **WHEN** a scene has `**Da non perdere qui** {principale}` followed by a
  list
- **THEN** the field is a block field holding the list, its mark is the
  main column, and no `content.unplaced` is reported for the list

#### Scenario: No mark

- **WHEN** the document has `## Orologio` and `**Da non perdere qui**`
- **THEN** both parse as before, with no mark

#### Scenario: Braces in an inline field

- **WHEN** a scene has `**In gioco:** {laterale}`
- **THEN** the field is inline with the text `{laterale}` and no mark

### Requirement: Column settings in a template

An adventure template SHALL accept an optional column, `main` or `side`, on the sections with the roles `reminders`, `clock` and `truths`, on the revelations list of the overview, and on the scene fields with the roles `mustHave`, `happens`, `cast` and `clues`. An absent column SHALL read as the
default: side for `reminders`, the revelations, `mustHave` and `cast`; main
for `clock`, `truths`, `happens` and `clues`. A column on any other section
or scene field, or in a campaign template, SHALL be refused with the
property's path. The effective column of a part SHALL be the column of its
mark when the mark's word is known, else the template's column, else the
default. The changes between two templates SHALL list each part whose
column differs.

#### Scenario: Built-in defaults

- **WHEN** the built-in «Avventura» version 1 is read
- **THEN** «Da non perdere stasera», the revelations, «Da non perdere qui»
  and «Chi c'è» read as the side column, «Orologio», «Verità del mondo»,
  «Cosa succede da sé» and «Indizi qui» as the main column, and the
  template's data has no column key

#### Scenario: A column where none belongs

- **WHEN** a template sets a column on «Indizi»
- **THEN** the template is refused at `sections[n].pdf.column`

#### Scenario: The mark wins

- **WHEN** the template sets «Orologio» to the side column and the document
  has `## Orologio {principale}`
- **THEN** the effective column of the clock is the main column

#### Scenario: A column change is listed

- **WHEN** two versions of a template differ only in the column of «Chi c'è»
- **THEN** the changes hold one entry for the field «Chi c'è», with the
  detail `column`, from `side` to `main`

### Requirement: Column mark warnings

The checks SHALL report, as warnings that change nothing in the PDF, a mark whose word is not a column and a mark on a part that takes no column. A mark with an unknown word on a part that takes a column SHALL be
`column.unknown`, at the mark, and the part SHALL print where the template
says. A mark on a section or a block field that takes no column, and one of
the two known words in braces at the end of a scene heading, SHALL be
`column.ignored`.

#### Scenario: Unknown word

- **WHEN** the document has `## Verità del mondo {latterale}`
- **THEN** a warning with code `column.unknown` at the mark says «Unknown
  column «latterale»: write principale or laterale. Until then this part
  prints where the template says.»

#### Scenario: A part without a column

- **WHEN** the document has `## Indizi {laterale}`
- **THEN** a warning with code `column.ignored` points at the mark, and the
  section is still «Indizi»

#### Scenario: Known words give no warning

- **WHEN** the document has `## Orologio {laterale}` and
  `**Chi c'è** {principale}`
- **THEN** no problem with a code starting `column.` is reported

### Requirement: Numbers of tokens match their words

In a document whose game system names a token mark, the checks SHALL warn
(`system.tokens`) when a word of one of the system's tables is followed, with
only spaces between, by a bracket that holds one number of tokens different
from the number the table gives that word. The longest matching word SHALL be
the one compared. The warning SHALL sit on the bracket and name the word, the
number written and the number expected. A word with no bracket after it, a
bracket with no such word before it, text in code, the front matter and the
appendix SHALL NOT be checked. A document of a system without a token mark
SHALL get no such warning.

#### Scenario: A wrong number

- **WHEN** a Not the End place writes «Forzare la porta è difficile (3 b)»
- **THEN** a warning with code `system.tokens` names «difficile», 3 and 4

#### Scenario: Danger and its exception

- **WHEN** a Not the End challenge writes «Entrare è difficile (4 b) e
  abbastanza pericoloso (esci di scena estraendo 3 b). Diventa facile (2 b)
  se qualcuno apre dall'interno»
- **THEN** there is no `system.tokens` warning

#### Scenario: The longest word

- **WHEN** a Not the End document writes «è quasi impossibile (6 b)»
- **THEN** there is no `system.tokens` warning

#### Scenario: Ordinary Italian

- **WHEN** a Not the End document writes «è difficile capire che cosa vuole»
- **THEN** there is no `system.tokens` warning

#### Scenario: Another system

- **WHEN** a Kulthos document writes «è difficile (3 b)»
- **THEN** there is no `system.tokens` warning

### Requirement: Challenge settings in a template

An adventure template SHALL accept a section with the role `challenges`, a
challenge id prefix (`ids.challenge`), a list of challenge fields
(`challengeFields`), each with a label, a form (inline or block), a
requirement and an optional role (`where` or `tests`), unit words for scenes
and for challenges (`units`), and `challenge` among the places of a callout.
All of them SHALL be optional, except that a template with the role
`challenges` and no challenge prefix SHALL be refused. A challenge prefix equal
to the scene prefix, and two challenge fields with the same label, role or
uid, SHALL be refused with the path of the entry. A template without the role
SHALL read every document as before. The built-in templates SHALL NOT have
the role.

#### Scenario: The role without a prefix

- **WHEN** a template gives «Sfide» the role `challenges` and sets no
  `ids.challenge`
- **THEN** it is refused at `ids.challenge`

#### Scenario: The same prefix twice

- **WHEN** a template sets both prefixes to `S`
- **THEN** it is refused at `ids.challenge`

#### Scenario: A page option on the challenges section

- **WHEN** a template sets `newPage` on the section with the role `challenges`
- **THEN** it is refused at `sections.<n>.pdf.newPage`

### Requirement: Challenges have ids and fields

The parser SHALL start a challenge at each level-3 heading with the challenge
prefix, a number, a full stop and a name, under the section with the role
`challenges`. A heading without an id SHALL still start one, with the warning
`challenge.id.missing`. Each paragraph that starts with a bold label SHALL be
a field, known or not to the template. The paragraphs, lists and tables after
a field SHALL belong to it, in order, until the next label. Callouts SHALL be
kept as the challenge's boxes. Content before the first field that is neither
a callout nor an image, a table included, SHALL be reported as `content.unplaced`. No clue and no
reactions table SHALL be read in a challenge.

#### Scenario: The sample's challenges

- **WHEN** «L'acqua sale» is read with a template that gives «Sfide» the role
  `challenges` and the prefix `S`
- **THEN** the model holds the challenges S1, S2 and S3, and no error is
  reported

#### Scenario: Prose under a label

- **WHEN** a challenge writes `**Approfondimenti**` and then a paragraph
- **THEN** the paragraph belongs to «Approfondimenti» and no problem is
  reported

#### Scenario: Content before the first field

- **WHEN** a challenge opens with a plain paragraph before any label
- **THEN** a `content.unplaced` problem points at it

#### Scenario: The same text in a scene

- **WHEN** a scene writes a bold block label and then a paragraph
- **THEN** the paragraph is reported as `content.unplaced`, as before

### Requirement: References to challenges resolve

A reference SHALL resolve to a challenge when its target is the id of one and
matches no sheet, and to several when it is a list of their ids separated by
commas. A list with an id that names no challenge SHALL be an unresolved
reference. References written in a challenge SHALL be read too. Neither a
reference to a challenge nor one written in a challenge SHALL give
`ref.threat.outside`.

#### Scenario: One challenge

- **WHEN** a place writes `→ Sfide: S1` and S1 is a challenge
- **THEN** the reference resolves to S1 and no problem is reported

#### Scenario: A list

- **WHEN** a place writes `→ Sfide: S1, S3`
- **THEN** the reference resolves to S1 and S3

#### Scenario: An unknown id in a list

- **WHEN** a place writes `→ Sfide: S1, S9` and there is no S9
- **THEN** an error with code `ref.unresolved` points at the reference

### Requirement: Challenge problems

The checks SHALL report a repeated challenge id (`challenge.id.duplicate`), an
error; a missing challenge field (`challenge.field.missing`), an error when it
is required and a warning when it is recommended; a challenge with no
read-aloud when the template allows one in challenges
(`challenge.readaloud.missing`), a warning; a word in the field with the role
`where` that looks like a scene id and names no scene
(`challenge.where.unknown`), a warning; and a label that starts a line inside
another paragraph (`field.blank-line`), an error. A label the template does
not know SHALL give no problem, and neither SHALL a column mark. A callout in
a challenge SHALL be checked for its type, its place and its title, and not
for its number. A plain quote in a challenge SHALL be a warning
(`callout.quote.plain`), as in a scene. Problems in a challenge SHALL carry its id.

#### Scenario: A field of one's own

- **WHEN** a challenge writes `**Indizi sonori**` and a list, and the template
  has no such field
- **THEN** no problem is reported

#### Scenario: No read-aloud

- **WHEN** a challenge has no read-aloud, and the template allows one there
- **THEN** a warning with code `challenge.readaloud.missing` names the
  challenge, and no `callout.count` problem is reported

#### Scenario: A plain quote

- **WHEN** a challenge holds a blockquote without a callout type
- **THEN** a warning with code `callout.quote.plain` points at it and carries
  the challenge's id

#### Scenario: A place that is not there

- **WHEN** a challenge writes `**Dove:** L9.` and the document has the places
  L1 to L5
- **THEN** a warning with code `challenge.where.unknown` names L9

#### Scenario: A wrong number of tokens

- **WHEN** the challenge S1 of a Not the End document writes «è difficile
  (3 b)»
- **THEN** the `system.tokens` warning carries the id S1
