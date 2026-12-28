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
  fails. The beam's stiffness is worked out with that printer's line width.
- A printer's rule set that cannot be read, or one with a rule that does not work out for a printed beam, stops the check
  and says why, as the screw checks do.

Upgrading: if a fit newly fails, the finding names the printer and the figure it read. Draw the hole to the size it gives,
measure the figure (`cad measured printer.hole_comp=<mm>`), or name the printer you print on. A project that names no
printer, or the X1C, and has not changed its figures gets the verdicts it had.

### Fixed

- A bearing's seat whose printer gives no number for `hole_comp`, `press` or `slip` is a warning that names the rule. It
  stopped `cad check`.

### Printed sizes that moved

- None. Brackets, gussets and the kit's other printed frame fittings are still drawn for the X1C's figures.
