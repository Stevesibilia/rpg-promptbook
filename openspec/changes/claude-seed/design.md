# Design: claude-seed

**D1. The user's words.** Both descriptions ask for the user's idea as they
wrote it, not improved or summed up. The seed's versions have no author, so
nothing marks one as written through Claude.

**D2. Only an empty seed.** `update_project` reads the current seed. When it
has text, the call is refused with `seed_exists` and nothing changes, the
other fields included. The same text sent again is accepted and adds no
version, so that a repeated call succeeds. A seed the user cleared counts as
empty.

**D3. Filled meanwhile.** The seed is checked in the transaction that writes
it. When the text changes too, a seed written while the snapshot is stored
makes the write start over, and it is then refused.

**D4. No snapshot.** Snapshots hold the document's text, which a seed does not
change.

**D5. Limit.** 10,000 characters, as in the app's New project dialog.
