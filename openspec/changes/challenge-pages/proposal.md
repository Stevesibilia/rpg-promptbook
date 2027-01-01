# Challenges as pages

## Why

A published Not the End adventure gives each «sfida» (challenge) its own
page: a read-aloud, the difficulty and danger of the tests, what can go
wrong, and the objectives beside the text. Promptbook can hold a challenge
only as a sheet. A heading under «Sfide» is read as a sheet without a kind:
it has no id, no page, no edge tab, no row on the board, and no check knows
its fields. Writing it as a scene does not work either, because a paragraph
under a bold label has no place in a scene (`content.unplaced`). The owner
agreed on 2026-12-31 that a challenge is a page unit beside the places
(mockup [docs/mockups/open-shapes.html](../../../docs/mockups/open-shapes.html),
Stevesibilia/rpg-promptbook#82).

## What Changes

- A template can give a section the role `challenges`, with its own id
  prefix, its own list of fields and the word its page headers print. A
  template without that role behaves as today. No built-in template gets it in
  this change.
- Each `### S1. Name` under that section is a challenge: bold labels are its
  fields, and the paragraphs, lists and tables after a label belong to it.
- «→ Sfide: S1» resolves to the challenge, and so does a list of ids.
- New checks for challenges, all advice: missing id, repeated id, missing
  field, missing read-aloud, a «Dove» that names no place.
- In the PDF a challenge starts a page, with its edge tab, its fields in the
  main column, and «Dove» and its side boxes beside them. A place links to the
  page of its challenge.
- A challenge has a row in the appendix and on the board, and takes images
  and music like a scene.
- Claude reads and edits a challenge by its id, and adds one with the new tool
  `add_challenge`.
- The editor lists challenges in the outline, offers «New challenge» in the
  insert menu and shows a challenge's fields in the inspector.

The PDF of «L'Ancora di Sabaoth» keeps its bytes.

## Impact

- `promptbook-format`: `src/template/`, `src/model.ts`, `src/parse/`,
  `src/checks/`.
- `promptbook-project`: `src/appendix.ts`, `src/targets.ts`.
- `promptbook-server`: `src/mcp/`, `src/snapshots.ts`, `src/templates.ts`.
- `promptbook-layout`: `src/input.ts`, `typst/avventura.typ`.
- `promptbook-web`: `src/editor/`, `src/templates/`, `src/board/`.
- Specs: `adventure-format`, `document-templates`, `pdf`, `connector`,
  `editor`, `asset-board`.
- No database migration: `snapshots.tool` is free text.
