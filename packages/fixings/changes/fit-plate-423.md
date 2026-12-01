---
title: snap pin sockets take the X1C's measured clearance
bump: patch
---
### Changed

- A snap pin's socket (`pinModel`, `pinHole` and `snapSocket` with no `clearance` given) is drawn with the X1C's
  `snap_clearance` as `@rulecad/rules` now has it: 0.05 mm each side, measured on the launcher's fit test plate, where
  it was 0.2 mm, an estimate. The socket's finding says "(measured)" where it said "an estimate until the holds coupon
  measures it".

For someone upgrading: a printed size moves. A 4 mm snap pin's socket is drawn 4.1 mm across, not 4.4 (a 3 mm pin's
3.1, not 3.4), and `snapSocket`'s block is 0.3 mm smaller across outside too. Sockets drawn with `pinHole` or `snapSocket`
move with the rule; a socket drawn by hand at the old 4.4 mm is now more than the pin asks for, and `cad check` fails
it as too big, loose. To keep the old sockets, pass
`clearance: 0.2` to `snapSocket`, or hand in a printer whose `snap_clearance` is 0.2.
