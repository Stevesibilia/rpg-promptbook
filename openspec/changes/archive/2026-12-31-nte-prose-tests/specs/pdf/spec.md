## ADDED Requirements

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
