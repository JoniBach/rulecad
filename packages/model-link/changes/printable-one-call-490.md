---
title: mesh is mendMesh and frame is frameMatrix
bump: minor
---

### Changed

- `mesh(triangles, work)` is now `mendMesh`: @rulecad/gears' `mesh` sets two gears in mesh (#490).
- `frame(at, axis, ref)` is now `frameMatrix`: @rulecad/fea/frame's `frame` analyses a frame of beams.

Upgrading: `mesh` and `frame` still work for one more release and are the same functions; move to the new names. No
file written changes.
