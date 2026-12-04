---
title: worms and helical gears print without supports, and printable() says how a worm prints
bump: minor
---
### Fixed

- A helical or herringbone gear's bed chamfer turned with the helix, so one flank of it leaned atan(1 + tan β) from
  upright (58° at a 30° helix, 63° at 45°) and sagged, while `gear.helix` said the gear printed with no supports. The
  teeth now hold still through the bed chamfer (`chamfer`), which leans 45° on every flank as a spur gear's does;
  above it the teeth are where they were, so the mesh does not change. A helical rack's chamfer is held the same way.
- `gear.helix` judges the chamfer as well as the teeth's lean: its pass ("prints with no supports") is given only when
  both are within the printer's `overhang` (45° unless the printer says otherwise), and it warns when they are not.
- A worm standing on its end, as `worm()` draws it, had the rack's own flank facing down, 70° from upright: about
  410 mm² of a 20 mm worm of module 1 needed supports, and nothing said so.

### Added

- `worm` and `wormModel` take `flanks`: `'printed'` (the default) lays the flank facing down back about its root to
  `overhang` degrees (45 by default), so the worm prints standing with no supports; `'standard'` keeps the rack's
  flank. Laid back, the thread only loses material (its crest comes down from a module to 0.59 of one over the pitch
  line), and the flank facing up, the one that drives, keeps its pressure angle. The model has `flanks`, `overhang`
  and `print` (`crest`, `lean`, `sag`, the area of flank past the worm's own overhang for each mm of length, and
  `flank`, the whole flank facing down by how far it leans, from which a printer with another limit is judged).
- `printable()` takes a worm's model (its width is the worm's length) and says the pose it prints in, `gear.pose`:
  standing on its end, which way to turn it to drive on the full flank, or a warn with the angle and the area that
  needs supports on that printer (a worm laid back to 45° on a printer that lays 40° is counted too). The printer may
  give `overhang`.
- `wormMesh` says the contact ratio on the flank that drives, `worm.flanks` (about 1.4 for a single start of module
  1 on 30 teeth; a warn under 1.2).

For someone upgrading: printed shapes move. Every helical, herringbone and helical rack gear with a bed chamfer is a
little different in its first 0.3 mm (its teeth there no longer turn), so its model, weight and release snapshot
change; nothing above the chamfer moves. A worm's thread is lower on one flank and its crest about 0.4 of a module lower:
it drives on the flank that faced up as printed (a right-hand worm turned clockwise, seen from its top end), so fit
it with its bed end toward its thrust bearing. Give `flanks: 'standard'` for the old thread.
