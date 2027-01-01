## MODIFIED Requirements

### Requirement: Image prompt rules follow the generation setting

The server SHALL give every account the same image prompt rules, whatever
its generation setting. `get_board` SHALL answer `imageRules` with the
style `generator` and the rules. The rules SHALL ask for natural prose in
English, quoted text for words in the image, exclusions as a sentence, and
no flags except a final `--ar` of 16:9, 3:2, 1:1 or 2:3. They SHALL NOT
name Midjourney and SHALL NOT say that the account generates on the board.

#### Scenario: Account that generates on the board

- **WHEN** an account whose OpenRouter key is saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules name `--ar 2:3`
  and do not name `--v 8.1`

#### Scenario: Account without a key

- **WHEN** an account with no key or token saved calls `get_board`
- **THEN** `imageRules.style` is `generator` and its rules are the same as
  for an account with a key

#### Scenario: No Midjourney in the rules

- **WHEN** any account calls `get_board`
- **THEN** the text of `imageRules.rules` does not contain «Midjourney»
