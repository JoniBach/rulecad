---
title: PLA is read at its strength across its layers
bump: patch
---
### Fixed

- `stripping`, `screwLoad`, `seating`, a dowel's bearing and `printedBoltModel` read PLA at its strength across the
  layers, 35 MPa, now that the kit's `pla` set gives it (they read 39 MPa along the layers, and said PLA had none). An
  M3 6 mm into PLA strips at about 1,000 N, not 1,114 N; an M8 printed bolt standing in a printed PLA nut
  strips its teeth at 1,014 N, not 1,130 N. A printed PLA part also weighs about 1.6% less (density 1.24 g/cm³, was 1.26).

Upgrading: recommended torques and margins for screws in PLA fall by about 10%. A plastic of your own with no
`strength_z` is still read along its layers, and the finding says so. No printed size moves.
