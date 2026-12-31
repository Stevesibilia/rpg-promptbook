# Tasks: sheet-kind-near-miss

- [x] 1.1 Check `sheet.kind.near` in `checks/sheets.ts`, with its fix.
- [x] 1.2 Tests: both scenarios of the delta; a type with a bracket after the
      grade (no fix); `Grado` already written (no fix); a kind's name alone in
      another case (no warning, the kind reads); `PNG alleato` (no warning); no
      system, an unknown system and a template without a type key (no
      warning); the fix applied gives a sheet with its kind and no warning.
- [x] 1.3 «L'Ancora di Sabaoth» and the other fixtures: say in the hand-back
      which get the new warning, and change no fixture's text to silence it.
- [x] 1.4 Typecheck, format, project, web and server tests; e2e.
- [x] 1.5 Prettier on the Markdown touched;
      `openspec validate sheet-kind-near-miss --strict`.
