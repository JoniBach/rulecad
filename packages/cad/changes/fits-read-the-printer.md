---
title: the checks of a shaft, a bearing's seat and a joint's running gap read the printer the project names
bump: minor
---

### Changed

- **A fit can newly fail or be warned.** Three checks hold a drawn gap against what the printer does to a hole: a motor's
  shaft in a hub (`shaft.hoop`, `shaft.slide`), a bearing in its seat (`fit.seat`) and a joint that turns on a pin
  (`joint.running`). They read the kit's X1C whatever printer the project named, and your own `rules/x1c.json` only where
  the assembly listed `x1c` in its `uses`. They now read the printer in `project.json`, else the one in
  `cad.config.json`, as the screw checks do, and your own `rules/<printer>.json` before the kit's set (#1095).
- Each names the figure it read (`mk4.hole_comp 0.1 mm`) and carries the printer and the rules in `refs.printer` and
  `refs.rules`. A figure your printer's set leaves out is the X1C's, and named as that. Where there is no rule set of the
  name the project gives, the finding says so and that the X1C's figures stand in.
- **A printed beam is held to the project's printer too.** `beam.printable` and the frame's `printed` option read the
  X1C's bed (256 mm) for every project. A 230 mm beam in a project that prints on the `mk4` (210 mm) passed, and now
  fails. The beam's stiffness, and that of a join that holds it, are worked out with that printer's line width, and a
  standing beam with a captive nut in its end is drawn for it (below).
- A printer's rule set that cannot be read, or one with a rule that does not work out for a printed beam, stops the check
  and says why, as the screw checks do.

Upgrading: if a fit newly fails, the finding names the printer and the figure it read. Draw the hole to the size it gives,
measure the figure (`cad measured printer.hole_comp=<mm>`), or name the printer you print on. A project that names no
printer, or the X1C, and has not changed its figures gets the verdicts it had.

### Fixed

- A printer's set whose `name` is not its file's (`rules/mine.json` copied from the X1C's and still named `x1c` inside) is
  cited by its file, `mine.hole_comp`, and a figure in it written as a sum (`line / 2`) is worked out. The screw and pin
  checks said `x1c`, and refused the sum.
- `cad plates` packs a plate again when a new line width changes a printed beam on it.
- A bearing's seat whose printer gives no number for `hole_comp`, `press` or `slip` is a warning that names the rule. It
  stopped `cad check`.

### Printed sizes that moved

- A beam printed standing up with a captive nut in its bore's place (`"end": "nut"`) takes the largest nut that leaves a
  line of plastic round its corners, and that line is now your printer's. On a printer whose `line` is 0.46 mm or wider
  (a 0.6 mm nozzle's 0.62 mm, say), a `2020-generic` beam that was drawn for an M4 nut is drawn for an M3 one. 13 of the
  kit's 75 profiles take another nut at some width from 0.42 to 1.2 mm. The `beam.end` finding names the nut: check it
  before you print, and buy the screw it names. At the widths of the kit's printers (0.42 and 0.45 mm) no beam changes.
- Nothing else. Brackets, gussets and the kit's other printed frame fittings are still drawn for the X1C's figures.
