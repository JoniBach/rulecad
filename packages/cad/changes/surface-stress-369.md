---
title: strength checks read the stress at a part's surface
bump: patch
---
### Fixed

- `analysis` read a part's peak stress at its cells' centres, half a cell inside the surface, so in bending it came out
  10 to 30% low and `min_safety` passed parts that beam theory fails: a PLA cantilever 100 × 10 × 4 mm with 10 N at
  its tip, 2.6 times under PLA's strength by beam theory, read 12.7 MPa on 2 mm cells and passed `min_safety` 3. The
  analysis now reads `@rulecad/fea`'s surface stress (`fea.strength` and the report), and that cantilever fails.
- `fea.settled` judged the stiffness alone, so it said settled while the stress was still 15% out. With `min_safety`
  given, the peak stress must now move 5% or less from the cells a quarter bigger too; its text and `values` give
  both changes.
- A joint's printed clips (`joint.moment`), a link's peak stress where it bends (the rows of `link.deflection`) and the motor mount
  (`motor.mount`) read the surface stress too. The motor mount's hand lift of the centre stress, k / (k − 1) for k
  cells across the plate, is gone, as fea's reading does that properly.

Upgrading: reported peak stresses rise, most by 10 to 30% in bending, and more beside a support or load held at a
few points, where the stress concentrates (give it the face it acts on). Some analyses with `min_safety` that passed
now fail, and `fea.settled` can now warn where the stress has not settled. The clips' and the mount's margins move the
same way. No printed size moves: these checks size nothing. The kept results in `.cache/clip`, `.cache/link` and
`.cache/mount` are worked out again.
