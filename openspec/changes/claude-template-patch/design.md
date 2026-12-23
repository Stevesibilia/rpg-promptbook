# Design: claude-template-patch

## Decisions

**D1. Input of `patch_template`:** `templateId`, `baseVersion`, `note` as in
`save_template_version`, and `changes`, 1 to 50 of:

- `{ op: 'set', path, value }`: a value or a whole row replaced; an absent
  optional key added.
- `{ op: 'remove', path }`: a row of a list, or an optional key.
- `{ op: 'add', path, value, before? | after? }`: `path` names a list; the
  row goes at the end, or beside the row named.
- `{ op: 'move', path, before? | after? }`: a row, exactly one of the two.

`path` is an array of strings, such as `["sections", "Clima",
"requirement"]` or `["limits", "revelationClues"]`.

**D2. A step into a list names a row**: by `uid`, else by its exact name (a
section's or a forbidden word's `name`, a field's `label`, a key's `key`, a
box's `type` or `type|meta`). Never by index: a change before it would move
the index. No match is `unknown_path`, more than one is `ambiguous_path`; both
messages give the change's position and list the valid names. A list of plain
strings (`allowedIn`) is only set whole.

**D3. A pure function, `patchTemplate(template, changes)`, in
`packages/format/src/template/patch.ts`.** It works on a deep copy, applies
the changes in order and reads own properties only, so `__proto__` or
`constructor` is `unknown_path`. `id`, `version`, `kind` and `copiedFrom`
cannot be changed. Errors are thrown as a typed error the server turns into
the tool's refusal.

**D4. The result is saved through `saveTemplateVersion`**, with its schema,
locks, uids, version conflict and `no_changes`. All or nothing. The schema
drops unknown keys in silence: a `set` or `add` whose value does not survive
the parse is refused with `unknown_path` instead of being lost.

**D5. The base is the version named**, read as `save_template_version` reads
it. A built-in is refused as that tool refuses it. The answer is the same:
`id`, `version`, `note`, `changes`.

**D6. Zero turns a check off.** `limits.revelationClues` and
`limits.revelationScenes` become `z.int().nonnegative()`. In
`checks/clues.ts` a minimum of 0 never reports, which the comparisons already
do: add the tests. The other limits stay positive. The built-ins stay 3 and 2.

**D7. The template editor's two inputs get `min={0}`** (`TemplateRows.tsx`,
`NumberInput` takes `min` already). No new text or control, so no mockup.

**D8. No total of tools in tests.** Remove the count from the title of the
«lists the … tools» test in `mcp.test.ts` and its `toHaveLength(33)` line;
the comparison with `TOOL_NAMES` stays. #72 and #73 do the same, so the
branches merge cleanly.

**D9. Descriptions.** `patch_template` is a write, not destructive, not
idempotent. `save_template_version`, `get_template` and `INSTRUCTIONS` name
`patch_template` first for small changes.

**D10. Accepted while building.**

- A row replaced by `set` keeps its uid when the value has none, so that a
  rename does not read as removed and added.
- What the schema would drop is looked for on the whole result, so that
  refusal names the key's path and not the change's position.
- `invalid_change` is a third refusal: a protected key, a missing value,
  `before` and `after` both or neither, a row moved beside itself.
- `set` adds only the last key of a path; an absent object is set whole.
- A box with a `meta` is named `type|meta` only.

## Rejected

- JSON Patch with pointers: rows by index are fragile, and names hold `/`.

## Not touched

`mcp/edits.ts`, `mcp/history.ts`, the desktop, migrations. #72 and #73 are
other branches; shared files are `mcp/tools.ts`, `mcp.test.ts` and
`README.md`; keep edits there small.

## Risks

- A desktop app older than this release cannot read a template with a 0 and
  falls back as for an unknown template. It updates itself. Report what it
  does; do not work around it.
