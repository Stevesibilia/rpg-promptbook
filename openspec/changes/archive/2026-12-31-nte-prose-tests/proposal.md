# Not the End tests written as prose

## Why

The published Not the End adventures write a test as a sentence: «Entrare di
nascosto è difficile (4 b) e abbastanza pericoloso (esci di scena estraendo
3 b)». The owner writes his adventures the same way (decision 2026-12-31,
Stevesibilia/rpg-promptbook#82), in a challenge and in the side note of a
place. Promptbook reads a test only in the `Prove` rows of a `Sfida` sheet,
and only with the words of its own table: «normale», «moltissimo pericoloso»
and every masculine form are refused. So a real adventure gets no help: a
number that does not match its word goes unnoticed, and the PDF prints the
letter «b» where the books print a token.

## What Changes

- The Not the End tables accept the words of the manual and of the published
  adventures, masculine and feminine: «normale» beside «media», «moltissimo
  pericoloso» beside «estremamente pericoloso».
- A game system may name the mark that follows a number of tokens in running
  text. Not the End names «b».
- A new warning, `system.tokens`: in a document of such a system, a word of
  one of its tables followed by a bracket that holds a number of tokens must
  carry the number its table gives.
- In the PDF of such a document, a number of tokens in running text prints
  the number followed by a drawn token, not the letter (agreed mockup
  `docs/mockups/open-shapes.html`).

Documents of systems without a token mark do not change, in the checks or in
the PDF. The `Prove` rows of a `Sfida` sheet read as before.

## Impact

- `promptbook-format`: `src/systems.ts`, `src/systems/nte.ts`, a new check.
- `promptbook-layout`: `src/input.ts`, `typst/avventura.typ`.
- Specs: `game-systems`, `adventure-format`, `pdf`.
