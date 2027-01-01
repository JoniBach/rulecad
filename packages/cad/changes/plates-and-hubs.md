---
title: two parts of a plate that nearly touch higher up are told; a hub's wall is read through its bodies and past a tongue
bump: minor
---

### Changed

- `cad check`, `cad plates` and `cad kit` warn of two parts of a plate nearer each other than the printer's `print_gap`
  at any height (`plate.near`), not on the first layer only. Two that lean together and nearly touch higher up passed,
  and can print as one there. The words say the height, and the finding's `at` has it too (#1153).

Upgrading: a plate you laid out by hand can warn now. Move the two parts apart, or say in the plate that they meet. Plates
`cad plates` packs leave that gap between whole parts already.

### Fixed

- The press check of a hub on a shaft (`shaft.hoop`) reads the hub as one solid, however many bodies it is drawn in. Two
  halves that overlap by a little read as a wall of almost no thickness, and a press that holds failed (#1097).
- A springy tongue in the bore is no longer read as the hub's wall: the ring round it is judged, and the finding says
  that the tongue is not. A hub drawn in 8,000 pieces is read in under 0.1 s, where it took 0.6 s (#1097).

No printed size moves.
