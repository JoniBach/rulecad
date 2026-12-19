---
title: "printer" names the project's printer, so one design reads printer.line on any printer
bump: minor
---
### Added

- `resolve(design, { printer: '<set>' })`: where `uses` names `printer`, its rules are read from the rule set the
  `printer` option names, as `printer.<rule>` (`printer.line`), and a design reads them as `values.printer`. A design
  written this way prints on whichever printer its project names, rather than naming one printer's set in every
  expression. A set handed in as `sets.printer` is still read as it is, and `printer` in `uses` with no printer named
  is refused (`rules.missing`) saying what to give.
- `PRINTER`, the name (`'printer'`).

Upgrading: nothing changes for a design that names a printer's set (`x1c.line`): it resolves as before. No printed
size moves.
