---
title: printer.<rule> is shown with the printer's name
bump: patch
---

### Changed

- `cad why`, `cad rules` and the model page's rules sheet show which printer a design's `printer.<rule>` stands for,
  `printer.line (x1c)`, and with `--json` each such rule says `printer: "x1c"` beside its name, which stays as the
  design writes it (issue #869). Before, they said only `printer`, so nothing told a maker which printer's figure was
  used. `cad measured --table` already lists such a rule by the printer's own set (`x1c.line`), and a test now holds it.
- The rules sheet of an assembly whose designs were made for different printers (one of them an earlier release) lists
  the rule once for each printer, where before it showed the first one's figure alone.

Upgrading: a script that reads the printed words of `cad why` or `cad rules` meets the printer's name in brackets after
`printer.<rule>`; the `--json` names are unchanged. No printed size moves.
