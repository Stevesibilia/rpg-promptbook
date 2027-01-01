## Context

`generator-prompt-rules` gave each account a prompt style: `generator` when its image provider is usable, `midjourney` otherwise. The style picks the rules `get_board` answers, the warnings of the two prompt tools, and (through the generation status) the board's wording. The owner no longer uses Midjourney, so the second style has no user.

## Goals / Non-Goals

**Goals:** no account is told to write Midjourney prompts, by the connector or by the board.

**Non-Goals:**

- Matching dropped files by Midjourney file names, its help text and the first-words comparison inside it stay. Images downloaded before today still find their prompt.
- No change to what Generate sends: the text before the first flag, and `--ar` read as the shape.
- No migration of saved settings or of to-dos in existing projects.
- `docs/mockups/` and archived changes keep their wording.

## Decisions

1. **One style, and the field stays.** `imageRules.style` is always `generator`. Removing the field would break a client that reads it; a constant costs nothing. On the server the type `PromptStyle` and `promptStyleOf` go, since nothing branches on them any more.
2. **One set of rules, reworded for every account.** The generator rules stay as they are except two phrases: «which this account generates on the board» goes, and «No Midjourney flags (--v, --style, --no and the rest)» becomes «No flags (--v, --style, --no and the rest)». `MIDJOURNEY_RULES` is deleted. The pointer text in the tool descriptions and the server instructions lose «for Midjourney otherwise».
3. **Warnings.** The flags warning («Flags other than --ar are left out of what is sent: …») is given to every account. The first-words warning is deleted with its helper: it existed for Midjourney downloads, and an image generated on the board or attached from Atelier is placed by id.
4. **Board wording is the image wording, always.** `PromptWording` and the `wording` field of `Generation` go; the components use the image strings directly. The requirement «Board wording follows the generation setting» is replaced by «Board wording» (same wording list, no condition). Every other requirement of `asset-board` that quotes «Images · Midjourney», «Midjourney prompt», «a name, then a Midjourney prompt.» or «Copy it into Midjourney.» is modified to quote the image wording. These edits change words only.
5. **To-do default.** «Prompt Midjourney» becomes «Prompt immagini» in the built-in adventure template and in the demo seed. A user whose settings are saved keeps his list.
6. **No mockup.** The image wording is already on screen for generating accounts and was agreed in `generator-prompt-rules`. No new screen, control or state.

## Risks / Trade-offs

- An account without a key reads rules written for GPT Image and Nano Banana and `--ar` shapes it cannot use on the board. Accepted: the prompts are still good prose for any generator, and the owner pastes them into Atelier.
- A saved «Prompt Midjourney» to-do stays in the owner's settings and projects until he renames it. Named in the release note to the owner.
