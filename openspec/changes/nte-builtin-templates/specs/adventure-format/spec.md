## ADDED Requirements

### Requirement: A challenge prefix that starts with the scene prefix

A template SHALL be free to use a challenge prefix that starts with the scene
prefix, as `SF` starts with `S`. Every reader SHALL tell the two apart by the whole prefix followed by a number:
headings, references, appendix rows, the field with the role `where`, the
targets of the connector and the next free number.

#### Scenario: One document with both

- **WHEN** a document on «Avventura Not the End» has the scenes S1 and S2 under
  «Scene» and the challenge SF1 under «Sfide», and S1 writes `→ Sfide: SF1`
- **THEN** the model holds two scenes and one challenge, the reference resolves
  to SF1, and no problem names a missing or repeated id

#### Scenario: The next numbers

- **WHEN** that document gets a new scene and a new challenge
- **THEN** they are S3 and SF2

#### Scenario: The appendix

- **WHEN** its appendix has the rows `### S1.` and `### SF1.` with the titles of
  the two units
- **THEN** each row belongs to its own unit

## MODIFIED Requirements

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
aperti on a new page), the adventure templates `open-world-nte` version 1 and
`avventura-nte` version 1 for Not the End, and the built-in game systems. Built-in templates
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

#### Scenario: The built-ins for Not the End

- **WHEN** the registry is asked for `{ id: "open-world-nte", version: 1 }` and
  `{ id: "avventura-nte", version: 1 }`
- **THEN** it answers «Open world Not the End» and «Avventura Not the End», both
  of the kind `adventure` with the system «Not the End», and the default of the
  kind `adventure` stays `avventura` version 1

### Requirement: Revelations and clues agree

The model SHALL read revelations (`- **R1.** …` under `**Rivelazioni**`),
clues written in scenes (`- **I1.** text (R1)`), the clue tracker and the scene
map. These SHALL be errors: a revelation with fewer clues than the
template's minimum (three in «Avventura», one in the built-ins for Not the End); a clue
pointing at a missing revelation or scene; a tracker clue written in no scene;
a scene missing from the map or a map row without a scene; `Indizi qui` with
clue numbers but no text. These SHALL be warnings: all clues of a revelation in
fewer scenes than the template's minimum (two in «Avventura», one in the built-ins for Not the End); a tracker clue not written in the scene the tracker gives. A minimum of zero SHALL turn
its check off.

#### Scenario: Too few clues

- **WHEN** R2 is linked by two clues in the tracker
- **THEN** an error with code `clue.revelation.count` says R2 has 2 clues
  (minimum 3)

#### Scenario: Minimum of zero

- **WHEN** a template's minimum of clues per revelation is 0 and R2 has none
- **THEN** no `clue.revelation.count` problem is reported

#### Scenario: A template without a clue table

- **WHEN** a document on «Avventura Not the End» has R1 under «Rivelazioni»
  and one clue written in S1 that names R1
- **THEN** no problem with a code starting `clue.` is reported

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
SHALL read every document as before. Of the built-ins, «Open world Not the
End» and «Avventura Not the End» SHALL have the role; «Avventura» and
«Campagna» SHALL NOT.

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

#### Scenario: The built-ins with challenges

- **WHEN** the built-in templates are read
- **THEN** `open-world-nte` has the challenge prefix `S` beside the scene prefix
  `L`, `avventura-nte` has `SF` beside `S`, and no other built-in has a
  challenge prefix, challenge fields or unit words
