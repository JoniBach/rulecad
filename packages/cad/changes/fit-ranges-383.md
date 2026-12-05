---
title: A fit is held to its range by depth, and fails outside it
bump: minor
---

### Fixed

- A fit with a negative `min` let two parts overlap by any amount: a 10 mm cube pressed 8 mm into a block passed a
  fit of `min: -0.05`, and the overlap check let it through as well. An overlap is now measured as a depth in mm (the
  volume the two share over the area where they meet) and held to `min`: a press fit may go no deeper than `-min`,
  and the overlap check fails the pair beyond that depth. A negative `max` holds it to at least that depth. A fit's message says "press fit, 0.04 mm deep" only within
  that depth, and "overlap 1 mm deep" beyond it; the finding's `values` keep `overlap` (mm³) with `depth` (mm) beside
  it.
- A fit whose gap is outside its range now fails (`cad check` exits 1); it was only a warning.
  One put out of range only by an overlap under 0.5 mm³ that JSCAD measured (where Manifold is not installed) stays a
  warning, "may overlap", as the overlap check has it: JSCAD can read the seams its unions and cuts leave as that much.
- A fit with no `min` lets its two parts touch but not overlap, in the fit's own finding as in the overlap check.
- A fit whose `min` is above its `max` is refused by name (`fit.range`), and a gap within 1 µm of a bound passes, so a
  gap a design sets exactly is not lost to rounding.

### Added

- `"overlap": "allowed"` on a fit: the two parts may overlap by any amount (a rod through a part, an end cap's pegs in
  a beam, a reference part drawn into another). The kit's own generators (guides, motor shafts, seats) use it.
  `cad add fasten --from-fits` keeps it on the fit that fastens, as it keeps a range.

### Changed

- A fit's `min` below -1 mm is refused (`fit.range`), saying to write `"overlap": "allowed"` in its place: a large
  negative `min` was the old way to let two parts overlap. This holds on a fit of any kind (one that measures a gap,
  an `engage`, a `seat` or a `shaft`), since on each a `min` says how deep the two may overlap.

For someone upgrading: a fit that only warned now fails `cad check`; replace a `min` below -1 (-2, -30, -100, -1000)
with `"overlap": "allowed"`; a press fit deeper than its `min` now fails. Fit messages change wording. No printed size
moves. Round a pin pressed into its hole, the depth reads a little more than the interference (0.33 mm for 0.3 mm round
a 3 mm pin): a fit drawn exactly at its bound there may need its `min` a little lower. The kit's examples moved with it:
the arm's servo fits allow its overlap (its model runs about 1.5 mm into the gripper's palm, to be checked), the
gripper check's horn tips allow theirs and are held to touch, and the launcher's barrel pins are held to their lip.
