---
title: A rods layout's screw carries its pitch diameter and flank angle
bump: patch
---

### Fixed

- `rodsLayout`'s `screw` now carries the screw's `pitch_diameter` (from its set) and `flank`, half its thread's angle in
  degrees (the set's `flank_angle`, else 15 for a trapezoidal thread named Tr..., else null), beside its outside
  diameter, lead and friction. `@rulecad/cad` works a lead screw's efficiency from them as the t8-screw set does,
  tan(a) / tan(a + atan(f / cos 15°)) at the pitch diameter: 66.1% for the T8 with an 8 mm lead at its friction of
  0.15, where it was given only the outside diameter and worked out 64.7%. Upgrading: nothing to do; the two new fields
  are added to what `rodsLayout` returns. No printed size moves.
