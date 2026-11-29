---
title: gear meshes in an assembly are judged where their axes are, with the room under their tips
bump: patch
---

### Changed

- `cad check` gives each gear mesh's contact ratio at the axes' real distance, a `mesh.tipClearance` line (the room
  under the tips, which shifted pairs lose), and fails a pair set so far apart that the teeth never touch, or a pinion
  that fouls its ring away from the pitch point (from `@rulecad/gears`). A ring 8 or 9 teeth bigger than its pinion
  that clears is no longer failed by a count of teeth.

Upgrading: an assembly whose gear axes are off their nominal distance, or whose shifted gears or close rings were
passing, may now warn or fail. No printed size moves.
