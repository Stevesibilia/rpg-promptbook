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
