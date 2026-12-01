---
title: the fit test plate's measured fits are in the kit's x1c
bump: patch
---
### Changed

- `x1c.snap_clearance`, the gap each side round a printed snap pin's peg in its socket, is now 0.05 mm, measured on
  the launcher's fit test plate (4 mm snap pins in holes drawn 0.05, 0.1 and 0.2 mm a side; 0.05 held best). It was
  0.2 mm, an estimate. The bench example had this figure in its own copy of x1c, named `pin_gap`, and new workspaces
  never got it.

### Added

- `x1c.slide_gap`, 0.4 mm, measured on the same plate: the gap each side between a part printed on its own and the
  printed channel it slides along freely (a disc in its barrel). It is not `print_gap`, the gap between parts printed
  in place, nor `fit`, a closer sliding fit; neither of those changes.

For someone upgrading: every snap pin socket drawn from the X1C's rules is 0.3 mm smaller across (a 4 mm pin's socket
is drawn 4.1 mm, not 4.4; a 3 mm pin's 3.1 mm, not 3.4), and a socket's boss as much smaller outside. A workspace that
already keeps a copy of x1c sees `rules.changed` for `snap_clearance` from `cad rules check`; `cad rules update x1c`
takes the measured figure. If your own printer or plastic grips the pin too hard at 0.05, print the holds coupon
(`examples/bench/projects/benchmarks`, MEASURE.md row 41) and write your figure with `cad measured`.
