# Design: challenge-pages

## Context

The parser knows one page unit, the scene: one section role (`scenes`), one
id prefix (`ids.scene`), one field list (`sceneFields`). A scene takes a list
or a table under a block label, never a paragraph, and the acceptance tests
pin the problems «L'Ancora di Sabaoth» gets from that rule. The sample
document is `docs/mockups/open-shapes-sample.md`, the same text as the fixture
`packages/format/fixtures/l-acqua-sale.md`.

## Decisions

### D1. Template

- `sectionRoleSchema` gains the role `challenges`; `placeSchema` gains the
  callout place `challenge`.
- `ids.challenge` is an optional label. It is required when a section has the
  role `challenges`, and must differ from `ids.scene`.
- `challengeFields` is an optional array of
  `{ label, form: 'inline' | 'block', requirement, role?: 'where' | 'tests', uid? }`.
  Labels, roles and uids are unique in it.
- `units` is an optional `{ scene?: label, challenge?: label }`: the word a
  page header prints for the unit («Luogo», «Sfida»).
- `pdf.newPage` and `pdf.sideColumn` stay refused on a section with a role,
  this one included.
- Locks: `challengeFields` follow the rules of `sceneFields` in `isLocked`,
  `lockViolations` and `inheritUids`, and get uids from `withUids`
  (`server/src/templates.ts`). `patchTemplate` names their rows by label
  (`ROW_LISTS`). `templateChanges` reports them with `what: 'challengeField'`,
  apart from `field`, because `updateEdits` rewrites the labels of `field`
  changes in the scenes.
- `avventura@1`, `campagna@1` and `campagna@2` do not change, and no built-in
  gets the role here: change `nte-builtin-templates` adds the templates.

Reason: roles are unique in a template and there is one scene prefix, so a
second unit needs its own role, prefix and field list. Everything is optional,
so a template without the role behaves exactly as today.

### D2. Model and parser

- `Model.challenges: Scene[]`, the same type as a scene.
- `sceneHeading` takes the prefix. `readScene` is generalised over the unit:
  its prefix, its field list and its problem codes.
- In `readSection` the role `challenges` splits at `###`, as `scenes` does.
- In a challenge every bold leading label is a field, `known` when it is in
  `challengeFields`. The paragraphs, lists and tables after a field, inline or
  block, attach to its `blocks` in order until the next label. A callout or an
  asset image between them does not end the field.
  Amended at build: so does anything else after the first field, a smaller
  heading, code or HTML, which would otherwise be lost without a word.
- Only content before the first field that is not a callout or an asset image
  is unplaced, a table included. So a
  challenge's `tables` in the model stays empty: a table is either in a field or
  unplaced.
- Callouts go to `boxes`, and the read-alouds are found by role, as in scenes.
- No clues and no reactions table are read in a challenge: `reactions` is
  null, and a table whose header starts like one is a plain table.
- A heading without an id gives `challenge.id.missing`, a warning.
- Scenes parse exactly as today.

Reason: the sample's «Approfondimenti» is prose under a label, and one type
lets the layout, the board and the editor reuse what they do for a scene. The
acceptance tests pin Sabaoth's problems, so the scene's rule cannot move.

### D3. References

- `Reference.challenges?: string[]`: the ids the target resolves to. The
  target is one challenge id, or several separated by commas
  («→ Sfide: S1, S3»).
- Sheets resolve first, as today. Challenges are tried only when no sheet
  matches; a name that matches several sheets stays `ref.ambiguous`.
- A list resolves only when every id in it names a challenge; otherwise the
  whole reference is `ref.unresolved`.
- References are found in challenges too, with the same marker.
- `ref.threat.outside` does not apply to a reference to a challenge, nor to
  the references written in a challenge, which has no cast and no threat box.
- In a challenge's field with the role `where`, a word that looks like a scene
  id (`ids.scene` and digits) and names no scene gives the warning
  `challenge.where.unknown`.

Reason: the template has one reference marker, and the owner's documents write
the id after it, not the title.

### D4. Checks

All of them are advice: no tool refuses work because of a problem. They live
in a new `checks/challenges.ts`, registered in `checks/index.ts`.

| Code                          | Severity                               |
| ----------------------------- | -------------------------------------- |
| `challenge.id.duplicate`      | error, as `scene.id.duplicate`         |
| `challenge.field.missing`     | per requirement, `scene.field.missing` |
| `challenge.readaloud.missing` | warning                                |
| `challenge.where.unknown`     | warning                                |
| `field.blank-line`            | error, as in scenes                    |

- A label the template does not know gives no problem: extra fields print
  where they are written (mockup, «What you, or the skill, write»).
- `challenge.readaloud.missing` applies when the template has a read-aloud
  callout allowed in `challenge` and the challenge has none.
- `checkCallouts` has a `Where` of kind `challenge`, for unknown types, places
  and titles. A plain quote in a challenge gives `callout.quote.plain`, with the
  same fixes as in a scene. The per-place counts stay those of scenes and sections, so a
  missing read-aloud is a warning in a challenge and never `callout.count`.
- `checkColumns` ignores challenges: a column mark in a challenge does nothing and
  gives no warning. It is read off the label, as in scenes, so it never prints.
- `system.tokens` reads challenges, with the challenge id as `sceneId`. The
  check reads the whole text already; only the id is new.
- The appendix checks treat a challenge like a scene: `appendix.row.missing`,
  `appendix.row.orphan`, `appendix.title.mismatch`.

Reason: the same problem has the same weight in both units, except where the
mockup asks for less.

### D5. Appendix and board

- `readAppendixRow` accepts a heading with either prefix, and
  `AppendixRow.sceneId` holds the challenge id.
- `appendixEdit` adds one row per challenge after the scenes' rows. The
  board's empty state (`NoAppendix` in `BoardView.tsx`) counts both.
- The board, the image and music prompts, the CueBard export and the Markdown
  export work on appendix rows and need no model change. Tests prove it: a
  challenge row takes image prompts and a music prompt, and both are exported.
- The connector's board tools take a challenge id wherever they take a scene
  id, and their descriptions say so.

Reason: a board id is any text without a slash (`isId` in `board.ts`), and
every consumer starts from the rows.

### D6. Targets and connector

- `Target.kind` gains `challenge`. A challenge is found by its id, compared as
  a scene's is, so `read_document`, `replace_section`, `edit_section` and
  `replace_sections` work on `S1`. `get_outline` lists challenges.
- New tool `add_challenge`, with the arguments and the result of `add_scene`.
  It appends to the section with the role `challenges`, with the next free
  number after `ids.challenge`. Without such a section, in the template or in
  the document, it answers `no_challenge_section` with a clear message; a
  campaign answers `not_an_adventure`.
- `undoneText` in `snapshots.ts` special-cases the tool `add_scene`: it covers
  `add_challenge` too, so the undo removes the challenge and the blank lines
  before it.
- The server instructions name the tool. Tool lists are per connection and
  `add_scene` describes the fields of `avventura@1`, which has no challenges,
  so the description of `add_challenge` sends Claude to `get_template`.
- `move_section` moves whole sections only, and refuses a scene with
  `not_movable`. A challenge is refused the same way. The message no longer
  says that the user moves it in the app, since D9 does not offer it.

Reason: Claude writes challenges as it writes scenes, with the same guards.

### D7. Layout input

- `LayoutInput.challenges: LayoutChallenge[]`, a piece kind `challenges`, and
  `SLOTS.challenges = 'challenges'`, listed after `scenes`. It is not a
  reference run.
- One edge tab per challenge with an id, in the order the pieces print. Tabs
  and footers work as for scenes: the footer reads «S1. Ettore Brusa».
- Amended at build: clues, NPCs and sheets that follow each other take the
  references' tab only when the sheets or the pregenerated characters print
  among them, or when no scenes print after them. Otherwise they stay under the
  tab before them, and their first heading names the footer. Once «Sfide» are
  challenges the sample has no sheets, and a tab named «Schede» on its NPC page
  would mark nothing. A document that prints no scenes keeps its references'
  tab, as the classic order has it. In `layout/test/input.test.ts` one array
  drops the page that opened the references, for NPCs before the scenes with no
  sheets.
- `LayoutChallenge`: `id`, `title`, `tab`, `from`, `to`, `unit`
  (`units.challenge` or null), `where`, `readAlouds`, `fields`, `handouts`,
  `boxes`, `sideBoxes`. `fields` holds every field but `where`, in document
  order, known or not. There is no list of tables: after D2 each one is in a
  field.
- `where` is the field with that role. When its text is exactly one id of a
  scene in the document, with or without a final full stop, it prints as
  «L3. Il cantiere della diga»; otherwise as written.
- `LayoutScene` gains `unit` (`units.scene` or null).
- A resolved challenge reference prints as «→ S1», linked to the challenge's
  page (label `challenge-<id>`); in a list each id is linked. When the
  challenges do not print, the ids print without a link, as names of sheets do.
- `withTokens` covers challenges.
- `field()` finds an inline field's text by counting back from the end of its
  range. In a challenge the range also covers the blocks after the text, so
  the offset must come from the text, not from the end of the range.
  Amended at build: the model does not keep where that text ends, so the
  references of a challenge's inline field are found by their text
  (`linkByText`), which now reads each target whole, as the parser does: «S1»
  is never found inside «S1, S3» or «S10». Sheets are found the same way, and
  Sabaoth's bytes do not change.

Reason: the input decides what goes where and the template only prints it
(`adventure-document-order`, decision 6).

### D8. Typst

`print-challenges` in `avventura.typ`:

1. Each challenge starts a page. Its header is the scene's: the id in the
   display face, then the title, and the unit word small, grey and upper case
   at the right when it is set. Scenes print their unit word the same way.
2. The read-alouds, full width.
3. With a `where` field or a side box, `columns-part`. The main column holds
   the fields in order, the handouts and the boxes. A block field
   prints its label as `h3` and then its blocks; an inline field prints its
   label, its text, and then its blocks. Amended at build: the label is in the
   small upper-case style of the mockup, as «In gioco» is on a scene, not in
   bold. The side column holds «Dove»
   as a small label with its text, then the side boxes.
4. Without either, the main column prints full width.

The challenge emits `pos("scene", …)` and `pos("scene-end", …)` with its id,
so the review's thumbnails (`web/src/editor/pdf/pages.ts`) and the layout
checks cover it with no new kind.

The shared `md` adds «, p. N» to every link to a label. A link to a label that
starts with `challenge-` prints its text only, as the mockup shows.

Reason: the agreed mockup, with the helpers the scene page already has.

### D9. Web editor

- The outline lists the challenges under their section, as it lists scenes
  (`placesOf` in `analysis/field.ts`, `fromAnalysis` in `outline.ts`), with
  the kind `challenge`. They cannot be dragged: `moveScene` reads
  `model.scenes` and the section with the role `scenes`, so it does not work
  for challenges unchanged.
- «New challenge» is in the insert menu (`inserts.ts`, `cm/slash.ts`) when the
  template has the role: in the challenges section and in a challenge. It
  writes the heading with the next free number and the template's required and
  recommended challenge fields, with the cursor after the heading's id.
- «This scene» (`ThisScene.tsx`) shows a challenge's fields when the cursor is
  in one, titled «This challenge», with Insert on the missing ones and no
  «Reactions table».
- `?scene=S1` opens a challenge, so the board's link works. The place of a
  problem in Checks reads `S1`, as for a scene.
- The heading decoration and the syntax sheet cover challenges when the
  template has them.
- Template editor: `sectionRoles` and `rolePlaces` gain the role, and the
  boxes' places gain `challenge`. `challengeFields`, `ids.challenge` and
  `units` survive an edit and a save, tested. They are not editable yet
  (change `nte-builtin-templates`).

Reason: a challenge is found and filled in where the user finds scenes.

### D10. Left as it is, on purpose

- Sheets and sheet kinds: Not the End's `Sfida` kind stays.
- The built-in templates, and the owner's own templates.
- Side boxes beside the prose of sections with a role (mockup note 1): a later
  change.
- The import's conversion of quotes inside challenges.
- The project summary's scene count.
- Campaigns.
- Renamed challenge fields when a project moves to a new template version: the
  labels in the document are not rewritten. Left for `nte-builtin-templates`.
- The starting document of a new project: its challenges section is empty.
- The research notes: they look for mentions in scenes only.

## Rejected

- A second section with the role `scenes`: roles are unique, and every
  consumer assumes one prefix.
- A sheet kind drawn as a page: a sheet needs `Tipo` and the fields of its
  kind, and the mockup says a challenge has none.
- Scenes that take prose under a block label: it changes Sabaoth's pinned
  problems.

## The test template

An open-world Not the End template, never a built-in. Amended at build: it is
one file, `packages/format/test/open-world.json`, which each package's tests
read by its path, because the test projects cannot import TypeScript across
packages. It starts from a copy of `avventura@1`:

- «Luoghi» with the role `scenes` and the prefix `L`, «Sfide» with the role
  `challenges` and the prefix `S`, the marker `→ Sfide:`, the units «Luogo»
  and «Sfida». The other sections of the sample are listed and optional.
- Scene fields of the sample's places: «Che posto è» and «In gioco» inline,
  «Chi c'è», «Cosa si può scoprire» and «Come cambia nel tempo» block. Without
  them every place gives `scene.field.unknown`. The reactions table is
  optional.
- Challenge fields: «Dove» inline, required, role `where`; «Difficoltà e
  pericolo delle prove» block, recommended, role `tests`, so a missing one is a warning as
  the mockup says; «Possibili sventure»
  inline, optional; «Possibili complicazioni» and «Approfondimenti» block,
  optional.
- The read-aloud and the side box are allowed in `challenge`.
- «Dettagli dell'indagine» has no role: `synopsis` must be the first section,
  and the sample opens with «Voce d'apertura».

With it `l-acqua-sale.md` parses with the challenges S1 to S3, no error, and
every «→ Sfide:» resolved. Fixtures are never edited or formatted.
`layout/test/document-order.test.ts` keeps its own template, with «Sfide» as
`sheets`.

## Risks

- **Byte identity.** «L'Ancora di Sabaoth» must keep the four hashes in
  `layout/test/own-sections.test.ts`. What has moved them before is the
  placement of `layout()` and the leading on wrapped text. An absent `unit`
  must add nothing to the page, not even an empty grid column. If a hash moves,
  the implementer stops and reports; nobody records a new one here.
- **A repeated id.** Typst refuses a link to a label that stands twice, and the
  PDF would not build. Only the first challenge with an id carries the label.
- **Exhaustive tables.** A new role breaks the typecheck of `SLOTS`
  (layout) and of `sectionRoles` and `rolePlaces` (web), and a new model list
  breaks `NOTHING_PARSED` in `web/src/board/useBoard.ts`. Brief A adds those
  entries so each commit typechecks; brief B gives them their behaviour. In
  between, a challenge prints nowhere.
- **No way to the role yet.** The locks refuse a version that adds a role, so
  no user can make a template with challenges until `nte-builtin-templates`.
  The server and e2e tests insert the test template in the database.
