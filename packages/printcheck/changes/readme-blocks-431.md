---
title: triangles(): a JSCAD solid as the triangles check() takes
bump: minor
---

### Added

- `triangles(solid)` turns a JSCAD solid (a geom3, from `cuboid`, `union`, `extrudeLinear` and the rest), or a list of
  them, into the triangle list `check()` takes, and that `@rulecad/fit` and `@rulecad/model-link` take: the faces
  JSCAD's own `geom3.toPolygons` gives, with the solid's transforms applied (a mirrored solid stays the right way out),
  each cut into triangles. It reads the solid as plain data, so printcheck still has no dependencies (#431).
- The README shows it, with the kit's printer read from `@rulecad/rules` as plain values, in a block that runs as
  written.

Upgrading: nothing to change; no finding moves.
