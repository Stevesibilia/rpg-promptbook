## MODIFIED Requirements

### Requirement: Tools

The endpoint SHALL offer the tools this specification names, with input
schemas, descriptions and annotations. No tool SHALL write the seed, tick or
remove to-do items, or delete anything for good, except
`remove_image_prompt`, which removes an image prompt and never a file,
`remove_music_prompt`, which removes a General music prompt and never a
file, and `delete_template`, which deletes a document template no project
uses. The descriptions SHALL tell Claude to read a project's brainstorm log
first in a new chat. Everything a tool writes SHALL be marked as Claude's
where the data has an author, and SHALL reach the project's open editors
without a reload.

#### Scenario: Brainstorm entry saved

- **WHEN** Claude calls `add_brainstorm_entry` with a title, two ideas, a
  rejected idea with why and an open question
- **THEN** the project's brainstorm log has that entry first, via Claude,
  dated now

#### Scenario: Project created

- **WHEN** Claude calls `create_project` with the title «La fiera di
  Randazzo» and the category one-shot
- **THEN** a draft one-shot exists with the user's one-shot skeleton and
  to-do template and no seed

#### Scenario: Board tools listed

- **WHEN** a client lists the endpoint's tools
- **THEN** the list holds `get_board` as a read tool, `set_scene_prompts`,
  `add_image_prompt`, `update_image_prompt`, `add_music_prompt`,
  `update_music_prompt`, `generate_image` and `attach_atelier_image` as write
  tools, and `remove_image_prompt` and `remove_music_prompt` as destructive
  write tools

## ADDED Requirements

### Requirement: Updating a project's details through the connector

`update_project` SHALL change a project's title, status and front matter
fields, any of them in one call. A title SHALL be written both as the
project's title and in the front matter key with the role `title`. The front
matter key with the role `system` SHALL also set the project's system. Only
keys of the project's template SHALL be accepted. Every other line of the
document SHALL keep its bytes. Front matter that cannot be read SHALL be
refused with `invalid_front_matter`. A snapshot SHALL be stored first when
the text changes.

#### Scenario: Project renamed

- **WHEN** a project is open in the app and Claude calls `update_project`
  with the title «La fiera di Catania»
- **THEN** the open app, the projects list and the front matter's `titolo`
  show the new title without a reload, and no other line changed

#### Scenario: Status only

- **WHEN** Claude calls `update_project` with only the status in progress
- **THEN** the status changes and no snapshot is stored

#### Scenario: Unknown key

- **WHEN** Claude sends the front matter key `colore`, which the template
  does not have
- **THEN** the call fails with `unknown_key`, lists the valid keys, and
  nothing changes

### Requirement: Editing one passage through the connector

`edit_section` SHALL replace one passage of a target with a new text when the
old text occurs exactly once in the target's current text, and SHALL
otherwise refuse with `text_not_found` or `text_not_unique`. The rules of
`replace_section` on headings, reported problems, snapshots and undo SHALL
apply.

#### Scenario: One line changed

- **WHEN** Claude sends a line of S3 and its new wording
- **THEN** only that line changes, and Undo puts it back

#### Scenario: Passage found twice

- **WHEN** the old text occurs twice in S3
- **THEN** the call fails with `text_not_unique` and the count, and nothing
  changes

### Requirement: Replacing several sections through the connector

`replace_sections` SHALL replace 1 to 20 targets in one transaction, each
with the hash of the text Claude read, and SHALL write none of them when any
is refused. Targets that overlap SHALL be refused with
`overlapping_targets`. One snapshot SHALL be stored for the whole call.

#### Scenario: One stale hash

- **WHEN** Claude sends S1, S2 and S3, and the user typed in S3 since it was
  read
- **THEN** the call fails with `changed_since_read`, names S3, and S1 and S2
  are unchanged

### Requirement: Moving a section through the connector

`move_section` SHALL move a section before or after another one, or in a
campaign a heading before or after one of the same level, with its text
unchanged. Scenes, sheets and characters SHALL be refused with
`not_movable`. The template's order SHALL stay the one the checks expect: a
section out of order SHALL be written and reported.

#### Scenario: Section out of the template's order

- **WHEN** Claude moves «Indizi» before «Scene»
- **THEN** the section moves, and the result lists the `section.order` error
