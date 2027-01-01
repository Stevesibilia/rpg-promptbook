# Tasks: nte-builtin-templates

Each group is one commit that leaves the tests green.

## 1. Format: the two templates

- [x] 1.1 `open-world-nte.ts` as design D2 and `avventura-nte.ts` as D3, in
      `packages/format/src/template/`.
- [x] 1.2 Register both after `avventura` in `registry.ts`; export
      `openWorldNte` and `avventuraNte` in `templates` (`index.ts`).
- [x] 1.3 `defaultBuiltin(kind, id?)` in `registry.ts`, exported, with tests: a
      built-in of the kind, one of the other kind, an unknown id, no id.
- [x] 1.4 Tests of `open-world-nte`: «L'acqua sale» has L1 to L5, S1 to S3, every
      reference resolved and no error; the full list of its problems is pinned
      and reported; no check fails for a role the template lacks; a place's clue
      without an id gives no problem, one that names R1 gives
      `clue.revelation.missing`.
- [x] 1.5 Tests of the prefix `SF` on `avventura-nte`: `### SF1.` under «Sfide» is
      a challenge and never a scene; `→ Sfide: SF1` and `→ Sfide: SF1, SF2`
      resolve; rows `S1` and `SF1` in the appendix; «Dove» naming S1, S9 and SF1;
      the scene map with S1 and no row for SF1.
- [x] 1.6 Tests of a template without «Indizi»: R1 with one clue gives no `clue.`
      problem, R1 with none gives `clue.revelation.count`, `## Indizi` gives
      `section.unknown`.
- [x] 1.7 `registry.test.ts`: the new list of built-ins, defaults unchanged.
      `challenges.template.test.ts`: «is in no built-in» becomes `avventura` and
      the campaign templates have none of it, the two new ones do.
- [x] 1.8 Rename `open-world.json`'s template «Open world di prova», and fix the
      comment of `test/open-world.ts`.
- [x] 1.9 Format tests and typecheck green.

## 2. Layout: no overview

- [x] 2.1 `input.ts` as design D9: `overviewTitle` null without the role, whether
      the night prints passed apart, the footer's name and `night.from` from the
      first night part that prints.
- [x] 2.2 Tests: «L'acqua sale» on `open-world-nte` builds with no error, prints
      «Voce d'apertura», «Dettagli dell'indagine» and «Contesto» in that order
      from the cover, «Se nessuno interviene» heads its page and its footer, and
      «A colpo d'occhio» is nowhere; a template that leaves its overview out keeps
      the heading.
- [x] 2.3 Tests: a document on `avventura-nte` prints S1 and SF1 on their pages
      with their tabs, and a link from S1 to SF1.
- [x] 2.4 The four hashes of Sabaoth in `own-sections.test.ts` unchanged, else
      stop and report. Layout tests green.

## 3. Project: the starting document

- [x] 3.1 `firstChallenge` in `skeleton.ts`, as design D4.
- [x] 3.2 Tests: the whole starting document of each new template; each parses
      with one scene and one challenge, no `content.unplaced`, and no problem with
      a code starting `meta.`, `section.`, `scene.id.` or `challenge.id.`; the
      texts pinned for the other built-ins unchanged.
- [x] 3.3 Tests: on `avventura-nte`, `S1` and `SF1` are found as targets, and both
      get a row in the appendix and on the board.
- [x] 3.4 Project tests green.

## 4. Server and desktop: the default and the list

- [x] 4.1 `templateForNewProject` in `server/src/templates.ts` (lines 146 to 152)
      reads a built-in id with `defaultBuiltin`; its comments follow.
- [x] 4.2 `templateForNewProject` in `desktop/src/main/templates.ts` (lines 65 to 72) does the same after the cached templates.
- [x] 4.3 `defaultIds` in `server/src/mcp/templates.ts` (lines 80 to 88) does the
      same.
- [x] 4.4 `list_templates`: `system` on every entry, and the four built-ins in
      its description (line 244).
- [x] 4.5 Server tests: a project created without a template when the default is
      each new built-in, over REST and with `create_project`; a default of the
      wrong kind or unknown; the new list in `mcp-templates.test.ts`, with
      `system` and `default`; `add_challenge` and `add_scene` on a new
      `avventura-nte` project give SF2 and S2; a copy of `open-world-nte` keeps
      the challenge settings through a save.
- [x] 4.6 Desktop tests: a project created offline with a built-in default, and
      with an own default as before.
- [x] 4.7 Server tests with `TEST_DATABASE_URL` on a throwaway Postgres, and
      desktop tests, green.

## 5. Web: the default and the dialog

- [x] 5.1 `defaultIdOf` in `templates/list.ts` (lines 57 to 67) uses
      `defaultBuiltin`; `template-list.test.ts` has the new list and a built-in as
      the default.
- [x] 5.2 The System field of `NewProjectDialog.tsx` follows design D6, with its
      rule as a pure function.
- [x] 5.2b The dialog's select marks a built-in with « · built-in», with a test.
- [x] 5.3 Tests of the rule: no system in the settings; one in the settings with a
      picked and with a preselected template; a picked template without a system;
      a typed system; an emptied field; a change of category.
- [x] 5.4 Web tests green.

## 6. Web: references to challenges

- [x] 6.1 The completion after the marker offers challenges, then sheets, as
      design D7.
- [x] 6.2 «→ Reference» and «Reference» when the template has challenges.
- [x] 6.3 Tests: no sheets; challenges and sheets; narrowing by id and by title;
      the id written; a challenge without an id; a repeated id; nothing new after
      a comma; «Avventura» unchanged. The labels in `challenge-inserts.test.ts`.
- [x] 6.4 Tests: «New challenge» and «New scene» on an `avventura-nte` document
      give the next SF and S numbers, and the live preview styles `SF1.`.
- [x] 6.5 Web tests green.

## 7. E2e

- [ ] 7.1 `challenges.spec.ts` on the built-in for the outline, the insert menu
      and the PDF, without database rows.
- [ ] 7.2 Its last test duplicates the built-in through the app, edits and saves
      the copy, and holds the check of a template that arrives late; the unused
      helpers of `open-world.ts` go.
- [ ] 7.3 New project from each of the two templates: the System field, the
      preview, the document and the template in the status bar.
- [ ] 7.4 «Make default» on «Open world Not the End»: marked after a reload,
      preselected in the dialog; the spec puts the default back.
- [ ] 7.5 A reference to a challenge chosen from the completion.
- [ ] 7.6 Web and desktop built, then the changed specs green.

## 8. Docs, proofs and final checks

- [ ] 8.1 `README.md` and `docs/design.md` say which built-ins exist, what each is
      for, and that any of them can be the default.
- [ ] 8.2 The proofs of design D10, with their paths and the two lists of
      problems in the hand-back.
- [ ] 8.3 Self-review of the dialog and the completion for races and missing
      guards: settings or templates that arrive after the user typed or picked.
- [ ] 8.4 `tsc -b`; the suites of format, layout, project, server, web and
      desktop; build of web and desktop.
- [ ] 8.5 `npm run e2e`, then again with `E2E_CPU_THROTTLE=3`. Rerun a known flaky
      test before blaming the diff.
- [ ] 8.6 `npx --yes prettier@3 --write` on the Markdown touched only, never on
      TypeScript or fixtures.
- [ ] 8.7 Validate with
      `npx --yes @fission-ai/openspec@1.3.1 validate nte-builtin-templates --strict`.
