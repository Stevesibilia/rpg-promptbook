## 1. Spec deltas

- [x] 1.1 `specs/connector/spec.md`: add the MODIFIED requirement «Adding an image prompt» (copy the whole current requirement; apply design decision 3 to its text and scenarios), and the same for the requirement that covers `update_image_prompt` if it names the style. Also «Board tool descriptions», which said that the rules follow the account's generation setting.
- [x] 1.2 `specs/asset-board/spec.md`: add one MODIFIED block for every requirement of the current spec that quotes the Midjourney wording (design decision 4), copying the whole requirement and changing the quoted words only. Leave «Midjourney images find their prompt», the help panel requirement and the «text before its first Midjourney flag» requirement as they are.
- [x] 1.3 `specs/projects/spec.md`: MODIFIED requirement holding the built-in to-do defaults, with «Prompt immagini».
- [x] 1.4 `npx --yes @fission-ai/openspec@1.3.1 validate image-prompts-without-midjourney --strict` passes.

## 2. Server

- [x] 2.1 `mcp/board.ts`: one rules text (decision 2), `imageRules.style` constant, tool descriptions and server instructions reworded, first-words warning and helper removed, flags warning for every account.
- [x] 2.2 `images/start.ts`: remove `PromptStyle` and `promptStyleOf` and their callers.
- [x] 2.3 `seed.ts`: «Prompt immagini».
- [x] 2.4 Tests updated: an account without a key gets `generator` and the flags warning; no test expects `midjourney`.

## 3. Project package

- [ ] 3.1 `settings.ts`: «Prompt immagini» in the adventure to-do defaults; tests updated.

## 4. Web

- [ ] 4.1 Remove `PromptWording` and `Generation.wording`; components use the image wording (decision 4).
- [ ] 4.2 Tests updated: `prompt-wording.test.ts` goes or becomes a test that an account without a key sees the image wording.

## 5. Docs and e2e

- [ ] 5.1 e2e specs that expect «Images · Midjourney» or «Copy it into Midjourney.» expect the image wording.
- [ ] 5.2 `README.md` and `docs/design.md`: the fallback is no longer described.

## 6. Checks

- [ ] 6.1 Typecheck, and the test suites of format, layout, project, server (with a throwaway Postgres), web and desktop.
- [ ] 6.2 e2e suite.
- [ ] 6.3 `grep -rIn -i midjourney packages/*/src` lists only the file-name matching (`project/src/match.ts`, `project/src/images.ts`, `web/src/board/MatchHelp.tsx`, `web/src/board/intake.ts` and what they need).
