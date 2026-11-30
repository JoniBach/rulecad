---
title: a fitting's stress is read at its surface
bump: patch
---
### Fixed

- `fittingFE`, which sizes the printed brackets and plates, read the stress at its cubes' centres and lifted it by
  across / (across − 1). In bending that still read 8 to 10% low (a plain cantilever three cubes thick), while where
  the stress runs through the part's whole thickness, as in a plate pulled in its own plane, the lift read it up to
  50% high. It now reads `@rulecad/fea`'s surface stress at the cubes' corners, on the part's faces and outside
  edges: within 5% of beam theory on the cantilever (`test/fitting-fe-cantilever.test.mjs`), and the lift is gone.
  Its cubes are laid so a face drawn at 0 lies between them (laid from a tongue's depth, a leg's cubes straddled its
  faces and it bent as a thicker leg), and a corner where the cubes step inward, over a round or at a tongue's root,
  is left out of the peak: its reading grows as the cubes shrink, and it moved a bracket's size by whole millimetres
  from one thickness to the next. A fitting's finding says what its stress reading rests on.
- A fitting thickened so a sold screw's length fits was not checked again at its new thickness, where its cubes, and
  so its reading, change. It is now solved there, and thickened on to the next length that fits while it falls short
  of its margin.

Upgrading: margins move both ways, most of them up (new over old from 0.77 to 2.12, 1.35 at the median, over every
kit profile's bracket, L and T gusset and splice in PLA and PETG). Every fitting still keeps its 2× margin. Printed
sizes that move, at the default load and thread:

- the corner bracket for `profile-2020-bosch`, `profile-2020-motedis-b6` and `profile-2040-bosch`: in PLA from 5 to
  5.4 mm thick (4.53 to 5.12 g); in PETG from 5.2 to 6.8 mm (4.86 to 7.17 g: sized 5.6 mm from its load, then
  thickened so an M5x12 fits its slot nut);
- the corner bracket for `profile-1515-openbeam`: in PLA from 5.8 to 5.2 mm (3.72 to 3.08 g); in PETG from 6 to
  5.6 mm (3.86 to 3.53 g);
- the L gusset for `profile-1515-openbeam`: in PLA from 5.2 to 3.4 mm (4.85 to 3.21 g); in PETG from 5.2 to 3.8 mm
  (4.89 to 3.6 g).

Other loads, threads, nuts and pairs of profiles move too: a bracket of `2020-misumi-hfs5` on M4 drop-in nuts in PETG
goes from 5.2 to 5 mm. The finite elements kept in a cache are worked out again (their keys changed).
