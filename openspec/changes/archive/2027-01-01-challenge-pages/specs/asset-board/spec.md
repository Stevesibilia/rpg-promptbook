## ADDED Requirements

### Requirement: Challenges on the board

An appendix row whose heading has a challenge's id SHALL be a row of the
board's Scenes tab like a scene's: it SHALL take image prompts, a music
prompt, images and tracks, and SHALL go in the CueBard export and the Markdown
export as a scene's row does. Add the appendix SHALL write one row per scene
and then one per challenge, and its toast SHALL count both. «Open the scene in
the document» on a challenge's row SHALL open the document at the challenge.

#### Scenario: Prompts on a challenge

- **WHEN** the appendix has the row `### S1. Ettore Brusa` of a challenge, and
  Claude writes an image prompt and a music prompt for S1
- **THEN** the board shows both on the S1 row, and the CueBard export has a cue
  group for it

#### Scenario: Add the appendix

- **WHEN** a document with the places L1 to L5 and the challenges S1 to S3 has
  no appendix, and the user presses Add the appendix
- **THEN** the document ends with the rows L1 to L5 and then S1 to S3

#### Scenario: From the board to the challenge

- **WHEN** the user presses «Open the scene in the document» on the row S1
- **THEN** the Document view opens with the heading of S1 in view
