## MODIFIED Requirements

### Requirement: Revelations and clues agree

The model SHALL read revelations (`- **R1.** …` under `**Rivelazioni**`),
clues written in scenes (`- **I1.** text (R1)`), the clue tracker and the scene
map. These SHALL be errors: a revelation with fewer clues than the
template's minimum (three in the built-ins); a clue
pointing at a missing revelation or scene; a tracker clue written in no scene;
a scene missing from the map or a map row without a scene; `Indizi qui` with
clue numbers but no text. These SHALL be warnings: all clues of a revelation in
fewer scenes than the template's minimum (two in the built-ins); a tracker clue not written in the scene the tracker gives. A minimum of zero SHALL turn
its check off.

#### Scenario: Too few clues

- **WHEN** R2 is linked by two clues in the tracker
- **THEN** an error with code `clue.revelation.count` says R2 has 2 clues
  (minimum 3)

#### Scenario: Minimum of zero

- **WHEN** a template's minimum of clues per revelation is 0 and R2 has none
- **THEN** no `clue.revelation.count` problem is reported
