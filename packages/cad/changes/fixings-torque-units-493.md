---
title: cad keeps torque in N m where @rulecad/fixings now works in N·mm
bump: patch
---

### Changed

- `@rulecad/fixings` now takes and gives every torque in N·mm (issue #493). cad converts at each call, so a design's
  `"torque"` stays in N m, as do cad's own findings, and every torque and margin cad works out is as before. The one
  change shows in `fasten.load`: its text carries the screw's sentence from fixings, which now gives the torque in
  N·mm with N m beside it ("clamped with 133.3 N (80 N·mm, 0.08 N·m, …").
- Upgrading: nothing to change in a design. No printed size moves.
