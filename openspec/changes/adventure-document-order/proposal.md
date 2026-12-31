# The adventure's PDF follows the document's order

## Why

The PDF of an adventure prints its parts in one fixed order: opening, the
night, the start, the rules, the scenes, the references. That is the order
of the classic template. A template with another order is printed as if it
were classic: in the owner's open-world adventures the NPC table, written
before the places so that the narrator reads it first, prints after them
with the sheets, and «Rivelazioni», written before the places, prints after
the challenges (Stevesibilia/rpg-promptbook#82). A campaign's PDF already
follows the document. The owner agreed on 2026-12-31 that an adventure does
the same.

## What Changes

- The parts of an adventure's PDF print in the order their sections stand in
  the document. The cover stays first and the appendix never prints.
- The clues, the NPCs, the sheets and «Prima della sessione» are placed each
  on their own. When they stand one after the other, as in the classic
  template, they print together as today.
- A section without a role prints right after the section before it, as
  today; with the parts in document order, that is where it stands.
- The edge tabs follow the printed order.

A document in the classic order prints the same PDF, byte for byte. A
document in another order changes: that is the purpose.

## Impact

- `promptbook-layout`: `src/input.ts`, `typst/avventura.typ`, `src/checks.ts`
  if a layout check assumes the fixed order.
- Spec: `pdf`.
