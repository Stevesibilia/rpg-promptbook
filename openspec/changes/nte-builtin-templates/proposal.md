# Built-in templates for Not the End

## Why

Challenges are pages since `challenge-pages`, but nobody can use them. The locks
refuse a role that a saved template never had, and no built-in has the role
`challenges`, so there is no template to start from or to copy. The owner runs
Not the End in two shapes, a chain of scenes and an open world of places, and
agreed on 2027-01-01 that both come with Promptbook
(Stevesibilia/rpg-promptbook#82).

## What Changes

- Two new built-in adventure templates for Not the End: «Open world Not the
  End» (places L1, L2, and challenges S1, S2) and «Avventura Not the End»
  (scenes S1, S2, and challenges SF1, SF2). Neither has a clue table.
  «Avventura» and «Campagna» do not change, and «Avventura» stays the default.
- The starting document of a template with challenges holds a first challenge,
  «Prima sfida», with the fields it needs.
- «Make default» works on any built-in. Today the choice is saved and then
  ignored.
- In the New project dialog the System field follows the chosen template until
  the user types in it. This is the one visible change outside the templates.
- After «→ Sfide:» the editor completes the challenges by id and title. Where a
  template has challenges, «→ Sheet» reads «→ Reference» and «Sheet reference»
  reads «Reference».
- `list_templates` lists the new built-ins and gives each template's system.
- A template without an overview no longer prints the heading «A colpo
  d'occhio» over its clock.

The PDF of «L'Ancora di Sabaoth» keeps its bytes. There is no new screen.

## Not in this change

Each is its own later change:

- `challenge-fields-editor`: editing challenge fields in the template editor, and
  rewriting renamed challenge fields on a version update.
- `move-project-template`: moving a project to another template.
- `side-boxes-any-section`: side boxes beside the prose of any section.

## Impact

- `promptbook-format`: `src/template/`, `src/index.ts`.
- `promptbook-layout`: `src/input.ts`.
- `promptbook-project`: `src/skeleton.ts`.
- `promptbook-server`: `src/templates.ts`, `src/mcp/templates.ts`.
- `promptbook-desktop`: `src/main/templates.ts`.
- `promptbook-web`: `src/templates/list.ts`, `src/projects/`, `src/editor/`.
- Specs: `adventure-format`, `document-templates`, `projects`,
  `projects-screen`, `connector`, `editor`, `pdf`.
- No database migration and no change to the API's requests.
