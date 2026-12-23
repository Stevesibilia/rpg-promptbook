# Design: claude-history-tools

## Decisions

**D1. `list_snapshots`** is a read tool: `projectId`, optional `kind`
(`claude`, `user`, `restore`), `limit` 1 to 50, 20 when omitted. It answers
what `listSnapshots` in `snapshots.ts` answers, newest first, without texts.

**D2. `restore_snapshot`** takes `projectId` and `snapshotId` and calls
`restoreSnapshot`, which stores a `restore` snapshot of the current text
first. It answers `restored` (the source's id, label and date) and
`snapshotId` (the one that holds the replaced text, so that the restore can
be taken back), plus `errors` and `warnings` from `check`. Check that the id
is a UUID as the other callers do: anything else is `not_found`. It is
destructive in its annotation. Its description says to tell the user which
snapshot it will restore, that the whole document is replaced, the user's own
edits since included, and that the template and the board do not change.

**D3. Only Claude's entries are corrected.** `update_brainstorm_entry` takes
`projectId`, `entryId`, and at least one of `title`, `ideas`, `decisions`,
`rejected`, `questions`, `date`. A list sent replaces the whole list. An
entry whose `by` is `user` is refused with `not_claudes_entry`: the log says
who wrote what, and an entry by the user that Claude rewrote would not. An
unknown id is `not_found`. Use the schemas of `add_brainstorm_entry`. Check
everything inside the one transaction before writing.

**D4. A date is `YYYY-MM-DD` or an ISO date-time.** A bare date is stored as
noon UTC of that day, so that it reads as the same day in the owner's time
zone. A date more than a day in the future is refused with `invalid_input`.
`add_brainstorm_entry` gets the same optional `date`; its description says to
use it when copying an older note. The log is sorted by date already
(`readLog`), in the app too.

**D5. No pinning.** It needs a new field, a control in the app and a mockup,
and the date solves the reported case.

**D6. `trash_project`** takes `projectId`, calls `binProject` and then
`sync.closeProject`, as `DELETE /api/projects/:id` does; share a function if
that stays small. It answers `id`, `title` and `keptDays` (`BIN_DAYS`). It is
destructive in its annotation, and its description says: only when the user
asks for this project by name; the user restores it from the app's bin within
30 days; a campaign's adventures stay and stand alone. No connector tool
restores or empties the bin. A project in the bin is already `not_found`.

**D7. No total of tools in tests.** Remove the count from the title of the
«lists the … tools» test in `mcp.test.ts` and its `toHaveLength(33)` line;
the comparison with `TOOL_NAMES` stays. #72 and #74 do the same, so the
branches merge cleanly.

**D8. Accepted while building.** `update_brainstorm_entry` checks the entry
before it opens the live document, and again inside the write: a refused call
that opened it moved the project's edit time. `trash_project` repeats the
route's two calls instead of sharing a function. `mcp-board.test.ts` had a
second count of the tools, removed too.

## Not touched

`packages/web`, `packages/desktop`, `packages/format`, `mcp/edits.ts`,
`mcp/templates.ts`, the REST routes' behaviour, migrations. #72 (document
edits) is built at the same time on another branch: shared files are
`mcp/tools.ts`, `mcp.test.ts` and `README.md`; keep edits there small.

## Risks

- The header comment of `mcp/tools.ts` says no tool deletes anything. Correct
  it: `trash_project` moves to the bin.
- When a write through the live document is still being stored while the
  project is binned, the store must not bring it back. Test it; report, do not
  work around it.
