---
title: The kit's shared geometry and small solves, as @rulecad/fea/geom
bump: minor
---

### Added

- A new path of the package, `@rulecad/fea/geom` (`geom.mjs`): the geometry and small solves the kit's libraries had
  each written for themselves, written once and tested on their own. Vectors in the plane and in space (`add2`,
  `sub2`, `scale2`, `dot2`, `cross2`, `norm2`, `unit2` and the same ending in 3), `bounds`, a loop's `signedArea`,
  `anticlockwise`, `pointInPolygon` (even-odd, so a loop inside another is a hole), `pointWhere` (inside, on an edge or
  outside), `rowCrossings` (where a row crosses a polygon, as a raster is filled), `pointSegmentDistance`,
  `segmentDistance`, and the small dense solves: `solve` (Gaussian elimination with partial pivoting, several
  right-hand sides, a band), `invert` (Gauss-Jordan), and `cholesky`, `choleskySolve` and `choleskyInverse`. Plain
  JavaScript with no dependencies, for browsers and Node alike.

### Changed

- fea.mjs, frame.mjs and layout.mjs take their small solves from it: the code is the code they had, moved, so every
  answer is the same to the last digit.

Upgrading: nothing to do. gears, frames, flexures, topopt and smooth now import `@rulecad/fea/geom`, so they need this
release of fea or a later one. No printed size moves.
