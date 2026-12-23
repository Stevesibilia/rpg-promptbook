## ADDED Requirements

### Requirement: Changing single entries of a template through the connector

`patch_template` SHALL apply 1 to 50 changes (set, add, remove, move) to one
of the user's templates and save the result as its next version, all or none.
A row SHALL be named by its uid or its name, never by its position. The rules
of `save_template_version` on the base version, the schema, the locked rows
and equal bodies SHALL apply. A path that names nothing, or a key the
template does not have, SHALL be refused with `unknown_path`.

#### Scenario: One requirement changed

- **WHEN** Claude sets `["sections", "Clima", "requirement"]` to `optional`
  on v3 of «Avventura Kulthos»
- **THEN** v4 is saved with that one change, and the answer lists it

#### Scenario: Sections reordered

- **WHEN** Claude moves the section «Clima» before «Premessa»
- **THEN** the next version has the new order and every row keeps its uid

#### Scenario: One change refused

- **WHEN** the second of two changes removes a locked section
- **THEN** the call is refused and no version is saved
