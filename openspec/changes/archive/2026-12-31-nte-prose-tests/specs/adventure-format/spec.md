## ADDED Requirements

### Requirement: Numbers of tokens match their words

In a document whose game system names a token mark, the checks SHALL warn
(`system.tokens`) when a word of one of the system's tables is followed, with
only spaces between, by a bracket that holds one number of tokens different
from the number the table gives that word. The longest matching word SHALL be
the one compared. The warning SHALL sit on the bracket and name the word, the
number written and the number expected. A word with no bracket after it, a
bracket with no such word before it, text in code, the front matter and the
appendix SHALL NOT be checked. A document of a system without a token mark
SHALL get no such warning.

#### Scenario: A wrong number

- **WHEN** a Not the End place writes «Forzare la porta è difficile (3 b)»
- **THEN** a warning with code `system.tokens` names «difficile», 3 and 4

#### Scenario: Danger and its exception

- **WHEN** a Not the End challenge writes «Entrare è difficile (4 b) e
  abbastanza pericoloso (esci di scena estraendo 3 b). Diventa facile (2 b)
  se qualcuno apre dall'interno»
- **THEN** there is no `system.tokens` warning

#### Scenario: The longest word

- **WHEN** a Not the End document writes «è quasi impossibile (6 b)»
- **THEN** there is no `system.tokens` warning

#### Scenario: Ordinary Italian

- **WHEN** a Not the End document writes «è difficile capire che cosa vuole»
- **THEN** there is no `system.tokens` warning

#### Scenario: Another system

- **WHEN** a Kulthos document writes «è difficile (3 b)»
- **THEN** there is no `system.tokens` warning
