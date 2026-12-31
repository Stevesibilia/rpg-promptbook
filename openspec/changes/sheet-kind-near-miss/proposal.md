# Warn on a sheet type that almost names a kind

## Why

A sheet gets its threat box only when its `Tipo` is exactly the name of a
sheet kind of the document's game system. The owner's Kulthos adventures
write `Tipo: Minaccia Leggendaria`, and his Not the End ones `Tipo: sfida
avanzata`: the kind is there, with more words after it. Such a sheet is read
as plain text and no check says so, which the spec asks for today. The owner
finds out only when the PDF has no box (Stevesibilia/rpg-promptbook#82; he
agreed to a warning with a quick fix on 2026-12-31).

## What Changes

- A new warning, `sheet.kind.near`, on the sheet's type field: the value does
  not name a kind of the system, but its first words do.
- The warning carries a quick fix when nothing would be lost: the type
  becomes the kind's name, and the words that name a value of the kind's
  required choice (Kulthos's «Leggendaria») go to that field.
- A type that shares no first word with a kind (`PNG alleato`) stays silent,
  as today.

Nothing changes in how a sheet is read: a near miss is still plain text until
the owner changes it. The warning will show on existing adventures.

## Impact

- `promptbook-format`: `src/checks/sheets.ts`.
- Spec: `adventure-format`.
