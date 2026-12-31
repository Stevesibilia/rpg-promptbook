## MODIFIED Requirements

### Requirement: Sheets hold threat data in their own keys

Under `## Schede`, each `### Name` SHALL be a sheet whose bullet items with
bold keys are its fields. When the front matter names a game system and the
sheet's `Tipo` names one of its sheet kinds, the sheet's fields SHALL be read
by that kind's blocks; otherwise the sheet is plain text. A type that names
no kind and begins with a kind's name followed by more words SHALL be a
warning (`sheet.kind.near`) on the type field, naming the kind; it SHALL
offer a fix only when the remaining words are one value of the kind's
required choice, not yet written on the sheet, or when nothing remains. Any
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
