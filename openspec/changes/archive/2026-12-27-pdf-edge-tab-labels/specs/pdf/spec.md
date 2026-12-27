## ADDED Requirements

### Requirement: Adventure tab names

The first edge tab of an adventure's PDF SHALL read the front matter key
`linguetta`, or «Apertura» when the key is missing or empty. The tab of the
references SHALL read the first word of the heading the template gives the
sheets section. The footer and the review's thumbnails SHALL name these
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

## MODIFIED Requirements

### Requirement: Campaign tabs and footer

A campaign's pages SHALL carry an edge tab for each section that starts a
page, up to twelve, labelled with the first word of its title, with the
current section's tab filled and none filled before the first. The footer
SHALL show the title and the section the page opens in, then the author,
the copyright and the short licence when set, then the page number. The
review's thumbnails SHALL be labelled with the section in progress.
A tab's name wider than its tab SHALL print smaller, inside the tab.

#### Scenario: Tabs

- **WHEN** a campaign on «Campagna» v2 is printed
- **THEN** every page shows the tabs «Fronti», «PNG», «Archi» and «Fili», and
  page 1 has none filled

#### Scenario: A page that opens inside a section

- **WHEN** «Fronti» runs onto page 3 and «Fazioni» starts lower on it
- **THEN** page 3's footer reads «<title> · Fronti» and its «Fronti» tab is
  filled

#### Scenario: A long tab name

- **WHEN** a section that starts a page is titled «Controrivoluzionari in
  città»
- **THEN** its tab reads «Controrivoluzionari», in smaller type, inside the
  tab
