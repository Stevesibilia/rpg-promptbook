## ADDED Requirements

### Requirement: References in a template with challenges

The button «→ Sheet» of the inspector SHALL read «→ Reference» when the template
has a section with the role `challenges`, and the entry «Sheet reference» of the
insert menu SHALL read «Reference»; both SHALL write the same marker as before.
After the references marker the completion SHALL offer the document's challenges,
each with its id and its title, and then its sheet names, also when the document
has no sheets. It SHALL narrow by the id or by the title, and choosing a
challenge SHALL write its id alone. With a template without that role the
labels and the completion SHALL stay as they are.

#### Scenario: A challenge from the completion

- **WHEN** the document has the challenges S1 to S3 and no sheets, and the user
  types `→ Sfide: ` in a place and chooses «S2. La galleria»
- **THEN** the line reads `→ Sfide: S2`

#### Scenario: Found by its title

- **WHEN** the user types `→ Sfide: Brusa`
- **THEN** the completion offers «S1. Ettore Brusa», and choosing it leaves
  `→ Sfide: S1`

#### Scenario: Challenges and sheets

- **WHEN** the document has the challenge S1 and the sheet «Maresciallo Sartori»
- **THEN** the completion offers «S1. Ettore Brusa», then «Maresciallo Sartori»

#### Scenario: A template without challenges

- **WHEN** the user opens the insert menu in a scene of an adventure on
  «Avventura»
- **THEN** it lists «Sheet reference», and after `→ Schede: ` only the sheet
  names complete
