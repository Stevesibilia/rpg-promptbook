## ADDED Requirements

### Requirement: A token mark for running text

A game system SHALL be able to name a token mark, the short text that follows
a number of tokens written in running text; the mark is optional. A number of
tokens SHALL be an integer, a space and the mark, not followed by a letter or
a digit. A system without a mark SHALL have no numbers of tokens in its text.
The built-in Not the End SHALL name «b».

#### Scenario: Not the End's mark

- **WHEN** the built-in Not the End is read
- **THEN** its token mark is «b», and «difficile (4 b)» holds the number of
  tokens 4

#### Scenario: A system without a mark

- **WHEN** the built-in Kulthos is read
- **THEN** it has no token mark

### Requirement: Not the End's words as the books write them

The tables of the built-in Not the End SHALL accept the words of the manual
and of the published adventures, in the masculine and in the feminine, and
give each the same number. Difficulty: «facilissimo» 1, «facile» 2,
«normale» and «media» 3, «difficile» 4, «difficilissimo» 5, «quasi
impossibile» 6, «impossibile» none. Danger: «per niente pericoloso» none,
«poco pericoloso» 4, «abbastanza pericoloso» 3, «molto pericoloso» 2,
«moltissimo pericoloso» and «estremamente pericoloso» 1.

#### Scenario: The manual's words in a row

- **WHEN** a Not the End challenge writes `Prove` with the sub-bullet
  `Convincerlo: normale · moltissimo pericoloso`
- **THEN** the row reads difficulty 3 tokens and danger 1 token

#### Scenario: The feminine still reads

- **WHEN** a Not the End challenge writes `Prove` with the sub-bullet
  `Sfondarlo: difficilissima · molto pericolosa`
- **THEN** the row reads difficulty 5 tokens and danger 2 tokens
