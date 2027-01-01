## ADDED Requirements

### Requirement: Built-in templates for Not the End

The app SHALL come with two adventure templates for Not the End beside
«Avventura». «Open world Not the End» SHALL have places («Luoghi», prefix `L`)
and challenges («Sfide», prefix `S`), and no overview, reminders, truths, scene
map or clue table. «Avventura Not the End» SHALL have scenes (prefix `S`) and
challenges (prefix `SF`) with the overview and the scene map of «Avventura», and
no clue table. Both SHALL write references with the marker `→ Sfide:`, and both
SHALL be read-only, like every built-in. A copy of either SHALL keep its
challenges section, challenge fields, challenge prefix and unit words.

#### Scenario: In the list

- **WHEN** the user opens Settings → Document templates
- **THEN** «Adventures and one-shots» lists «Avventura», «Open world Not the
  End» and «Avventura Not the End», each «Built-in», v1, the last two with the
  system «Not the End»

#### Scenario: The open-world sample

- **WHEN** «L'acqua sale» is read with «Open world Not the End»
- **THEN** it has the places L1 to L5 and the challenges S1 to S3, and no error
  is reported

#### Scenario: A copy keeps the challenges

- **WHEN** the user duplicates «Open world Not the End», renames a section and
  saves
- **THEN** the copy is at v2 with the challenge fields, the challenge prefix and
  the unit words of the built-in

## MODIFIED Requirements

### Requirement: Template list

Settings → Document templates SHALL list the templates in two groups,
«Adventures and one-shots» and «Campaigns», as
[docs/mockups/templates.html](../../../docs/mockups/templates.html) state 1
shows them: name, latest version, «Built-in» and «Default» marks, origin,
game system and the number of projects using any version. Each group SHALL
have one default, which new projects of that kind preselect: an own template or
any built-in of that kind. «Delete» SHALL
be offered only for an own template no project uses.

#### Scenario: Make default

- **WHEN** the user presses «Make default» on «Avventura Kulthos»
- **THEN** it is marked «Default», «Avventura» is not, and the next new
  adventure preselects «Avventura Kulthos»

#### Scenario: Template in use

- **WHEN** a project uses version 1 of «Avventura Kulthos»
- **THEN** its row shows no «Delete», and the server refuses a delete with
  `template_in_use`

#### Scenario: A built-in as the default

- **WHEN** the user presses «Make default» on the built-in «Open world Not the
  End»
- **THEN** it is marked «Default», «Avventura» is not, it stays so after a
  reload, and the next new adventure or one-shot preselects it
