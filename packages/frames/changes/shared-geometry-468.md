---
title: frames takes its polygon geometry from @rulecad/fea/geom
bump: patch
---

### Changed

- Four copies of the even-odd point in a polygon test (a section's raster and its outlines' gap, a fitting's finite
  elements, the holes and pockets on a face, a printed section), the area of a loop, the distance between segments
  and the distance from a point to a segment are now the kit's shared ones (`@rulecad/fea/geom`), as is the turn
  anticlockwise of the free space cut for a V track along a beam and of a slot nut carrier's section. `signedArea` is
  still exported, as before. The answers are the same: a section's area, second moments and torsion constant, and a
  printed section's figures, are the same to the last digit on the kit's own profiles. A point exactly on a slanted
  edge may read the other way, a rounding apart.
- `fittingCode`, the code a fitting's kept results are keyed by, now holds the shared point in a polygon test in place
  of frames' own, so a fitting's results kept by an earlier release are worked out again once.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.
