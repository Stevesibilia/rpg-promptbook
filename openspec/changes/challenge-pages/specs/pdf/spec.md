## ADDED Requirements

### Requirement: Challenge pages

Each challenge SHALL start a page, where its section stands in the document.
The page SHALL print the id and the title as a scene's page does, then the
read-alouds full width, then the fields in the order written, those the
template does not know included, then the handouts and the boxes.
The field with the role `where` and the side boxes SHALL print in the side
column; without either, the page SHALL have no side column. A `where` that is
only the id of a scene of the document SHALL print that scene's id and title.
Each challenge with an id SHALL have its own edge tab, in the printed order,
and the footer SHALL name the challenge. The review's thumbnails and the layout
checks SHALL treat a challenge as a scene.

#### Scenario: A challenge of the sample

- **WHEN** the PDF of a document with the challenge S1, «Ettore Brusa», is
  built
- **THEN** S1 starts a page with its tab marked, the footer reads «S1. Ettore
  Brusa», and «Approfondimenti» prints under its heading with its paragraph

#### Scenario: Where it happens

- **WHEN** S1 says `**Dove:** L3.` and L3 is «Il cantiere della diga»
- **THEN** the side column prints «Dove» with «L3. Il cantiere della diga»

#### Scenario: More than one place

- **WHEN** S3 says `**Dove:** L3, venerdì notte. Prima di allora, L1.`
- **THEN** the side column prints that text as written

#### Scenario: A short challenge

- **WHEN** S2 ends in the top half of its page and S3 starts on the next one
- **THEN** the review lists that half of S2's page is empty

### Requirement: Links to a challenge

A reference that resolves to challenges SHALL print as an arrow and their ids,
without the marker's words and without a page number, each id linked to its
challenge's page. When the challenges do not print, the ids SHALL print
without a link.

#### Scenario: From a place to its challenge

- **WHEN** a place says `→ Sfide: S1`
- **THEN** the PDF prints «→ S1», linked to the page of S1

#### Scenario: Several challenges

- **WHEN** a place says `→ Sfide: S1, S3`
- **THEN** the PDF prints both ids, each linked to its own page

#### Scenario: The section left out

- **WHEN** the template leaves the challenges section out of the PDF
- **THEN** the place prints «→ S1» without a link, and the PDF has no build
  error

### Requirement: The unit word of a page

The header of a scene's or a challenge's page SHALL print the unit word the
template sets for it, at the right, small, grey and in upper case. A
template without unit words SHALL print as before, byte for byte.

#### Scenario: Places and challenges

- **WHEN** a template sets «Luogo» for scenes and «Sfida» for challenges
- **THEN** the header of L3 prints «LUOGO» and the header of S1 prints «SFIDA»

#### Scenario: Sabaoth

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built
- **THEN** it has the same bytes as before the change

## MODIFIED Requirements

### Requirement: Adventure tab names

The first edge tab of an adventure's PDF SHALL read the front matter key
`linguetta`, or «Apertura» when the key is missing or empty. The tab of the
references SHALL read the first word of the heading the template gives the
sheets section. Clues and NPCs that print before the scenes, with no sheets
and no pregenerated characters beside them, SHALL have no such tab: they
SHALL stay under the tab before them, and the footer SHALL read their first
heading. The footer and the review's thumbnails SHALL name these
parts from the same texts, whole. A `linguetta` that YAML reads as a number
or a boolean SHALL name the tab with that value as text.

A name of several words SHALL wrap inside its tab. It SHALL print smaller
only when its longest word is wider than the tab, or its lines are taller.

The pages of a scene with an id SHALL light that scene's own tab, also when
another tab has the same name.

#### Scenario: No name set

- **WHEN** an adventure without `linguetta` is printed
- **THEN** the first tab and the opening pages' footer read «Apertura»

#### Scenario: Name set

- **WHEN** the front matter has `linguetta: Giorno`
- **THEN** the first tab and the opening pages' footer read «Giorno»

#### Scenario: Renamed sheets section

- **WHEN** the template names its sheets section «Sfide»
- **THEN** the last tab reads «Sfide» and the footer of its pages
  «Sfide e riferimenti»

#### Scenario: Name of several words

- **WHEN** the front matter has `linguetta: Dal 24 giugno`
- **THEN** the first tab reads «Dal 24 giugno» on two lines, at the size of a
  short name, and the footer reads it whole

#### Scenario: Numeric name

- **WHEN** the front matter has `linguetta: 1890`
- **THEN** the first tab reads «1890»

#### Scenario: Two scenes with the same id

- **WHEN** two scenes have the id `S2`
- **THEN** the pages of the first light the first `S2` tab, and the pages of
  the second light the second

#### Scenario: NPCs before the places, and no sheets

- **WHEN** a document has the NPCs before its places, the challenges after them
  and no sheets
- **THEN** no tab reads «Schede», and the NPCs' page keeps the first tab, with
  the heading of the NPCs in the footer
