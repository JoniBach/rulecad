---
title: smooth takes its geometry from @rulecad/fea/geom
bump: patch
---

### Changed

- Whether a point is inside the board's outline, the distance from a point to a segment and between two segments are
  the kit's shared ones (`@rulecad/fea/geom`), where smooth had copies of its own. The same tracks as before; a point
  exactly on a slanted edge of the board's outline may read the other way, a rounding apart.

Upgrading: smooth now depends on @rulecad/fea (no dependencies of its own), for its geometry. No printed size moves.
