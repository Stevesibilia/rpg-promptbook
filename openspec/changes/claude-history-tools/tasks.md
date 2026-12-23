# Tasks: claude-history-tools

## 1. Snapshots

- [ ] 1.1 `list_snapshots` and `restore_snapshot` in `mcp/history.ts` (D1,
      D2).
- [ ] 1.2 Tests in a new `test/db/mcp-history.test.ts`: the list after two
      edits, by kind, limited; a restore seen by an open client, and taken
      back with the answered id; an id of another project and one that is not
      a UUID.

## 2. Brainstorm

- [ ] 2.1 `date` in `LogEntryPatch` and `updateLogEntry`, with unit tests.
- [ ] 2.2 `update_brainstorm_entry` and the date in `add_brainstorm_entry`
      (D3, D4).
- [ ] 2.3 Tests: an old date puts the entry below newer ones; one field
      changed and the others kept; a user's entry refused; a bad and a future
      date; no field.

## 3. Bin

- [ ] 3.1 `trash_project` (D6).
- [ ] 3.2 Tests: out of `list_projects`, in the app's bin and restorable
      there; an open client is told and disconnected; a second call is
      `not_found`; a campaign's adventure stays.

## 4. Everywhere

- [ ] 4.1 Every new tool in the read-grant and other-user tests of
      `mcp.test.ts`; annotations; D7.
- [ ] 4.2 `README.md` and `docs/design.md`, a few sentences.
- [ ] 4.3 Typecheck, server build, all package tests with
      `TEST_DATABASE_URL`, Prettier on the Markdown touched, in containers.
