---
title: stress-limited results are sharpened and report their greyness; printable holds its 45-degree rule
bump: minor
---

### Changed

- A stress-limited run (`stress` without `volume`) used to stop at a projection sharpness of 8 with about a third of
  its cells grey (between empty and solid; the tests' cantilever at 40 MPa ended 45% grey), so its peak stress was a
  blurred part's. Once it has settled, it is now sharpened: the projection at 16, 32 and 64, up to 25, 50 and 50 steps,
  the multipliers held, until under a tenth of the design is grey and the limit holds. If no step does both, the least
  grey design that kept the limit is kept. The cantilever ends 8% grey, with about a fifth less material. A run stopped
  by its step count before it settled is not sharpened. Stress-limited results come out crisper and lighter, and take
  up to 125 more steps.
- `printable()` in 3D held a cell up by the cells diagonally below it, touching it only at a corner, so a staircase
  leaning 54.7° from vertical passed its 45° rule. It now holds a cell up only by the cell straight below and that
  cell's four side neighbours, as the optimiser's overhang filter does. Some 3D results lose a few more cells to it.

### Added

- Every `optimise` result has `grey`, the share of its design cells neither empty nor solid. A stress-limited result's
  `stress.drawn` gives the peak stress of the part as drawn (each cell solid at half density or more, else empty),
  `peak` at the cells' centres, as the limit reads it, and `surface` at its surface, as fea's `surfaceStress` and cad's
  strength checks read it. `warnings` says when a stress-limited result ends more than a tenth grey, and to check it on
  smaller cells.

### Fixed

- The overhang filter printed a fully held solid cell at up to 1.004, so `result.unsupported`, a share from 0 to 1,
  could come out below 0. Printed densities are now held to at most 1 (their slope is 0 where the cap holds).
- The README said `surface()` with `overhang` tips faces steeper than the limit back to it; that is only with
  `tip: true`, which is off by default. It now says what is done by default, what `tip` adds and why it is off.

For someone upgrading: stress-limited layouts and every layout with a build direction can change, and cached
optimisations run again. No printed size of a part already drawn moves.
