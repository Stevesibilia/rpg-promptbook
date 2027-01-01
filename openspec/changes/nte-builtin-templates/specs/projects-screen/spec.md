## MODIFIED Requirements

### Requirement: New project dialog

New project (and ⌘N or Ctrl+N) SHALL open a dialog with three category cards
(Campaign, Adventure, One-shot), Title, Campaign (hidden for a campaign),
System with the user's previous systems as suggestions and the default
system from settings pre-filled, a Template select with the kind's templates and
its default preselected, Status (Draft or In progress), and an
optional Seed. A preview SHALL show the skeleton document and the to-do list
the project will start with, with links to the settings that define them.
Create and open SHALL create the project and open its page. Until the user types
in System, the field SHALL follow the template: a template the user picks that
names a game system SHALL fill it with that system; otherwise it SHALL hold the
settings' system, or the template's when the settings name none. What the user
typed SHALL never be changed. The preview and the project SHALL use the system
the field shows; with the field emptied they SHALL use the template's system,
else the settings', as the server chooses it.

#### Scenario: Preview follows the category

- **WHEN** the user switches from Adventure to Campaign
- **THEN** the Campaign field hides and the preview shows the campaign
  skeleton and the campaign to-do template

#### Scenario: The system follows the template

- **WHEN** the settings name no system and the user picks «Open world Not the
  End», then «Avventura»
- **THEN** System reads «Not the End», then is empty, and the preview's
  `sistema:` line follows it

#### Scenario: The settings name another system

- **WHEN** the settings' system is «Kulthos» and the user picks «Avventura Not
  the End»
- **THEN** System reads «Not the End», and the project is created with it

#### Scenario: A system the user typed

- **WHEN** the user types «Historia» in System and then picks «Open world Not the
  End»
- **THEN** System still reads «Historia»
