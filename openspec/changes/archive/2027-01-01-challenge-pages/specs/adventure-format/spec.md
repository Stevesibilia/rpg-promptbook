## MODIFIED Requirements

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

## ADDED Requirements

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
