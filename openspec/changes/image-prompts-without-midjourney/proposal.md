## Why

The owner stopped using Midjourney on 2027-01-01 and makes images with Atelier. Promptbook still treats Midjourney as the fallback: an account that cannot generate on the board gets Midjourney prompt rules from the connector and Midjourney wording on the board, and a new user's to-do list starts with «Prompt Midjourney».

## What Changes

- The connector gives every account the same image prompt rules. `imageRules.style` is always `generator`, and the rules no longer say the account generates on the board.
- `add_image_prompt` and `update_image_prompt` warn about flags other than `--ar` for every account. The warning about two prompts starting with the same words is gone.
- The board uses the image wording for every account: «Images», «Image prompt for…», «Added <label>.».
- A new user's to-do template for adventures starts with «Prompt immagini» instead of «Prompt Midjourney». Settings already saved are not touched.

Not in this change: files dropped on the board still find their prompt by a Midjourney file name, and the help panel still explains that rule, so images made before today keep matching.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `connector`: one prompt style and one set of image prompt rules for every account; the warnings of `add_image_prompt` and `update_image_prompt`.
- `asset-board`: the board's wording no longer depends on the generation setting; the requirements that quote the Midjourney wording quote the image wording.
- `projects`: the built-in to-do template of a new user.

## Impact

- `packages/server`: `mcp/board.ts` (rules, tool descriptions, warnings), `images/start.ts` (prompt style), `seed.ts`.
- `packages/web`: `board/` (wording in `generate.ts`, `context.ts`, `summary.ts`, `ImageHalf.tsx`, `GeneralView.tsx`, `ImagePrompt.tsx`, `PromptEditor.tsx`, `ClaudeCard.tsx`, `actions.ts`).
- `packages/project`: `settings.ts` (to-do defaults).
- Tests in the three packages and the e2e specs that expect the Midjourney wording.
- `README.md` and `docs/design.md` where they describe the fallback.
- The server instructions of the connector («for Midjourney otherwise») and any client that reads `imageRules.style`: the value `midjourney` no longer occurs.
