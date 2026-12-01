---
title: PLA across its layers is read from its data sheet
bump: patch
---
### Changed

- A printed PLA beam standing up, the side walls of a printed slot, a splice's screws and the seats under heads are
  now worked out at PLA's strength across its layers from the kit's `pla` set, 35 MPa (Bambu Lab's data sheet), as
  PETG's and the other plastics' already were. Before, PLA's set gave none, so standing parts took
  `PRINTED_DEFAULTS.across`, 0.6 of 39 = 23.4 MPa, and seats took 39 MPa. A plastic with no `strength_z` still takes 0.6
  of its strength along the layers.

Upgrading: PLA parts that bend across their layers now pass with a larger margin (a 2020 printed slot holds 639 N where
it held 427 N), while seats and torques under heads fall by about 10% (a castor plate's M6 bolts on washers: 1.63
N·m, was 1.82).
Measure your own with the beam coupon if the margin matters. Printed PLA parts weigh about 1.6% less (1.24 g/cm³). No
printed size moves.
