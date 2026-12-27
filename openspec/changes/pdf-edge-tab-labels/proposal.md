# The adventure's edge tabs take their names from the document

## Why

The first edge tab of an adventure's PDF always reads «Notte» and the last
always reads «Schede». «Notte» comes from the one-shot template, where the
night is the evening of play: it is wrong for an adventure that lasts days,
or one set by daylight. The front matter key `linguetta` was specified to
name that tab, but the layout never reads it. A template that renames
«Schede» (as «Sfide») still gets a «Schede» tab.

## What Changes

- The first tab reads `linguetta`, or «Apertura» when the key is missing or
  empty (owner decision, 2026-12-27).
- The last tab reads the first word of the sheets section's heading in the
  template, as a campaign's tabs do.
- The footer and the review's thumbnails use the same names.
- A name of several words wraps inside its tab. It prints smaller only when
  its longest word is too wide, or its lines too tall, for the tab.
- A `linguetta` that YAML reads as a number or a boolean (`1890`) names the
  tab too.
- Each scene lights its own tab, also when two scenes have the same id.
- A campaign's tabs fit their names the same way (owner request, 2026-12-27).

An adventure without `linguetta` changes: «Notte» becomes «Apertura».

## Impact

- `promptbook-layout`: `src/input.ts`, `typst/avventura.typ`,
  `typst/campagna.typ`.
- Spec: `pdf`.
