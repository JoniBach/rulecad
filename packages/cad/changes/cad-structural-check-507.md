---
title: The frame's structural check runs in @rulecad/frames
bump: patch
---

### Changed

- `cad check`'s frame findings (`frame.solve`, `frame.deflection`, `frame.stress`, `frame.buckling`, `frame.tip`,
  `frame.rack`, `frame.frequency`) are now worked out by `@rulecad/frames/check`: cad reads the assembly into that
  package's plain input (placing every item in each pose, and working out what joints and motors push with) and says
  what it finds. The printed beams' coupons and printability, the frame's heat, its sizing and its order of building
  stay in cad.

Upgrading: nothing to do. `cad check` gives the same findings, words and figures as before, and the frame's mode
and shape pictures are drawn the same. No printed size moves.
