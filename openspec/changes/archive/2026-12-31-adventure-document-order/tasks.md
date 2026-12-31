# Tasks: adventure-document-order

## 1. The order in the input

- [x] 1.1 `toLayoutInput` gives the pieces in document order, the opening
      first; clues, NPCs, sheets and preparation as pieces of their own,
      joined when they follow each other.
- [x] 1.2 Tests on the input: the classic order, NPCs before the scenes,
      sheets before the scenes, a section without a role between two pieces,
      a piece left out.

## 2. The template

- [x] 2.1 `avventura.typ` prints the pieces in the input's order; the four
      recorded hashes of «L'Ancora di Sabaoth» pass unchanged before anything
      else is added.
- [x] 2.2 The edge tabs, the footer and the positions follow the printed
      order.
- [x] 2.3 Tests on the printed PDF: the three scenarios of the delta, the
      tabs of a document with the NPCs first, and
      `docs/mockups/open-shapes-sample.md` with a template that lists its
      sections, read page by page.

## 3. Finish

- [x] 3.1 Layout checks and the review pane on a document in another order.
- [x] 3.2 Typecheck, format, layout, project, web and server tests; e2e.
- [x] 3.3 Prettier on the Markdown touched;
      `openspec validate adventure-document-order --strict`.
