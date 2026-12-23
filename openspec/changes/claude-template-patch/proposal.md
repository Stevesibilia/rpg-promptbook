# Small template changes through the connector

## Why

Any change to a document template means sending the whole template again.
A template also cannot turn off the minimum number of clues per revelation,
so one without a clue table reports missing clues in every project (issue
#74).

## What Changes

- `patch_template`: changes single entries of one of the user's templates and
  saves the next version, under the same rules as `save_template_version`.
- The minimum of clues and of scenes per revelation may be 0, which turns
  that check off, in the template editor too.

## Impact

- `promptbook-format`: the limits' schema, a pure `patchTemplate`.
- `promptbook-server`: `mcp/templates.ts`.
- `promptbook-web`: the lower bound of two number inputs.
- `README.md`, `docs/design.md`.
- Specs: `connector`, `adventure-format`.
