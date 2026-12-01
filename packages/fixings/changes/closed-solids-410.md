---
title: snap pins and their sockets are closed solids
bump: patch
---
### Fixed

- `snapPin` was a union of four overlapping cylinders and cones cut by its split, and `snapSocket` a block cut by its
  hole; JSCAD's booleans left seams in both, so Manifold refused them as "Not manifold" and slicers had to repair
  them. The pin's foot, shaft and barb are now one outline turned about its axis (a square back, `back: 90`, is a flat
  step out to the lip, where it was a cone 0.01 mm high), and the seams the split and the hole leave are joined
  (`@rulecad/shapes`' `seal`), whichever `ops` cuts them. The countersinks drawn through `@rulecad/shapes` are closed
  as well.

For someone upgrading: the meshes change (cached builds and dimension diffs move); no printed size moves.
