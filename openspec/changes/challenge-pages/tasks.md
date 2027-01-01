# Tasks: challenge-pages

Brief A is groups 1 to 7 (format, project, server). Brief B is groups 8 to 14
(layout, web, e2e), on top of A's pushed commits. Each group is one commit
that leaves the tests green.

## 1. A: template schema and locks

- [ ] 1.1 Role `challenges`, place `challenge`, `ids.challenge`,
      `challengeFields` and `units` in `schema.ts`, with their refusals.
- [ ] 1.2 `challengeFields` in `isLocked`, `lockViolations`, `inheritUids`,
      `withUids` and the patch's `ROW_LISTS`.
- [ ] 1.3 `templateChanges` reports them as `challengeField`; the web's change
      text names them.
- [ ] 1.4 Entries in `SLOTS`, `sectionRoles` and `rolePlaces`, so the repo
      typechecks; nothing prints yet.
- [ ] 1.5 The test template in the format test helpers; tests of every
      refusal, the locks, a patch, and the built-ins unchanged.

## 2. A: model and parser

- [ ] 2.1 `Model.challenges`; `sceneHeading` takes the prefix; `readScene`
      works for both units; `NOTHING_PARSED` in the web gains the list.
- [ ] 2.2 `readSection` reads the role `challenges`; blocks attach to their
      field until the next label.
- [ ] 2.3 `challenge.id.missing`; `content.unplaced` names the challenge.
- [ ] 2.4 Tests: `l-acqua-sale.md` with S1 to S3, prose under a label, a block
      after an inline field, a callout inside a field, content and a table before the
      first field; Sabaoth's pinned problems unchanged.

## 3. A: references

- [ ] 3.1 `Reference.challenges`: one id or a list, after the sheets.
- [ ] 3.2 `ref.unresolved` and `ref.threat.outside` follow design D3.
- [ ] 3.3 Tests: one id, a list, a list with an unknown id, a sheet with the
      same name, a reference inside a challenge; no error in `l-acqua-sale.md`.

## 4. A: checks

- [ ] 4.1 `checks/challenges.ts`, registered: duplicate id, missing field,
      missing read-aloud, unknown place, blank line.
- [ ] 4.2 `checkCallouts` with the place `challenge` and the plain quote; `system.tokens` with the
      challenge id.
- [ ] 4.3 Tests: every scenario of the `adventure-format` delta, an unknown
      label without a problem, a column mark without a problem.

## 5. A: appendix, board and targets

- [ ] 5.1 `readAppendixRow` and the appendix checks accept challenges.
- [ ] 5.2 `appendixEdit` adds the challenges' rows after the scenes'; the
      board's empty state counts them.
- [ ] 5.3 `targetsOf` and `pickTarget` with the kind `challenge`.
- [ ] 5.4 Tests: a challenge row with image prompts and a music prompt, in the
      CueBard export and in the Markdown export; `S1` read and found.

## 6. A: connector

- [ ] 6.1 `add_challenge` in `edits.ts` and `tools.ts`, with
      `no_challenge_section`.
- [ ] 6.2 Undo of an added challenge in `snapshots.ts`.
- [ ] 6.3 Descriptions of the document and board tools and the server
      instructions name challenges; `move_section` refuses one.
- [ ] 6.4 Server tests with the test template inserted in the database: add,
      read, replace, edit, undo, board prompts, every refusal.

## 7. A: finish

- [ ] 7.1 Typecheck of the whole repo; layout and web tests, for the entries A
      adds there; format, project and server tests, the server's with `TEST_DATABASE_URL` on a throwaway Postgres whose database
      name ends in `_test`.
- [ ] 7.2 `npx --yes prettier@3 --write` on the Markdown touched only, never
      on TypeScript or fixtures.
- [ ] 7.3 Validate with
      `npx --yes @fission-ai/openspec@1.3.1 validate challenge-pages --strict`.

## 8. B: layout input

- [ ] 8.1 `LayoutChallenge`, `LayoutInput.challenges`, the piece kind, one tab
      per challenge, `unit` on scenes.
- [ ] 8.2 «Dove» as the place's id and title; references as links; tokens.
- [ ] 8.3 Tests on the input: the order of pieces and tabs, challenges before
      the places, a link after an inline field's text, the section left out,
      a template without the role.

## 9. B: the Typst page

- [ ] 9.1 `print-challenges`, the unit word, links to `challenge-` labels; the
      four Sabaoth hashes pass before anything else is added, else stop and
      report.
- [ ] 9.2 Tests on the printed PDF: every scenario of the `pdf` delta, a
      repeated id, a challenge without a side column.
- [ ] 9.3 PNG proofs of a place page and of S1, with their path in the
      hand-back.

## 10. B: positions, review and layout checks

- [ ] 10.1 Tests: a thumbnail labelled S1, a half-empty challenge page, a
      challenge of three pages.

## 11. B: outline and navigation

- [ ] 11.1 Challenges in `placesOf` and `fromAnalysis`, not movable; `S1` in
      the Checks list; `?scene=S1`.
- [ ] 11.2 Heading decoration and syntax sheet.
- [ ] 11.3 Tests: the outline, a badge on a challenge, the decoration, the
      syntax sheet with and without the role.

## 12. B: inserts and inspector

- [ ] 12.1 «New challenge» in `inserts.ts` and `cm/slash.ts`; missing fields
      and callouts of a challenge.
- [ ] 12.2 «This challenge» in `ThisScene.tsx`.
- [ ] 12.3 Tests: the next free number, the fields written, a field already
      there not written twice, no entry without the role.

## 13. B: template editor

- [ ] 13.1 The role and the place shown and kept; `challenge` offered as a
      place only when the template has the role.
- [ ] 13.2 Test: `challengeFields`, `ids.challenge` and `units` unchanged after
      an edit and a save.

## 14. B: e2e, docs and finish

- [ ] 14.1 e2e on a project with the test template, inserted in the stack's
      database: outline entry, insert, the PDF page's text.
- [ ] 14.2 `docs/design.md`, and `README.md` where it describes scenes.
- [ ] 14.3 Self-review of the UI for races and missing guards.
- [ ] 14.4 Typecheck; format, layout, project, web and server tests; build web
      and desktop, then `npm run e2e`.
- [ ] 14.5 Rerun before blaming the diff: desktop `files.test.ts` Range, web
      `board-intake` «second copy», server `files.test.ts` 60 MB.
- [ ] 14.6 `npx --yes prettier@3 --write` on the Markdown touched only, never
      on TypeScript or fixtures.
- [ ] 14.7 Validate with
      `npx --yes @fission-ai/openspec@1.3.1 validate challenge-pages --strict`.
