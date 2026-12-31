---
title: A frame with a panel lying on two of its beams is sized
bump: minor
---

### Fixed

- `cad frame --size` and `frame.size` size a frame with a panel on beams that make no closed bay, its weight along those
  beams. They failed: `load 9 names element "x1#1", which is not in elements`.
- `beam.printable` judges the beams of such a frame by the whole frame's buckling. Before, it could not solve that, and
  took each beam as free to sway at one end. Its margins on buckling move, so a beam may now be said to be printable that
  was not, or the other way.
- `frame.buckling` gives such a frame's own factor (see `@rulecad/frames`), so a frame that passed may now be warned of or
  fail.

No printed size moves.
