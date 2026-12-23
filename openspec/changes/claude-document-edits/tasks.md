# Tasks: claude-document-edits

## 1. promptbook-project

- [x] 1.1 `frontMatterEdits` (D3) and `setSystem` (D2), exported.
- [x] 1.2 Tests: a value replaced with every other byte kept (comments,
      quotes, CRLF); a multi-line and a list value replaced; a key added in
      the template's order; a key removed; no front matter; invalid and
      unclosed front matter; values with `:`, `#`, quotes, accents, `yes`,
      `1`, a leading `-`.

## 2. update_project

- [x] 2.1 The tool in `mcp/project.ts` (D1, D2, D4).
- [x] 2.2 Tests in a new `test/db/mcp-edits.test.ts`: title in the list, the
      document and an open client; status only, with no snapshot; system in
      both places; unknown key, title key, no field; one snapshot, restored.

## 3. edit_section and replace_sections

- [x] 3.1 `edit_section` (D5) and `replace_sections` (D6).
- [x] 3.2 Tests: found once, never, twice, overlapping; undo after an edit;
      a heading broken by the edit; three targets written with one snapshot;
      a stale hash in the last one changes nothing; overlapping targets; a
      campaign.

## 4. move_section

- [x] 4.1 `move_section` (D7).
- [x] 4.2 Tests: before, after, first, last; the order problem reported; the
      text of every target unchanged; a scene refused; a campaign heading.

## 5. Everywhere

- [ ] 5.1 Every new tool in the read-grant and other-user tests of
      `mcp.test.ts`; annotations (D8); D10.
- [ ] 5.2 `INSTRUCTIONS`: the paragraph on editing names `edit_section` for a
      small change and `replace_sections` for several.
- [ ] 5.3 `README.md` and `docs/design.md`, a few sentences.
- [ ] 5.4 Typecheck, server build, all package tests with
      `TEST_DATABASE_URL`, Prettier on the Markdown touched, in containers.
