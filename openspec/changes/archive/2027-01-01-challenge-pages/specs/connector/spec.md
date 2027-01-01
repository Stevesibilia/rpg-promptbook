## MODIFIED Requirements

### Requirement: Moving a section through the connector

`move_section` SHALL move a section before or after another one, or in a
campaign a heading before or after one of the same level, with its text
unchanged. Scenes, challenges, sheets and characters SHALL be refused with
`not_movable`. The template's order SHALL stay the one the checks expect: a
section out of order SHALL be written and reported.

#### Scenario: Section out of the template's order

- **WHEN** Claude moves «Indizi» before «Scene»
- **THEN** the section moves, and the result lists the `section.order` error

#### Scenario: A challenge is not moved

- **WHEN** Claude calls `move_section` with the challenge S1
- **THEN** the call fails with `not_movable` and the text is unchanged

## ADDED Requirements

### Requirement: Challenges through the connector

A challenge SHALL be a target like a scene, named by its id: `get_outline`
SHALL list it with the kind `challenge`, and `read_document`,
`replace_section`, `edit_section` and `replace_sections` SHALL take it, with
the same guards and reports. The board tools SHALL take a challenge's id
wherever they take a scene's, when the appendix has its row, and their
descriptions SHALL say so.

#### Scenario: Read and replace a challenge

- **WHEN** Claude reads the target «S1», a challenge, and sends
  `replace_section` with the hash it read
- **THEN** only the text of S1 changes, and the result reports the problems in
  it

#### Scenario: Prompts for a challenge

- **WHEN** Claude calls `set_scene_prompts` for the challenge S1, which has an
  appendix row
- **THEN** the prompts are written on the row S1 of the board

### Requirement: Adding a challenge through the connector

`add_challenge` SHALL append a challenge at the end of the section with the
role `challenges`, with the next free number after the template's challenge
prefix. It SHALL take the arguments of `add_scene` and answer as it does:
problems SHALL be reported and never refuse the challenge, a snapshot SHALL be
stored first, and undoing the edit SHALL remove the challenge alone. It SHALL
refuse a project whose template or document has no such section with
`no_challenge_section`, and a campaign with `not_an_adventure`, writing
nothing. The server instructions SHALL name the tool.

#### Scenario: A challenge added

- **WHEN** a document has the challenges S1 to S3 and Claude calls
  `add_challenge` with the title «Il maresciallo»
- **THEN** `### S4. Il maresciallo` stands at the end of «Sfide», and the
  result names S4 and lists its missing fields

#### Scenario: A template without challenges

- **WHEN** Claude calls `add_challenge` on a project on «Avventura»
- **THEN** the call fails with `no_challenge_section`, saying that the
  template has no section for challenges, and nothing is written

#### Scenario: Undo

- **WHEN** the user undoes Claude's `add_challenge` from the banner
- **THEN** S4 and the blank lines before it are gone, and text typed elsewhere
  since stays
