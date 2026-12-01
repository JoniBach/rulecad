---
title: PLA's analysis and fastenings use its strength across its layers
bump: patch
---
### Changed

- With the kit's `pla` set now giving its strength across the layers (35 MPa, @rulecad/rules), `cad analyse` and a
  design's analysis read a PLA part against it, the weaker of its two strengths: a safety factor that read 2.6 now reads
  2.33. `fasten` checks and `cad order` torques for screws in PLA fall by about 10% (an M3 cap on a PLA seat: 0.11 N m,
  was 0.12), and a printed M8 bolt in a printed PLA thread breaks at 1014 N, was 1130 N. `cad measured`'s pull bolt
  is predicted at 35 MPa. Printed PLA parts weigh about 1.6% less.

Upgrading: a workspace keeps its own copy of `pla.json` until `cad rules update pla` takes the kit's; a PLA part near
its margin may now warn. No printed size moves.
