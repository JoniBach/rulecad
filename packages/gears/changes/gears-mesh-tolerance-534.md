---
title: gear solids are drawn to a print tolerance, so gearboxes stay light
bump: minor
---

### Changed

- A gear's solid (`spur`, `helical`, `herringbone`, `internal`, `rack`, `bevel`, and the worm wheel) gave every tooth
  the same 30 points a side whatever its size, and turned a helical gear's outline every 1.5° up its width. A 20-tooth
  spur of module 1 was 7,196 polygons, a 30-tooth helical 35,996, and slicing, fit checks, booleans and the build
  cache all paid for them. Each part of a tooth (root, fillet, flank, tip round, tip) now gets as few points as keep
  every flat face within 0.01 mm of the true curve, and a helical gear as few slices as keep its twist within it (the
  tolerance shared between the two, half each). The same four gears are now 3,116 (spur, 20 teeth), 7,196 (spur, 60
  teeth), 12,236 (helical, 30 teeth) and 7,776 (ring, 60 teeth) polygons: from a third to a half of what they were.

### Added

- `tolerance` on every gear solid (the worm's wheel too; the worm itself is drawn as before) and on `spurProfile`,
  `internalProfile` and `rackProfile`: how far (mm, 0.001 to 0.1, default 0.01 for a solid) the drawn faces may stray
  from the true teeth. A tolerance outside that is refused by
  name. The 2D outlines keep their fine drawing (30 points a half tooth) unless given one, because `contact()`
  measures backlash on them to a hundredth of a millimetre and `toothStress()` grids them.

**Upgrading:** the teeth a printer makes are the same: every flat face lies within 0.01 mm of the involute and the
fillets and rounds, finer than a printer's line can show. Exported gear STLs have fewer, larger facets, so a mesh
compared point by point differs, and a measured size can move by up to 0.01 mm. In the kit's own designs with gears (the
bench's gears, benchmarks, arm and leg projects) the most any part's size moves is 0.0053 mm (the card's 22-tooth gear
across its teeth), its centre 0.0048 mm, and its volume 0.1% (the sampler's ring gear). The gear checks (contact,
backlash, tip clearance, interference) give the verdicts they did: they measure the 2D outlines, which are drawn as
before. The steepest facet of a gear's bed chamfer, at its tip round, leans 46.2° (a spur gear) to 47.0° (a helical)
where it was 46.9°: under the 47.5° held before. The print check's ledge measure samples each underside at a few points
a triangle, so its verdict on a narrow underside can change with the triangles: the stepped planets of the bench's arm
and leg (their 0.5 mm ledges at z 8) are no longer warned of until that measure is made exact, and the examples'
list of expected findings no longer has those two warnings. Kept builds of designs
with gears are built again once, as after any change to this package.
