---
title: cad applies --set to assemblies, reads the project's printer for minutes, and keeps text as typed
bump: patch
---
### Fixed

- `cad check` (and `preview`, `export`, `show`, `link`) on an assembly ignored `--set` without a word, even for names
  that do not exist, so a size tried in an assembly seemed to pass when the check had used the old one. `--set
  <item>.<variable>=<value>` now builds that object item at the value, held to the variable's tweak range as an
  object's `--set` is, and the title says what was set. A name that is not an object item of the assembly, or not one
  of that object's variables, is refused by name (`--set a.nonsense=1: item a (tray) has no variable "nonsense"`).
  `cad list`, `wires`, `beams` and `animate` take `--set` the same way, and an assembly's link says what was set, as an
  object's does (its downloads are named with it). `cad kit`, `plates`, `order`, `frame`, `machine`, `plot` and
  `measured` build the assembly as its file says: they now refuse `--set` by name instead of passing it over.
- `cad list` (and the kit's README, the plates' and the motors' grams and minutes) estimated print time from the X1C's
  flow whatever printer the project names. It now reads the `print_flow` of the printer the project names
  (`project.json`'s `printer`, else `cad.config.json`'s), as `cad check` does. The total says whose flow it used,
  and says so when it assumed one (12 mm³/s, for a printer whose rule set gives none) or assumed the material's
  density (PLA's 1.25 g/cm³). `--json` adds `totals.printer`, `totals.flow` and, where assumed, `flowAssumed` and
  `totals.density`.
- `cad set` turned a text variable's value into a number when it looked like one: a keycap legend `007` was saved as
  `7`, and `1e3` was read as 1000. A text, anchor, layout or problem variable now keeps the text as typed; a choice
  keeps the option named (text for a choice of strings, a number for a choice of numbers). `cad add item --object …
  --set` reads the object's variables the same way.

For someone upgrading: print-time minutes change for projects on a printer other than the X1C (and the kit's README
with them); `--set` on an assembly now changes what is built, or is refused. No printed size moves.
