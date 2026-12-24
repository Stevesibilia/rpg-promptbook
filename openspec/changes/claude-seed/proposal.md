# The seed through the connector

## Why

A project Claude creates has no seed, so the user pastes the original idea by
hand in the app (issue #78). The app and the server already take a seed at
creation; only the connector does not pass it on.

## What Changes

- `create_project` takes an optional `seed`.
- `update_project` takes a `seed` while the project has none.
- An existing seed stays the user's (owner decision, 2026-12-24): Claude never
  changes it.

## Impact

- `promptbook-server`: `mcp/tools.ts`, `mcp/project.ts`.
- `README.md`, `docs/design.md`.
- Spec: `connector`.
