## ADDED Requirements

### Requirement: Challenges in the editor

The outline SHALL list the challenges under the section with the role
`challenges`, when the template has one, each with its id, its name and its
badge; clicking one SHALL move the cursor to its heading.
Challenges SHALL NOT be reordered in the outline. The Document view SHALL open
a challenge by its id in the address, as it opens a scene. With the cursor in
a challenge, the inspector's This scene SHALL list the template's challenge
fields in order, ticked when present and with an Insert button when missing,
and the read-aloud row when the template allows one there. The live preview
SHALL style a challenge's id as it styles a scene's, and the syntax sheet SHALL
list the challenge fields and the challenge prefix. With a template without
that role nothing in the editor SHALL change.

#### Scenario: Challenges in the outline

- **WHEN** the user opens a document with the challenges S1 to S3 under
  «Sfide»
- **THEN** the outline lists S1, S2 and S3 under «Sfide», and a problem in S2
  counts on the badge of S2

#### Scenario: Open a challenge from its address

- **WHEN** the user opens `/projects/<id>?scene=S1`, and S1 is a challenge
- **THEN** the heading of S1 is in view with the cursor on it

#### Scenario: Insert a missing field

- **WHEN** the cursor is in a challenge without «Dove» and the user presses its
  Insert
- **THEN** `**Dove:** ` is written in its place among the challenge's fields,
  with the cursor after it

### Requirement: New challenge from the insert menu

The insert menu SHALL offer «New challenge» under a section with the role
`challenges`, and in a challenge. It SHALL write a heading with the template's
challenge prefix and the next free number, and the template's required and
recommended challenge fields in order, empty, with the cursor after the
heading's id. In a challenge the menu SHALL also offer its missing fields, the
callouts allowed in challenges and the reference, and no reactions table.

#### Scenario: The next challenge

- **WHEN** «Sfide» holds S1 to S3 and the user types `/` on an empty line in it
  and chooses New challenge
- **THEN** the line becomes `### S4. ` with the cursor after it, followed by
  the template's required and recommended challenge fields

#### Scenario: A template without challenges

- **WHEN** the user opens the insert menu in an adventure on «Avventura»
- **THEN** «New challenge» is not in it
