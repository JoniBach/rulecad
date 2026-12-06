---
title: cad optimise reports how grey every result is, and a stress-limited result's peak as drawn
bump: patch
---

### Fixed

- `cad optimise` reported how grey a result is (the share of the design neither empty nor solid) only for a milled,
  cast, mirrored or extruded part. Every result now has `grey`, and the warning past a tenth is given for any result.
  A stress-limited result whose peak stress was a blurred part's can no longer pass unnoticed.
- A stress-limited result also prints its peak stress as drawn (each cell solid or empty), at the cells' centres and at
  its surface, the reading `min_safety` uses, and has them in `--json` as `stress.drawn`.
- The README said a printable solid's faces past the overhang limit are tipped back; that is only with
  `"outline": { "tip": true }`.

For someone upgrading: stress-limited problems and 3D problems with a build direction optimise again (topopt
sharpens stress-limited layouts and holds `printable` to 45°), so their layouts can change a little. No other printed
size moves.
