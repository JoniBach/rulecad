---
title: The islands finding says how many layers were cut and how many measured
bump: minor
---

### Added

- The `print.islands` finding's values now carry `layers` (how many layers the part was cut into) and `measured` (how
  many of them were measured: a layer drawn the same as the one below is not), the two numbers `islands()` already
  gave. They say how much work the slicing did, so a test can hold the check to its work rather than to a time, which
  a busy machine stretches. Nothing else in the finding moves, and no printed size changes.
- `seams(triangles, eps, work)` takes a third, optional argument: an object whose `looked` it raises by each edge and
  face an open edge was measured against. Left out, `seams()` is as before.
