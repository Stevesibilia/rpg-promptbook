# Finer document edits through the connector

## Why

Through the connector Claude cannot rename a project, change its status or
its front matter, and must rewrite a whole section to change one line.
Several sections take one call each and can stop halfway. Sections cannot be
moved (issue #72).

## What Changes

- `update_project`: title, status and front matter fields.
- `edit_section`: one passage of a target replaced, old text for new text.
- `replace_sections`: several targets replaced in one write, all or none.
- `move_section`: a section moved before or after another. The
  `section.order` check stays: a different order is reported (owner decision,
  2026-12-23).
- The `Tools` requirement no longer lists or counts every tool: each tool has
  its own requirement.

## Impact

- `promptbook-project`: front matter edits, a writer for the system.
- `promptbook-server`: `mcp/edits.ts`, `mcp/tools.ts`, a new `mcp/project.ts`.
- `README.md`, `docs/design.md`.
- Spec: `connector`.
