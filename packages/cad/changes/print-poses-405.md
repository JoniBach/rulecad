---
title: a worm's mesh takes the flanks its object draws, and cad check says which flank drives
bump: minor
---
### Added

- A mesh's `"worm"` takes `"flanks"` (`"printed"` or `"standard"`) and `"overhang"` beside `"diameter"` and `"hand"`:
  the thread as the worm's object gives it to `v.gears.worm`. `@rulecad/gears` now draws a worm to print standing,
  the flank of its thread that faces down laid back to 45°, and `cad check` says which flank then drives and its
  contact ratio (`worm.flanks`, a note; a warning under 1.2). A worm drawn with `flanks: 'standard'` or its own
  `overhang` needs the same in its mesh, or the check speaks of the default thread.

For someone upgrading: `cad check` on an assembly with a worm gains the `worm.flanks` line. Nothing is said in an
assembly of the pose a motor's mount prints in (`mount.printable` in `@rulecad/motors`): that is about the solid
`v.motors.mount` cuts, and the part's own shape is what the print checks read. No printed size moves through `cad`
itself; the worm, helical gear and motor mount shapes move with `@rulecad/gears` and `@rulecad/motors`.

The worked examples' shoulder (EXAMPLES.md, chapter 11) has stouter posts: each is 2 mm longer outward than it's wide
(`post_back` in `joint-housing`), over the foot it stands on, 1 g more. With the mount's cone open through its 5 mm
plate, the round posts left `cad check home/shoulder` reading the motor on its housing 1.9 times inside the fit, under
the 2 it asks; it reads 2.7 now. If you built that housing from the chapter, take its new listing with the new mount.
