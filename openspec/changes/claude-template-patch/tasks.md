# Tasks: claude-template-patch

## 1. promptbook-format

- [ ] 1.1 Limits of 0 (D6), with tests: 0 clues and 0 scenes report nothing,
      a missing revelation is still an error, a negative number is refused.
- [ ] 1.2 `patchTemplate` (D1 to D3), exported, with tests: each change on
      sections, fields, boxes, keys and limits; by uid and by name; before
      and after; unknown and ambiguous names; the protected keys;
      `__proto__`; the input left as it was.

## 2. Server

- [ ] 2.1 `patch_template` (D4, D5) and the descriptions (D9).
- [ ] 2.2 Tests in `mcp-templates.test.ts`: a saved version with its
      `changes`; an old base; a locked row removed; an unknown key; the
      second of two changes failing saves nothing; a built-in; a read grant;
      another user's template; D8.

## 3. Web and docs

- [ ] 3.1 The two inputs (D7), with a unit test if the file has one.
- [ ] 3.2 `README.md` and `docs/design.md`, a few sentences.
- [ ] 3.3 Typecheck, server build, all package tests with
      `TEST_DATABASE_URL`, Prettier on the Markdown touched, in containers.
