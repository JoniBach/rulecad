---
title: topopt takes its point in a polygon, its loop area and its small solve from @rulecad/fea/geom
bump: patch
---

### Changed

- A region drawn as a polygon (`points`) tests a point inside it with the kit's shared even-odd test, `area()` is
  `@rulecad/fea/geom`'s `signedArea`, and the method of moving asymptotes solves its small Newton step with the
  shared Gaussian elimination. The same answers as before (the repository's kept optimisation histories are the same
  to the last digit); a point exactly on a slanted edge of a polygon region may now read the other way, a rounding
  apart. Where the step's curvature has no solution the slope is taken, as before.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.
