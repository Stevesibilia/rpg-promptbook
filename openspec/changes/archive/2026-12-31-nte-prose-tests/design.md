# Design: nte-prose-tests

## Decisions

1. **Prose stays prose.** The owner keeps writing tests as the books do. No
   new field, no new syntax: Promptbook reads what is already there. Rejected:
   asking for one row per test in `Prove` (it is not how the books or the
   owner write, and a place's side note has no sheet).
2. **The token mark is data on the system**, an optional `tokenMark`
   (`'b'` for Not the End), not a rule written for one system. Game systems
   are data (spec `game-systems`), and plan p41 will make them editable.
3. **What counts as a number of tokens:** an integer, a space, the mark, and
   then no letter or digit («4 b», «4 b)», «3 b.»). Text in code spans and
   code blocks is never read.
4. **What the check compares.** For each word of a table of the system that
   has a number in its second column, found in the text as whole words and
   without regard to case: when the next bracket opens within the same
   sentence, right after the word (only spaces between), and holds one number
   of tokens, that number must equal the table's. The longest word wins
   («quasi impossibile» before «impossibile», «difficilissimo» before
   «difficile»). A word with no bracket after it is not checked: «è
   difficile capire» is ordinary Italian. A bracket with no known word before
   it is not checked either. One warning per mismatch, on the bracket's
   range, naming the word, the number written and the number expected.
5. **Where the check reads:** every text part of the document that the
   parser already keeps with its range (scene and place fields, sheets,
   callouts, free sections). It does not read the front matter or the
   appendix.
6. **Words.** Difficulty: facilissimo/facilissima 1, facile 2, normale and
   media 3, difficile 4, difficilissimo/difficilissima 5, quasi impossibile
   6, impossibile none. Danger: per niente pericoloso/a none, poco 4,
   abbastanza 3, molto 2, moltissimo and estremamente 1. Source: the manual,
   pp. 114-115, and the published adventures, read by the architect on
   2026-12-31. How the table holds the forms (more rows, or a fold on the
   ending) is the implementer's choice, as long as the `Prove` rows accept
   the same words and the validation of a system still passes.
7. **PDF.** In a document whose system has a token mark, a number of tokens
   in running text prints as the number, a thin space and one filled dot of
   the text's colour, sized to the x-height. Rejected: N dots in a row (the
   mockup's alternative; the owner chose the token after the number). The
   dots after a `Prove` cell stay as they are. Headings, the table of
   contents and the edge tabs are not touched.
8. **Byte identity.** The reference PDF «L'Ancora di Sabaoth» is a Kulthos
   document: its bytes must not change. The substitution must not run, and
   must add nothing to the Typst input, when the system has no mark.

## Risks

- A false warning on a sentence such as «è facile (2 b in meno)». It is a
  warning, never an error, and a hidden problem stays hidden.
- The mark «b» after a number in other prose («10 b» as a size). Only in Not
  the End documents, and only the glyph changes.
