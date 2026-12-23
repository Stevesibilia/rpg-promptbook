# Design: claude-document-edits

## Decisions

**D1. `update_project` writes the title in both places.** Input:
`projectId`, and at least one of `title`, `status`, `frontMatter` (else
`invalid_input`). `title` sets the project's title and the front matter key
with the role `title`, because the PDF prints the second and the list shows
the first. A document without that key gets it.

**D2. `frontMatter` is a record of key to string, list of strings, or null.**
Null removes the key. Only keys of the project's template
(`template.meta`) are taken, others are refused with `unknown_key` and the
valid keys. The key with the role `title` is refused with a message naming
`title`. The key with the role `system` also sets the metadata's system, with
a new `setSystem` in `promptbook-project`; null sets it to an empty string.
At most 30 keys; a value at most `LIMITS.text`, a list at most `LIMITS.list`.

**D3. Front matter is edited by line, not rewritten.** A pure function in
`promptbook-project`, `frontMatterEdits(text, changes, keys)`, answers text
edits. `packages/web/src/editor/licence.ts` (`licenceEdits`) shows the shape:
the lines of a changed key are replaced, every other line keeps its bytes,
comments and quotes included. A new key goes at its place in the template's
order. A value is written with `yaml`'s `stringify` (`lineWidth: 0`), so
quotes, colons and accents are right. CRLF documents keep CRLF. No front
matter: one is added at the top. Front matter that is not valid YAML, or not
closed, is refused with `invalid_front_matter`, nothing changed. After the
edits the result is parsed again and each key must read as the value sent.
Leave the web client's `licence.ts` as it is.

**D4. One transaction, a snapshot only when the text changes.** Follow
`updateProjectTemplate` in `mcp/templates.ts`: a plain `live.transact` when
there is no text edit, else `snapshotThenWrite` with the metadata in `also`
and the template unchanged in `still`. The snapshot has the tool
`update_project`, no target, the label «Project details»; History's Restore
brings the text back, the banner's Undo does not apply. Answers `id`,
`title`, `status`, `system`, `previousTitle`, `snapshotId` (null without a
text change), `errors` and `warnings` as `update_project_template` does.

**D5. `edit_section` needs no hash.** Input: `projectId`, `target`,
`oldText`, `newText`. The old text is the guard: it must occur exactly once
in the target's live text, compared byte for byte, overlapping matches
counted. None is `text_not_found`; more than one is `text_not_unique` with
the count. `newText` may be empty; equal texts are `no_changes`. The new
target then goes through the same rules as `replace_section` (heading, one
target exactly, problems reported, snapshot with target, so Undo works).
Share `replaceSection`'s planning code instead of copying it. The tool is
recorded as `edit_section`; undo in `snapshots.ts` treats every tool but
`add_scene` as a replacement, which is right.

**D6. `replace_sections` takes 1 to 20 `{ target, markdown, hash }`.** All
targets are located and all hashes checked on the same live text before
anything is written; the first failure refuses the whole call and its message
names the target. Two edits of the same or overlapping spans (the
Pregenerati block and one of its characters) are `overlapping_targets`. The
new texts are applied from the last span to the first, then every target must
read as exactly its new text. One snapshot, no target, label
«N sections: S1, S3, …», cut to `LABEL_MAX`. One write of the quota. The
result has the counts before and after, and per target its `target`, `title`,
`hash` and `problems`. The markdown of a call is at most 200,000 characters
together, below the 1 MB body limit.

**D7. `move_section` takes `target` and exactly one of `before` and
`after`.** Both are targets of kind `section`, or in a campaign `heading`s of
the same level; anything else is `not_movable` (scenes keep their ids and the
app moves them). The span moves with its text unchanged and one blank line
between blocks; a move to where it already is, is `no_changes`. After the
move the document must hold the same targets with the same texts, else
`invalid_markdown`: a document with an unclosed fence can break this. One
snapshot with no target, label «Moved <title>». The result has the counts and
the problems of the moved section plus any `section.order` and
`section.synopsis.first` problem, wherever it stands. The description says
that the template decides the order and that the order is changed for good in
the template.

**D8. Annotations.** `update_project` and `edit_section` and `move_section`:
write, not destructive. `replace_sections`: destructive, as
`replace_section`. `update_project` is idempotent, the others are not.

**D9. Every edit goes through the same path**: `requiredText` schemas,
`snapshotThenWrite`, `pruneClaudeSnapshots`, `check`. No tool writes the seed.

**D10. No total of tools in tests.** Remove the count from the title of the
«lists the … tools» test in `mcp.test.ts` and its `toHaveLength(33)` line;
the comparison with `TOOL_NAMES` stays. #73 and #74 do the same, so the
branches merge cleanly.

**D11. One Yjs edit per changed span.** A write that changes distant parts
leaves the text between them alone, so that cursors there stay and text typed
offline there merges in its place. Text typed offline inside a part that was
moved or replaced is kept but not carried along: it lands where the old text
was, at the old place of a moved section or beside the new text of a replaced
one.

**D12. Accepted while building.**

- `edit_section`, `replace_sections` and `move_section` plan again, up to
  three times, when the document moves under them, every check included, then
  answer `document_busy`. One attempt would refuse the call whenever the user
  types anywhere. `replace_section` and `add_scene` keep their one attempt.
- Every edit also checks, inside the write, that the project's template is
  the one it was planned with.
- Front matter closed with `...` counts as not closed, as in the format
  package. Front matter written as `{a: 1}` is refused.
- A changed key loses the comment on its own lines. A key that already reads
  as the value sent is left as written.
- Removing a key that sits between a `|+` text and a blank line is refused:
  the blank line would join that text.
- A move leaves one blank line around the moved block and at the place it
  left.

## Rejected

- A separate `rename_project`: `update_project` covers it.
- JSON Patch on the document: Claude reads Markdown, not offsets.
- A template switch for the order check: owner decision, 2026-12-23.

## Not touched

`packages/web`, `packages/desktop`, `packages/format`, `mcp/templates.ts`,
the snapshot routes, migrations. #73 (snapshots, brainstorm, bin) and #74
(templates) are built at the same time on other branches: shared files are
`mcp/tools.ts`, `mcp.test.ts` and `README.md`; keep edits there small.

## Risks

- `snapshots.tool` or the web client may assume a known tool name. If so,
  report it; do not add a migration.
- `yaml` may write a string so that it reads back as another type; the parse
  in D3 catches it. Report a case that cannot be written.
