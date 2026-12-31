## MODIFIED Requirements

### Requirement: PDF of an adventure

The app SHALL build the PDF of an adventure or one-shot from its document,
in the browser, with the Typst template ported from `impagina-avventura`:
cover and opening, the night, strong start and scene map, rules, one scene
per page start with edge tabs, and the references (clues, NPCs, sheets with
threat boxes, pregenerated). After the opening, which is always first, these
parts SHALL print in the order their sections stand in the document. The
clues, the NPCs, the sheets and the preparation SHALL each print where they
stand; when they follow each other they SHALL print as one part. The edge
tabs SHALL follow the printed order. References to a sheet SHALL print the
sheet's
page number. The seed, the inspiration items and the research notes SHALL
NOT be printed. Two builds of the same text with the same options SHALL
give the same bytes.

#### Scenario: Sabaoth

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built with the default
  options
- **THEN** it has no build error, and each of its scenes starts on a new
  page with its tab marked

#### Scenario: Reference to a sheet

- **WHEN** a scene says `→ Schede: Tenente Donato`
- **THEN** the PDF prints «Tenente Donato, p. N» with the page of that sheet

#### Scenario: The classic order

- **WHEN** the PDF of «L'Ancora di Sabaoth», whose sections stand in the
  built-in template's order, is built
- **THEN** it has the same bytes as before the parts followed the document

#### Scenario: NPCs before the places

- **WHEN** a template puts the section with the role of the NPCs before the
  scenes and the sheets after them, and a document follows it
- **THEN** the PDF prints the NPCs before the first scene and the sheets
  after the last

#### Scenario: A section between two parts

- **WHEN** that document has «## Rivelazioni», a section without a role,
  between the NPCs and the scenes
- **THEN** the PDF prints «Rivelazioni» after the NPCs and before the first
  scene
