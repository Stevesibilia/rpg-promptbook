## ADDED Requirements

### Requirement: Adventure tab names

The first edge tab of an adventure's PDF SHALL read the front matter key
`linguetta`, or «Apertura» when the key is missing or empty. The tab of the
references SHALL read the first word of the heading the template gives the
sheets section. The footer and the review's thumbnails SHALL name these
parts from the same texts. A name wider than its tab SHALL print smaller,
inside the tab.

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
