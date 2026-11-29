---
title: a flat part's analysis reads box, polygon and part supports and loads as cad optimise does
bump: patch
---

### Fixed

- `cad check`'s analysis of a flat part (an `analysis` entry on a 2D problem) now holds and pushes the part over the
  whole of each support and load region, as `cad optimise` does: a box (`size`), a polygon (`points`) or another
  design's part, each found the same way the optimiser finds it. It used to read every region as a single point and a
  radius, so a box clamping a plate along an edge held it at one point, and the plate came out about nine times too
  soft, with its stress and safety factor wrong too; a polygon or part stopped the check with "Cannot read properties
  of undefined". A support or load given as a point and a radius is read as before.
- If you upgrade: deflection, stiffness, peak stress and safety factors reported for flat parts held by a box, polygon
  or part region change, by up to ten times, and a part that failed its `max_deflection` or `min_safety` may now pass.
  Point-and-radius supports and loads give the same numbers as before. No printed size moves.
