---
title: a tooth's root stress is read at its surface
bump: patch
---
### Fixed

- `toothStress` read the root's peak stress at its cells' centres, half a cell inside the fillet. It now reads
  `@rulecad/fea`'s surface stress, where the root's peak is: a module 2, 20-tooth PLA pinion 6 mm wide at 1 N m reads
  17.8 MPa where it read 16.6 (7% higher), and the reading moves under 1% from cells a third bigger, where it moved
  9% (`gear.fe.coarse` warned).

Upgrading: tooth stresses by finite elements (`gear.fe`) rise by a few percent, so a tooth near the 2× margin can now
warn. No printed size moves.
