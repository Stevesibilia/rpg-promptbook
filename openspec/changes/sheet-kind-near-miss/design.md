# Design: sheet-kind-near-miss

## Decisions

1. **Warn, do not guess.** The sheet stays plain text. Rejected: reading the
   kind from the first words. It would change the PDF of existing adventures
   without the owner asking, and the reference PDF must keep its bytes.
2. **What a near miss is.** The document names a known game system, the
   template has a type key, the sheet writes it, the value names no kind, and
   the value begins with a kind's name followed by a character that is neither
   a letter nor a digit (a space, a comma, a bracket). Case is ignored, as for
   an exact name. When two kinds match, the longest name wins.
3. **The message** names the value written, the kind found and the system,
   and says that the sheet prints as text with no threat box. It sits on the
   type field.
4. **The quick fix** is offered only when it loses no text. The rest of the
   value, after the kind's name, must be exactly one value of the table of a
   required choice field of that kind, and the sheet must not already write
   that field. The fix replaces the type's value with the kind's name as the
   system writes it and adds the choice field as the next item
   (`- **Grado:** Leggendaria`), with the value as the table writes it. When
   more text follows (a bracket, a note), there is no fix: the message says
   what to write. A kind's name alone is not a near miss: it reads as the
   kind.
5. **One `sheet.kind.near` per sheet.** The checks that need a kind do not run
   on a near miss, since the sheet has none. `sheet.nested-threat` still runs,
   and treats the keys of the nearly named kind as the sheet's own, so a
   written `Grado` gives no second warning.
6. **No change to the editor.** Problems already show their fixes.

## Risks

- A free type that happens to start with a kind's name («Minaccia sventata»
  as a note). It is a warning, and it can be hidden like any other.
