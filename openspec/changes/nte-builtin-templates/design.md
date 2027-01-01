# Design: nte-builtin-templates

## Context

`challenge-pages` gave the parser, the checks, the PDF, the board, the connector
and the editor a second page unit. Only a test template uses it
(`packages/format/test/open-world.json`). This change ships two templates that
carry the role and closes the small gaps they meet. The sample document is the
fixture `packages/format/fixtures/l-acqua-sale.md`, never edited or formatted.

## Decisions

### D1. Two built-ins

- `packages/format/src/template/open-world-nte.ts` and `avventura-nte.ts`, each
  with `kind: 'adventure'`, `version: 1`, `system: 'Not the End'`.
- `builtinTemplates` in `registry.ts` becomes `avventura`, `openWorldNte`,
  `avventuraNte`, `campagna`, `campagnaV2`. `templates` in `index.ts` gains
  `openWorldNte` and `avventuraNte`.
- `avventura@1`, `campagna@1`, `campagna@2`, `defaultTemplateRef` and
  `implicitTemplateRef` do not change.
- What both share with `avventura` (`meta`, `assets`, `overview`, `sheets`,
  `appendix`, `style`, the tables but for the reactions' requirement) is read
  from `avventura`, which never changes in place.

Reason: a built-in is the only way to the role, since the locks refuse to add
one. «Avventura» comes first in the list because it stays the default.

### D2. «Open world Not the End» (`open-world-nte`)

`ids`: scene `L`, revelation `R`, clue `I`, challenge `S`. `units`: scene
«Luogo», challenge «Sfida». Marker `→ Sfide:`. Reactions table optional. Limits:
`synopsisWords` 50 to 600, `preambleWords` 3000, `reminders` 5,
`revelationClues` 1, `revelationScenes` 1.

Sections, in this order:

| Section                          | Requirement | Role          | PDF              |
| -------------------------------- | ----------- | ------------- | ---------------- |
| Voce d'apertura                  | optional    | none          | `newPage: false` |
| Dettagli dell'indagine           | required    | none          | `newPage: false` |
| Contesto                         | required    | none          | `newPage: false` |
| PNG: moventi e scopi             | required    | `npcs`        |                  |
| Se nessuno interviene            | recommended | `clock`       |                  |
| Rivelazioni e colpi di scena     | recommended | none          |                  |
| Punti di partenza                | recommended | `strongStart` |                  |
| Regole al tavolo                 | optional    | `rules`       |                  |
| Luoghi                           | required    | `scenes`      |                  |
| Sfide                            | recommended | `challenges`  |                  |
| Come può finire                  | recommended | none          |                  |
| Tratti, risorse e nomi suggeriti | optional    | none          |                  |
| Storico e inventato              | optional    | none          |                  |
| Schede                           | optional    | `sheets`      |                  |
| Prima della sessione             | optional    | `before`      |                  |
| Appendice (immagini e musica)    | optional    | `appendix`    |                  |

The appendix has the heading «Appendice: immagini e musica».

«Dettagli dell'indagine» and «Contesto» were meant to have the roles `synopsis`
and `backstory`. The code does not allow it here:

- `checks/sections.ts` gives the error `section.synopsis.first` when the section
  with the role `synopsis` is not the document's first. «Voce d'apertura» stands
  before it, so the sample would have an error.
- The cover prints the synopsis, then the backstory, then the sections without a
  role (`print-opening` in `avventura.typ`), so «Voce d'apertura» would print
  after both.

Without the two roles the three sections print in their order. A section
without a role starts a page by default, so `newPage: false` keeps them running
from the cover, where the roles would have put them. What is lost is the word
limit of the synopsis: `synopsisWords` is required by the schema and unused here.

Place fields (`sceneFields`), none of them climax:

| Label                             | Form   | Requirement | Role       |
| --------------------------------- | ------ | ----------- | ---------- |
| Che posto è                       | inline | required    | `place`    |
| In gioco                          | inline | required    | `inPlay`   |
| Da non perdere qui                | block  | optional    | `mustHave` |
| Chi c'è                           | block  | optional    | `cast`     |
| Cosa si può scoprire              | block  | recommended | `clues`    |
| Come cambia nel tempo             | block  | optional    | `happens`  |
| Difficoltà e pericolo delle prove | inline | optional    | `tests`    |

Challenge fields, the same in both templates:

| Label                             | Form   | Requirement | Role    |
| --------------------------------- | ------ | ----------- | ------- |
| Dove                              | inline | required    | `where` |
| Difficoltà e pericolo delle prove | block  | recommended | `tests` |
| Possibili sventure                | inline | optional    | none    |
| Possibili complicazioni           | block  | optional    | none    |
| Approfondimenti                   | block  | optional    | none    |

Boxes, all with no maximum:

| Type                 | Look        | Column | Label                   | Title    | Allowed in                          | Min |
| -------------------- | ----------- | ------ | ----------------------- | -------- | ----------------------------------- | --- |
| `leggi`              | `readAloud` | main   | Da leggere              | none     | `scene`, `strongStart`, `challenge` | 0   |
| `documento`          | `handout`   | main   | Documento da consegnare | expected | `scene`, `strongStart`, `challenge` | 0   |
| `riquadro`           | `box`       | main   | Riquadro                | optional | `scene`, `challenge`, `anySection`  | 0   |
| `riquadro\|laterale` | `box`       | side   | Riquadro laterale       | optional | `scene`, `challenge`, `anySection`  | 0   |

The schema accepts it. It requires no role at all: only `ids.challenge` with the
role `challenges`, and unique names, labels and roles. `overview`, `tables` and
`limits` are required objects, so they stay even where nothing reads them.

By reading the code, the sample gives no error and no warning on this template:
every required and recommended section and field is there, the appendix it lacks
is optional, `leggi` has no minimum, its boxes are in allowed places, and the
format tests already pin that its tokens match their words. The implementer
reports the real list.

### D3. «Avventura Not the End» (`avventura-nte`)

`ids`: scene `S`, revelation `R`, clue `I`, challenge `SF`. `units`: scene
«Scena», challenge «Sfida». Marker `→ Sfide:`. Reactions table optional. Limits:
`synopsisWords` 300 to 600, `preambleWords` 700, `reminders` 5,
`revelationClues` 1, `revelationScenes` 1.

Sections, in this order:

| Section                       | Requirement | Role          |
| ----------------------------- | ----------- | ------------- |
| La vicenda in breve           | required    | `synopsis`    |
| Antefatto                     | optional    | `backstory`   |
| A colpo d'occhio              | recommended | `overview`    |
| Da non perdere stasera        | recommended | `reminders`   |
| Orologio                      | required    | `clock`       |
| Verità del mondo              | optional    | `truths`      |
| Inizio forte                  | required    | `strongStart` |
| Mappa delle scene             | recommended | `sceneMap`    |
| Regole al tavolo              | optional    | `rules`       |
| Scene                         | required    | `scenes`      |
| Sfide                         | recommended | `challenges`  |
| PNG                           | required    | `npcs`        |
| Schede                        | optional    | `sheets`      |
| Prima della sessione          | optional    | `before`      |
| Appendice (immagini e musica) | required    | `appendix`    |

Scene fields:

| Label                             | Form   | Requirement | Role        | Climax |
| --------------------------------- | ------ | ----------- | ----------- | ------ |
| Luogo e momento                   | inline | required    | `place`     | no     |
| In gioco                          | inline | required    | `inPlay`    | no     |
| Obiettivo                         | inline | recommended | none        | no     |
| Da non perdere qui                | block  | required    | `mustHave`  | no     |
| Cosa succede da sé                | block  | required    | `happens`   | no     |
| Chi c'è                           | block  | optional    | `cast`      | no     |
| Indizi qui                        | block  | optional    | `clues`     | no     |
| Sfide in scena                    | block  | recommended | none        | no     |
| Difficoltà e pericolo delle prove | inline | optional    | `tests`     | no     |
| Complicazioni pronte              | block  | optional    | none        | no     |
| Se deragliano                     | inline | required    | `derail`    | no     |
| Regole della situazione           | block  | optional    | `situation` | yes    |
| Cosa decide la fine               | inline | optional    | `decides`   | yes    |

Challenge fields and boxes are those of D2, with two differences: `leggi` has a
minimum of 1, and the side box is allowed in `scene`, `challenge`, `overview`,
`rules` and `anySection`. In a challenge a missing read-aloud stays a warning,
since `checkCallouts` does not count boxes there.

**The prefix `SF`.** It starts with the scene prefix `S`. Every reader asks for
the whole prefix and then a digit, so `SF1` never matches `S` and a number:

| Reader                                                      | Pattern or rule                                         |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| `sceneHeading` (`parse/scenes.ts`)                          | `^(S\d+)\.`                                             |
| `readAppendixRow`, `exactId`, `idsIn` (`parse/sections.ts`) | the same, `^S\d+$`, `\bS\d+\b`                          |
| `findChallenges` (`parse/references.ts`)                    | the whole id, after the sheets                          |
| «Dove» (`checks/challenges.ts`)                             | `S\d+` with no letter or digit beside it                |
| `pickTarget` (`project/src/targets.ts`)                     | `^S\d+$`, then the whole name                           |
| `addUnit` (`server/src/mcp/edits.ts`)                       | `^S(\d+)$` on the scenes, `^SF(\d+)$` on the challenges |
| `nextNumber` (`web/src/editor/inserts.ts`)                  | each list with its own prefix                           |
| the live preview (`web/src/editor/cm/preview.ts`)           | `^\s*((?:S\|SF)\d+\.)`, which backtracks to `SF`        |
| `challengeLabel` (`layout/src/input.ts`)                    | the whole id                                            |

So the prefix is safe as it is, and task 1.5 pins it.

**No «Indizi» section.** The tracker is empty, so no `clue.tracker.*` check
runs and the PDF prints no clue table. Revelations are still read under
«Rivelazioni» in the overview. With limits of 1 and 1, a revelation needs one
clue, named in the overview or in a scene, and `clue.revelation.scenes` never
fires. A clue the overview names and no scene writes gives no problem: only the
tracker check would see it. A document that writes `## Indizi` gets
`section.unknown`, a warning, and its table is not read.

Reason: the same scene page the owner knows, with the challenges beside it.

### D4. The starting document

`skeletonDocument` writes, under a section with the role `challenges`, a first
challenge as `firstScene` writes the first scene: `### <prefix>1. Prima sfida`,
the challenge fields that are not optional in template order (an inline one as
`**Dove:** `, a block one as its bold label), then the callouts with a minimum of
1 allowed in `challenge`. No column mark, since a mark does nothing in a
challenge, and no reactions table. «Prima sfida» is a constant beside
`FIRST_SCENE`.

A template without the role gives the same text as today, byte for byte; the
existing test of the starting documents pins it.

The first scene gets its reactions table also where the template makes it
optional, as today.

Reason: a heading and its fields show what a challenge is, as the first scene
does for scenes.

### D5. A built-in as the default

«Make default» saves the id of any template. Four readers then ignore a built-in
that is not `defaultTemplateRef`:

| Reader                                                   | Lines   | Today                                               |
| -------------------------------------------------------- | ------- | --------------------------------------------------- |
| `server/src/templates.ts`, `templateForNewProject`       | 146-152 | an id that is not `t-…` answers the kind's built-in |
| `web/src/templates/list.ts`, `defaultIdOf`               | 62-65   | looks only among the own templates                  |
| `desktop/src/main/templates.ts`, `templateForNewProject` | 65-72   | looks only among the cached own templates           |
| `server/src/mcp/templates.ts`, `defaultIds`              | 84-86   | the first built-in of the kind                      |

`registry.ts` gains `defaultBuiltin(kind, id?)`: the latest version of the
built-in `id` when it is of that kind, else the kind's `defaultTemplateRef`. Each
reader looks among the own templates first, as today, and then calls it. The
settings route accepts the ids already: it takes any text of 1 to 64 characters.

Reason: one rule in one place, so the four cannot differ again.

### D6. Where built-ins are named

- `list_templates`: the description names the four built-ins and what each is
  for. Built-in and own entries gain `system`, a text or null. Own entries do
  not have it today; it is one line, and Claude needs it to choose.
- The template list in the web app shows name, system and «Built-in» already.
- The New project dialog lists per kind already. Its System field does not follow
  the template today. The server and the desktop app use the template's system
  only when the field is sent empty, and the preview does the same, so the field
  can be empty while the project gets «Not the End». When the settings name
  «Kulthos», the field keeps it and a project on a Not the End template is
  created with it.
- The dialog therefore holds what the user typed, or nothing. While nothing is
  typed it shows, in this order: the system of a template the user picked in the
  select; the settings' system; the system of the preselected template. Going to
  another category clears the pick, as today, and so its system. An emptied
  field counts as typed and is sent empty, which the server reads as today.
- The rule is a pure function in `web/src/projects/`, tested without the dialog.
- In the dialog's select a built-in reads «Open world Not the End · built-in»,
  so that it is told apart from an own template of the same name.
- `create_project` without `system` keeps the settings' system over the
  template's, as the specification of the settings says.

Reason: picking a template for a game is a clearer choice than a default saved
once in the settings, and the field must show what the project gets.

### D7. References to challenges in the editor

- The completion after the marker (`sheetNames` and `sheetResult` in
  `cm/slash.ts`) offers the challenges first, in document order, then the sheet
  names. It opens when either list has an entry. A challenge without an id is
  left out, and a repeated id is offered once.
- A challenge's option is labelled «S1. Ettore Brusa» and writes `S1`, so typing
  the id or a word of the title narrows to it.
- After a comma the completion stays closed, as today: a list of ids is typed by
  hand.
- «→ Sheet» (`snippetsOf` in `ThisScene.tsx`) and «Sheet reference» (`slash.ts`)
  read «→ Reference» and «Reference» when `challengePrefix(template)` is not
  null. The insert is the same.
- The syntax sheet needs nothing: it already has a row «Sheet reference» and a
  row «Challenge reference» with the challenge prefix.

Reason: the marker reads «→ Sfide:» in these templates, and offering sheets only
makes it look broken.

### D8. The test template and the e2e

- `packages/format/test/open-world.json` stays. The format, layout, project,
  server and web tests change it freely (`openWorldWith`), and it has shapes the
  built-in lacks: a read-aloud with a minimum, a handout refused in a challenge.
  It is renamed «Open world di prova», so that no one takes it for the built-in.
- `e2e/challenges.spec.ts` uses the built-in `open-world-nte` for the outline,
  the insert menu and the PDF, with no row written in the database.
- Two parts of it need an own template. The last test edits and saves one. The
  part of the first test that delays `/api/templates` checks a template that
  arrives after the document, and a built-in is never late. Both duplicate the
  built-in through the app and go in the last test. It reads the saved version
  from `GET /api/templates`.
- `e2e/open-world.ts` keeps the sample's text only. Its database helpers go when
  nothing else uses them. The copies stay in the account under a unique name, as
  the copies of `templates.spec.ts` do.

Reason: the e2e should follow the path the user has, now that there is one.

### D9. The night page without an overview

`toLayoutInput` sets `night.overviewTitle` to the template's overview heading, or
to the literal «A colpo d'occhio» when the template has none
(`layout/src/input.ts`, line 1129). `piecesOf` also reads that title as «the
night prints» (line 770). On `open-world-nte` the page of «Se nessuno
interviene» would open with a heading that is neither in the template nor in the
document, and its footer would name it.

- When the template has no section with the role `overview`, `overviewTitle` is
  null, and `piecesOf` gets whether the night prints on its own.
- The footer then names the first night part that prints, and `night.from` is
  where that part starts.
- A template that has the section, printed or left out, gives the same input as
  today. `avventura.typ` already skips a null title and does not change.

Reason: no template label may be hard-coded in the layout (`adventure-format`,
«Templates are data»), and this is the first template without the role.

### D10. Proofs and documents

The implementer hands back, with the path of each file:

- «L'acqua sale» printed on `open-world-nte`, as PNGs: the first pages, the NPC
  page, the page of «Se nessuno interviene», a place and S1.
- A short invented document with scenes, printed on `avventura-nte`, as PNGs. The
  implementer writes it in Italian, with nothing from a published book. It goes
  in `packages/format/fixtures/` when a test reads it.
- The list of problems each of the two gives on its template.
- The four sha256 hashes of «L'Ancora di Sabaoth» in
  `packages/layout/test/own-sections.test.ts`, unchanged.
- Screenshots of the New project dialog with each of the two templates, and of a
  new project on each.

`README.md` and `docs/design.md` say which built-ins exist.

## Rejected

- Letting a saved template gain the role `challenges`: the locks protect every
  reader that finds a section by its role.
- Changing `section.synopsis.first` and the order of the cover so that «Dettagli
  dell'indagine» can keep the role `synopsis`: two changes to shared code for a
  word limit.
- A test template that is the built-in itself: a change to the built-in would
  then change what the parser tests mean.

## Risks

- **Roles the open world lacks.** `synopsis`, `backstory`, `overview`,
  `reminders`, `truths`, `sceneMap` and `clues`. What each reader does:
  - Checks: the word limits of the synopsis and of the preamble, the reminders'
    limit and the scene map's checks do not run.
  - Layout: the night page (D9); the cover prints its own sections; no clue
    table; the scene map is skipped.
  - Skeleton: no revelations label, since it is written under the overview.
  - Revelations are read only under the overview, so the table in «Rivelazioni e
    colpi di scena» is plain text. A clue written as `- **I1.** … (R1)` in a place
    gives the error `clue.revelation.missing`. The sample writes its discoveries
    without ids, and so does the template's user.
  - The syntax sheet still lists the ids of revelations and clues, with the note
    «in «Rivelazioni»». It is left as it is.
  - The board and the connector start from the appendix rows and the targets, and
    need none of these roles. Tasks 1.4, 2.2, 3.2 and 4.5 test the template in
    each.
- **Fields without a role.** «Obiettivo», «Sfide in scena» and «Complicazioni
  pronte» have none, so the scene page prints them last, under both columns, in
  the order written. The PNGs show it to the owner before the merge. A role is
  hard to add later: a copy made from version 1 can never gain it.
- **Sheets under «Sfide in scena».** A sheet with a kind referred to there and not
  under «Chi c'è» gives `ref.threat.outside`, a warning. A challenge does not.
- **Two templates with the same name.** The owner already has own templates
  called «Avventura Not the End» and «Open world Not the End». The list tells them
  apart with «Built-in»; the select of the New project dialog shows name and
  version only, so the two look the same there. Renaming the own ones solves it.
- **Older desktop apps.** One from before this change does not know the two ids.
  It opens such a project with the checks of «Avventura», and it reads a default
  that names one as «Avventura». Updating the app fixes both.
- **Byte identity.** Only D9 touches the layout, and only for a template without
  an overview. If a hash of Sabaoth moves, the implementer stops and reports.
- **Left as it is.** «New scene» and «This scene» keep their names in a template
  of places, and `add_scene` still describes the fields of «Avventura» and says
  «Scene» when its section is missing. An import starts from «Avventura»,
  whatever the default is.
