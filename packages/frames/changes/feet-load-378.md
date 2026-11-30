---
title: feet bear on the area that really bears, and can be judged at the frame's load
bump: minor
---
### Fixed

- A printed foot and a stacking foot took their load over the whole pad, but the beam's end touches no more of it than
  the beam's own section. They now bear on the smaller of the two: a 2020 foot at 250 N bears on 182.49 mm² at
  1.37 MPa (it read 0.49 MPa), 28.5 times under PLA's strength (it read 78.8). A levelling foot on a bought stud now
  bears on the stud's nut, its hex seat less the stud's hole, not on the body's whole ring: an M8 stud's foot on 2020
  reads about 2.9 times the stress it did. Each of these models has `bearing`: `{ on, area, pad, section }` (and `nut`).

### Added

- `footAt(m, load, { from })`: a foot, levelling foot, castor plate or stacking foot as drawn, judged at another load.
  Its stress scales with the load and its sizes stay; its `fitting.margin`, and a castor plate's `fitting.seat`, are
  said again at that load, with `from` (where the load comes from) said after it. `drawnFor` is the load it was drawn
  for. cad's check uses it to judge each foot at the load its frame puts on it.

For someone upgrading: the reported bearing stresses of feet and stacking feet roughly treble, and their margins fall
to match; at 250 N each still passes the 2 times asked. No printed size moves.
