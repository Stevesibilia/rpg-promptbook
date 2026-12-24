## MODIFIED Requirements

### Requirement: Tools

The endpoint SHALL offer the tools this specification names, with input
schemas, descriptions and annotations. No tool SHALL change a seed that
has text, tick or remove to-do items, or delete anything for good, except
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

#### Scenario: Project created with a seed

- **WHEN** Claude calls `create_project` with a seed
- **THEN** the project's Inspiration view shows that text as its seed, with
  one version dated now

#### Scenario: Board tools listed

- **WHEN** a client lists the endpoint's tools
- **THEN** the list holds `get_board` as a read tool, `set_scene_prompts`,
  `add_image_prompt`, `update_image_prompt`, `add_music_prompt`,
  `update_music_prompt`, `generate_image` and `attach_atelier_image` as write
  tools, and `remove_image_prompt` and `remove_music_prompt` as destructive
  write tools

### Requirement: Updating a project's details through the connector

`update_project` SHALL change a project's title, status and front matter
fields, any of them in one call. A title SHALL be written both as the
project's title and in the front matter key with the role `title`. The front
matter key with the role `system` SHALL also set the project's system. Only
keys of the project's template SHALL be accepted. Every other line of the
document SHALL keep its bytes. Front matter that cannot be read SHALL be
refused with `invalid_front_matter`. A snapshot SHALL be stored first when
the text changes.

It SHALL also take a seed while the project's seed is empty. When the seed
has a different text, the call SHALL be refused with `seed_exists` and change
nothing.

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

#### Scenario: Empty seed filled

- **WHEN** Claude calls `update_project` with a seed on a project without one
- **THEN** the project has that seed, and no snapshot is stored

#### Scenario: Seed already written

- **WHEN** Claude calls `update_project` with a seed and a title on a project
  whose user wrote a seed
- **THEN** the call fails with `seed_exists`, and the seed and the title stay
