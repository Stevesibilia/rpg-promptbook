# pdf Specification

## Purpose

The PDF of an adventure or one-shot, built in the browser with Typst: its preview, review, layout checks, print options, save and print.

## Requirements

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

### Requirement: Footer and cover

Every page footer SHALL show the title and the current section, then the
author, the copyright and the short licence when the front matter sets
them, then the page number. The cover SHALL show the author, the copyright
and the licence in full, with the licence's link for an SPDX id. A `CC-`
SPDX id SHALL print in its short form («CC BY-NC-SA 4.0»); free text SHALL
print as written; a missing key SHALL leave its part out.

#### Scenario: Creative Commons licence

- **WHEN** the front matter has `autore: Stefano Sibilia` and
  `licenza: CC-BY-NC-SA-4.0`
- **THEN** every footer shows «Stefano Sibilia · CC BY-NC-SA 4.0», and the
  cover links `https://spdx.org/licenses/CC-BY-NC-SA-4.0.html`

### Requirement: PDF preview pane

The project page of every project SHALL have a **PDF** button in the top bar
that opens a pane in place of the inspector, showing the page under the
cursor and rebuilt while the user types. Its header SHALL read «PDF preview
· page N of M · follows the cursor», with «Review» and close. A build error
SHALL show «The PDF could not be built.» with the error's message. In a
campaign, while the cursor is in a section that does not print, the header
SHALL read «PDF preview · the appendix is not printed» for the appendix and
«PDF preview · «X» is not printed» for a section left out, and the page
shown SHALL be dimmed.

#### Scenario: Follows the cursor

- **WHEN** the pane is open and the user moves the cursor from S1 to S4
- **THEN** the pane shows the page where that text of S4 is printed

#### Scenario: Campaign pane

- **WHEN** the user opens a campaign and presses **PDF**
- **THEN** the pane shows the campaign's PDF, following the cursor

#### Scenario: Cursor in the appendix

- **WHEN** the cursor is under «## Appendice: stile visivo e sonoro» in a
  campaign on «Campagna» v2
- **THEN** the header reads «PDF preview · the appendix is not printed» and
  the page is dimmed

### Requirement: PDF review

⌘⇧P, the pane's «Review» and the palette SHALL open the whole PDF full
screen: page thumbnails labelled with their section, single page, spread or
fit width, zoom, layout checks, options, «Save PDF» and «Print…». Esc and
«← Editor» SHALL close it. Double-clicking a page in the review or the pane
SHALL put the cursor in the editor on the text printed there.

#### Scenario: Jump to the text

- **WHEN** the user double-clicks the read-aloud on S2's page in the review
- **THEN** the review closes and the cursor is in S2's read-aloud in the
  editor

#### Scenario: Save

- **WHEN** the user clicks «Save PDF»
- **THEN** the browser downloads a PDF named after the project's title,
  built with the current options

#### Scenario: Print

- **WHEN** the user clicks «Print…»
- **THEN** the PDF opens in a new tab, ready to print from the browser

### Requirement: Layout checks

The review SHALL list as warnings a scene whose end leaves more than half
of its last page empty before the next scene's page, and a scene running to
three pages or more, each with its scene and pages; for a campaign, the
sections that start a page after the twelfth tab, with the page of the
first one. Clicking one SHALL show its page, and its thumbnail SHALL carry
a mark. These checks SHALL NOT join the editor's problems.

#### Scenario: Short scene

- **WHEN** S2 ends in the top half of page 7 and S3 starts on page 8
- **THEN** the review lists «Half of page 7 is empty: S2 ends early»

#### Scenario: Too many tabs

- **WHEN** a campaign's template starts fourteen sections on a new page
- **THEN** the thirteenth and fourteenth print without a tab, and the review
  lists one check on the thirteenth's page

### Requirement: Print options

The review SHALL offer paper (A4 or Letter), ink saver (tints removed),
pregenerated sheets (on or off, adventures and one-shots only) and the
template (the project's, by name and version, not changeable), kept per
project on the device. Changing one SHALL rebuild the preview, and Save and
Print SHALL use them.

#### Scenario: Letter paper

- **WHEN** the user picks Letter
- **THEN** the pages in the review and the saved PDF are US Letter

#### Scenario: Campaign options

- **WHEN** the user opens the review of a campaign on the built-in «Campagna»
  v2
- **THEN** the options are Paper, Ink saver and Template «Campagna v2», with
  no «Pregenerated sheets»

### Requirement: PDF engine loading

The PDF engine SHALL load only when a PDF is first opened on a page, with
«Loading the PDF engine…» shown until it is ready. The server SHALL allow
WebAssembly in its content security policy, serve compressed copies of the
web build's files to clients that accept them, and let browsers cache
hashed assets for a year.

#### Scenario: Editor without PDF

- **WHEN** the user opens a project and never opens the PDF
- **THEN** the browser does not download the PDF engine

### Requirement: Every read-aloud prints

The PDF SHALL print every read-aloud callout of a scene in the scene's
read-aloud place, in the order written, and every read-aloud of «Inizio
forte» in that section, in order. Double-clicking any of them in the review
SHALL jump to that callout in the editor.

#### Scenario: Two read-alouds in a scene

- **WHEN** S2 has two `[!leggi]` callouts
- **THEN** S2's page shows both read-aloud boxes, one after the other, in
  the read-aloud place

#### Scenario: Two read-alouds in «Inizio forte»

- **WHEN** «Inizio forte» has two `[!leggi]` callouts
- **THEN** the PDF shows both, in order, styled as read-alouds

### Requirement: Rules page

«Regole della notte» SHALL start on a new page and print like a scene page:
its text in the main column and its `[!riquadro|laterale]` boxes, in the
order written, in the side column. When the section holds no side box, its
text SHALL run the full width of the page.

#### Scenario: Rules with a side box

- **WHEN** «Regole della notte» holds three paragraphs and a
  `[!riquadro|laterale] Promemoria`
- **THEN** the paragraphs print in the main column and «Promemoria» in the
  side column beside them

#### Scenario: Rules without a side box

- **WHEN** «Regole della notte» holds only paragraphs
- **THEN** they print full width, with no empty column

### Requirement: Own sections print

A section the template defines without a role SHALL print in the PDF
unless its template leaves it out. It SHALL print at the end of the part
that holds the nearest role section before it in the document (the cover
when there is none), in document order, under the template's heading for
it. By default it SHALL start a new page. With «Side column» on, its
`[!riquadro|laterale]` boxes SHALL print in the side column beside its
text; without a side box, its text SHALL run the full width. A section the
template does not know SHALL NOT print.

#### Scenario: An own section after the strong start

- **WHEN** a template adds «Atmosfera», and a project's document has
  «## Atmosfera» with a paragraph after «## Inizio forte»
- **THEN** the PDF prints «Atmosfera» and its paragraph on a new page right
  after the start page, before «Regole della notte» and the scenes

#### Scenario: No new page

- **WHEN** «Atmosfera» has «New page» off
- **THEN** it prints on the start page, under «Mappa delle scene», when it
  fits

#### Scenario: Side column

- **WHEN** «Atmosfera» has «Side column» on and holds two paragraphs and a
  `[!riquadro|laterale] Suoni`
- **THEN** the paragraphs print in the main column and «Suoni» in the side
  column beside them

#### Scenario: Unknown heading

- **WHEN** a document has «## Appunti», which its template does not name
- **THEN** the PDF does not print it, and the checks report
  `section.unknown` as before

### Requirement: Sections left out

A section its template marks «Left out» SHALL NOT print, with what belongs
to it: «A colpo d'occhio» takes its revelations and side boxes, «Scene»
every scene page, «Schede» the sheets and «Pregenerati». References to a
sheet that does not print SHALL print as text without a page number. A part
with nothing left to print SHALL NOT print its heading or its page. The
appendix SHALL never print.

#### Scenario: Leave out «Prima della sessione»

- **WHEN** the template leaves out «Prima della sessione»
- **THEN** the PDF has no «Prima della sessione» page and no build error

#### Scenario: Leave out the sheets

- **WHEN** the template leaves out «Schede» and a scene says
  `→ Schede: Tenente Donato`
- **THEN** the PDF prints no sheet, the scene prints «Tenente Donato»
  without a page number, and the build has no error

#### Scenario: Built-in unchanged

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built with the built-in
  template and the default options
- **THEN** its bytes are the same as before this change

### Requirement: Threat boxes by sheet kind

The PDF SHALL print each sheet with a kind cited under a scene's `Chi c'è`,
with no required field missing, in that scene as a threat box drawn from its
kind: the sheet's name; a subtitle of the kind's name and its subtitle
fields; its quote fields; then its row fields in the kind's order, each
drawn by its block (boxes in groups, marked boxes filled, numbered boxes,
clocks, stat rows, lists, rows with tokens, write-in lines); and «scheda
completa, p. N» when the sheets print. A field that cannot be read SHALL
print as written. A boxes or clock field shown only in the full sheet SHALL
draw its marks in the full sheet under «Schede».

#### Scenario: Kulthos unchanged

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built with each of the four
  option sets of the layout tests
- **THEN** its text equals the text built before this change, and its
  threat boxes differ only in the tighter leading of wrapped talents

#### Scenario: An Outgunned boss

- **WHEN** a scene's `Chi c'è` cites the Boss «Don Varga» with
  `Grinta: 10 (8, 10)`, `Difesa: Critico` and two talents
- **THEN** its threat box shows «Boss», ten Grinta boxes with the 8th and
  10th filled, the Difesa row and both talents

#### Scenario: Every built-in kind prints

- **WHEN** an adventure for each built-in system cites one sheet of each of
  its sheet kinds
- **THEN** each PDF builds without error, with one threat box per sheet

### Requirement: PDF of a campaign

The app SHALL build the PDF of a campaign from its document, in the browser,
with the Typst template «campagna». It SHALL print every `##` section in
document order, whether or not the template lists it, except the appendix
and the sections the template leaves out; linked adventures SHALL NOT be
printed. A section the template lists SHALL print under the template's
heading. The front matter's `sistema` and `formato` SHALL print on the line
above the title when set; the title SHALL come from the title key, else the
project's title; `autore`, `copyright` and `licenza` SHALL print on the
credits line and in the footer as the adventure prints them. Two builds of
the same text with the same options SHALL give the same bytes. «Save PDF»
SHALL name the file after the project's title.

#### Scenario: Sections in document order

- **WHEN** a campaign on «Campagna» v2 has «## Premessa», «## Appunti del
  master», «## Fronti» and «## Appendice: stile visivo e sonoro», in that
  order
- **THEN** the PDF prints Premessa, then «Appunti del master» flowing after
  it, then Fronti on a new page, and not the appendix

#### Scenario: Save a campaign

- **WHEN** the user clicks «Save PDF» in the review of «Prima che arrivi la
  legge»
- **THEN** the browser downloads `prima-che-arrivi-la-legge.pdf`

#### Scenario: Desktop offline

- **WHEN** the desktop app is offline and the user opens a campaign's PDF
- **THEN** the PDF builds as it does online

### Requirement: Campaign pages

Page 1 of a campaign's PDF SHALL print the line above the title, the title,
the credits line, then a box «In questa campagna» listing every printed
section in three columns with its page number, a ▸ before each section that
starts a page. Sections SHALL flow under the adventure's section heading; a
section whose template sets «New page» SHALL start a page. A `### X. Name`
subheading whose X is one to three capital letters and a number SHALL print
the ID large in the accent colour beside the name, as a scene's header, and
stay with the block after it; other subheadings SHALL print as small
headings. A paragraph whose only formatted text is bold SHALL print it as a
label; task lists SHALL print drawn checkboxes; tables SHALL print as the
adventure's, smaller from six columns; quotes and callouts SHALL print in
the tinted quote box. Paper and ink saver SHALL apply as for adventures.

#### Scenario: Contents

- **WHEN** a campaign on «Campagna» v2 fills its twelve printed sections
- **THEN** page 1 lists the twelve with their pages, with ▸ before Fronti,
  PNG ricorrenti, Archi and Fili aperti

#### Scenario: Front with an ID

- **WHEN** «## Fronti» holds `### F1. La Compagnia` with `**Obiettivo:** …`
  and a task list
- **THEN** the PDF prints «F1» large beside «La Compagnia», «OBIETTIVO:» as a
  label, and a checkbox before each task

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

### Requirement: Placement of the night and scene parts

The PDF of an adventure SHALL print each night part («Da non perdere stasera», the revelations, «Orologio», «Verità del mondo») and each of the scene fields with the roles `mustHave`, `happens`, `cast` and `clues` in its effective column: the column of its mark in the text, else the column its template sets, else the default. On the night page the main
column SHALL hold its parts in the order of the text; the side column SHALL
hold «Da non perdere stasera» first, then its other parts in the order of
the text, then the side boxes. On a scene page each column SHALL hold its
fields in the order `mustHave`, `happens`, `cast`, `clues`: in the main
column after the read-alouds and before the handouts, in the side column
before the threat boxes and the side boxes. A part in the side column SHALL
print in the side column's look, and a part in the main column under a
heading as its neighbours there. A mark on a scene field SHALL move that
field in that scene only. A mark SHALL never be printed.

#### Scenario: A mark moves a section

- **WHEN** a document on the built-in template has `## Orologio {laterale}`
- **THEN** the PDF prints «Orologio» as a box in the side column of the
  night page, under «Da non perdere stasera», and the text `{laterale}` appears
  nowhere in the PDF

#### Scenario: A mark moves a field in one scene

- **WHEN** S1 has `**Da non perdere qui** {principale}` and S2 has
  `**Da non perdere qui**`
- **THEN** S1 prints «Da non perdere qui» in the main column under its
  read-aloud, and S2 prints it as a box in the side column

#### Scenario: The template moves a part

- **WHEN** a template sets the revelations to the main column and the
  document has no mark
- **THEN** the PDF prints «Rivelazioni» under a heading in the main column
  of the night page

#### Scenario: Built-in unchanged

- **WHEN** the PDF of «L'Ancora di Sabaoth» is built with the built-in
  template and each recorded set of options
- **THEN** its bytes are the same as before this change

### Requirement: No automatic placement

The PDF SHALL NOT move a part to another column, nor break a side box across pages, when the part does not fit: a part prints in its effective column. When the side column of a night page or of a scene page has no
part, no side box and no threat box, the main column SHALL print the full
width of the page.

#### Scenario: A long list in the side column

- **WHEN** the revelations are in the side column and their box does not
  fit under the overview
- **THEN** the box prints whole on the next page, in the side column

#### Scenario: Everything in the main column

- **WHEN** every night part of a document is in the main column and the
  overview has no side box
- **THEN** the night parts print the full width of the page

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

### Requirement: Numbers of tokens in running text

The PDF SHALL print a number of tokens in running text as the number followed
by one drawn token, a filled dot of the text's colour, in place of the mark,
when the document's game system names a token mark. The number and its token
SHALL stay on one line. Text in code, headings, the table of contents and the
edge tabs SHALL print as written. The PDF of a document whose system has no
token mark SHALL NOT change.

#### Scenario: A test in a place

- **WHEN** a Not the End place writes «Forzare la porta è difficile (4 b)»
- **THEN** the PDF prints «difficile (4» followed by a drawn token and «)»,
  and the letter «b» is not in the page's text

#### Scenario: A document without a mark

- **WHEN** «L'Ancora di Sabaoth», a Kulthos adventure, is printed
- **THEN** its PDF has the same bytes as before the change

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
