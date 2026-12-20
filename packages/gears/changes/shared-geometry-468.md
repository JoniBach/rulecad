---
title: A tooth's stress takes its point in a polygon and its distances from @rulecad/fea/geom
bump: patch
---

### Changed

- `toothStress` fills its cells with the kit's shared even-odd test and measures to the rim's cut edges with the
  shared point-to-segment distance, where it had copies of its own. The same answers as before.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.
