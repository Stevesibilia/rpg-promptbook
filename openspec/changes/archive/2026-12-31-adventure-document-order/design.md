# Design: adventure-document-order

## Decisions

1. **No option.** The order comes from the document, with nothing to switch
   on in the template or the print options. A valid document already follows
   its template's order (`section.order`), and the built-in template's order
   is today's printed order, so nothing changes for it. Rejected: a template
   option «document order» (one more setting, and a template whose order
   differs from the classic one has no use for the classic order).
2. **The pieces.** What is placed is a piece: the opening (synopsis and
   backstory, with the cover), the night (overview, reminders, clock,
   truths), the start (strong start and scene map), the rules, the scenes,
   the clues, the NPCs, the sheets with the pregenerated characters, and
   «Prima della sessione». A piece stands where the first of its sections
   stands in the document, and holds all of them, as today: the night's
   columns and the start page do not change.
3. **The opening is first**, wherever its sections stand, because it carries
   the cover.
4. **The references.** Clues, NPCs, sheets and «Prima della sessione» that
   follow each other, with only sections without a role between them, print
   as one part, exactly as today: one page break before, the last tab, the
   headings in a row. A piece that stands elsewhere prints there, on a new
   page, with its own heading, under the tab of the part it follows. The last
   tab marks the piece that holds the sheets; without sheets, the last of
   those pieces.
5. **Sections without a role** keep the rule of the spec: at the end of the
   piece that holds the nearest role section before them. No new rule.
6. **The input carries the order** (`toLayoutInput` gives the list of pieces
   in order), and `avventura.typ` prints them in that order. The template
   must not sort or guess.
7. **Byte identity.** «L'Ancora di Sabaoth» and every fixture in the classic
   order keep their bytes: the four recorded hashes do not change.
8. **The review pane and the positions** follow the printed order by
   themselves, since they come from the PDF.
9. **Tab and footer of the other pieces.** A piece with no mark of its own
   (the night, the start, the rules, a reference that stands apart) keeps the
   tab of the part it follows. A reference that stands apart puts its own
   heading in the footer; the night, the start and the rules do so once a
   scene or a reference has printed before them. In the classic order no page
   gets a new mark.

## Risks

- `avventura.typ` is one long sequence today. Turning its parts into pieces
  called in order may move a page break or a counter by accident: the
  recorded hashes are the guard, and they must pass before any other test is
  written.
- An existing adventure on a custom template prints in a new order. This is
  wanted, and it is the owner's «Dispersi» case.
