---
title: smooth keeps fill copper clear of other nets, and refuses tracks it cannot read
bump: minor
---

### Fixed

- `finishCircuit` now keeps the board's clearance when it lays copper across an acute corner. Before, fill copper was
  laid with no clearance check at all, so it could touch a pad of another net and still be counted as filled. A corner
  with no room for a fill is now listed in `left` ("no room across the corner"), as any other corner it can't finish.
  `@rulecad/pcb`'s design checks caught most such fills and took them away again; a fill that came closer than the
  board's clearance but not close enough for those checks to see is now left out too, and that corner listed.
  `unfinished()` counts the same corners as before. No printed size moves.
- `smooth()` now keeps an obstacle's own `clear` however large it is. Before, an obstacle with a `clear` over about
  1 mm could be missed, and a track straightened too close to it.
- A square exit redrawn by `finishCircuit` where it replaces no earlier copper must now keep the full clearance too.

### Changed

- `smooth()` checks what it is given and refuses, with an error naming the track and point, a track point with no
  width or a width that isn't a number above 0, a point with no layer, a point given as a pair `[x, y]`, a clearance or
  edge that isn't a number of mm (0 or more), an obstacle with no shape it can read or a `clear` that isn't a number,
  and tracks or obstacles that aren't lists. Before, these were smoothed as if nothing were in the way, which could
  run a track straight through a pad. `smoothCircuit()` refuses a board that isn't a list of Circuit JSON elements.
  If you call `smooth()` yourself and it now throws, give each point its width and layer.

### Added

- A point with `x` and `y` but no `route_type` is now read as a wire point, so plain `{ x, y, width, layer }` routes
  are smoothed. Before, they came back unchanged with no error. The README now says which point format `smooth()`
  reads and what it returns, with an example you can run.
