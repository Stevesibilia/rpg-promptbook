## ADDED Requirements

### Requirement: Challenge settings kept by the template editor

The template editor SHALL show a section with the role `challenges` as a
locked row with its role and where it prints, and SHALL offer `challenge`
among the places of a box when the template has that role. The challenge
fields, the challenge prefix and the unit words SHALL stay unchanged through
any edit and save made in the editor, which does not edit them. The list of
changes between two versions SHALL name an added, removed, renamed, moved or
changed challenge field apart from the scene fields. The locks on save SHALL
treat challenge fields as scene fields: one with a role SHALL NOT be removed,
and no role SHALL be changed or added.

#### Scenario: Settings survive a save

- **WHEN** the user renames a section of a template with challenges and saves
- **THEN** the new version has the same challenge fields, challenge prefix and
  unit words as the version before

#### Scenario: A locked challenge field

- **WHEN** a new version leaves out the challenge field with the role `where`
- **THEN** the save fails with `invalid_template` naming that field

#### Scenario: A template without challenges

- **WHEN** the user opens the Boxes tab of a copy of «Avventura»
- **THEN** `challenge` is not offered as a place
