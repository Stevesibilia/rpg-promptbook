## ADDED Requirements

### Requirement: Snapshots through the connector

`list_snapshots` SHALL list a project's snapshots, newest first, without
their texts, optionally of one kind. `restore_snapshot` SHALL put a
snapshot's text back as the whole document, after storing a snapshot of the
text it replaces, and SHALL answer that snapshot's id. Open editors SHALL
show the restored text without a reload.

#### Scenario: Restore taken back

- **WHEN** Claude restores a snapshot, then restores the one whose id the
  first call answered
- **THEN** the document reads as it did before the first call

#### Scenario: Snapshot of another project

- **WHEN** Claude sends the id of a snapshot of another project
- **THEN** the call fails with `not_found` and nothing changes

### Requirement: Correcting a brainstorm entry through the connector

`update_brainstorm_entry` SHALL change the fields sent of an entry Claude
wrote, its date included, and SHALL refuse an entry the user wrote with
`not_claudes_entry`. `add_brainstorm_entry` SHALL accept an optional date. A
date in the future SHALL be refused. The log SHALL stay ordered by date.

#### Scenario: Older note copied

- **WHEN** Claude adds an entry with the date 2026-10-04 to a log whose
  latest entry is of 2026-12-01
- **THEN** the entry stands below the newer ones, in the app too

#### Scenario: Entry by the user

- **WHEN** Claude calls `update_brainstorm_entry` on an entry written in the
  app
- **THEN** the call fails with `not_claudes_entry` and the entry is unchanged

### Requirement: Moving a project to the bin through the connector

`trash_project` SHALL move a project to the bin as the app does, and SHALL be
annotated as destructive. Its description SHALL say to use it only when the
user asks. No tool SHALL restore a project from the bin or empty it.

#### Scenario: Superseded project

- **WHEN** Claude calls `trash_project` on a project
- **THEN** the project leaves the list, the app's bin shows it, and the user
  can restore it there
