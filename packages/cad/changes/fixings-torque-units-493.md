---
title: cad keeps torque in N m where @rulecad/fixings now works in N·mm
bump: patch
---

### Changed

- `@rulecad/fixings` now takes and gives every torque in N·mm (issue #493). cad converts at each call, so a design's
  `"torque"` stays in N m, as do cad's own findings, and every torque and margin cad works out is as before. The one
  change shows in `fasten.load`: its text carries the screw's sentence from fixings, which now gives the torque in
  N·mm with N m beside it ("clamped with 133.3 N (80 N·mm, 0.08 N·m, …").
- A fasten's `"torque"` under a hundredth of what tightens its screw fully (0.013 N m on an M3 of class 8.8), or under
  0.0005 N m on a printed bolt or a screw for plastic, is refused, saying the unit: `@rulecad/fixings` now refuses such a
  tightening, and without this the seat check of the design was left out without a word.
- Upgrading: nothing to change in a design that gives a real tightening torque in N m. No printed size moves.
