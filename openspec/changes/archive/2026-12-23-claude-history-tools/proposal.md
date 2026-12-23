# Snapshots, brainstorm fixes and the bin through the connector

## Why

Every Claude edit stores a snapshot that Claude can neither list nor restore.
Entries copied into the brainstorm log from older notes are dated today, above
newer ones, and cannot be corrected. Superseded projects go to the bin only
from the app (issue #73).

## What Changes

- `list_snapshots` and `restore_snapshot`, as History does in the app.
- `update_brainstorm_entry`: corrects an entry Claude wrote, its date
  included. `add_brainstorm_entry` takes an optional date.
- `trash_project`: moves a project to the bin (owner decision, 2026-12-23).
  Restoring from the bin and emptying it stay the user's, in the app.

## Impact

- `promptbook-project`: a date in `LogEntryPatch`.
- `promptbook-server`: a new `mcp/history.ts`, `mcp/tools.ts`.
- `README.md`, `docs/design.md`.
- Spec: `connector`.
