---
title: odd grids padded for multigrid, so it no longer drops to the slow direct solve
bump: minor
---

### Fixed

- Multigrid (`method: 'mg'`, the default in 3D) halves the grid at each level, and stopped at the first side it could
  not halve: a grid with an odd side was then solved directly as a whole, which was nearly all the work. A
  41 × 21 × 21 cantilever took 168.6 s and 854 MB, against 1.1 s and 155 MB at 40 × 20 × 20. `solve` now pads such a
  grid on its far sides with empty cells (no stiffness, no loads, every node only they touch held) to sides of a
  multiple of 2, 4 or 8, whichever is estimated quickest, and hands the answer back on the grid given: the same cells,
  so the same answer to the solver's tolerance. That cantilever now takes 1.7 s and 224 MB. `again()`, `springs` and
  `start` are carried onto the padded grid and back, so `analyse`'s stress, compliance and deflection are the grid's
  own, as before. A thin grid (a bar or plate a few cells through, 400 × 3 × 3) is quick to solve directly, so it is
  left as it was: padding it would make it many times slower.

### Added

- `solve` gives `levels` with `mg`: how many grids its multigrid has, the given one first.
- `analyse` hands on the solver's `warning`: where multigrid still stops early, on a grid whose sides are all even but
  halve only once or twice (26 cells halves to 13), it names the grid it stopped at.

### Changed

- The `warning` is given where the grid multigrid stops at is costly to solve directly (estimated at more than 2 or 3
  seconds), not wherever it has more than 12,000 unknowns: a thin grid with many unknowns but a narrow band, such as
  199 × 5 × 3, is solved directly in a fraction of a second and is no longer called slow.

**Upgrading:** a grid whose sides are all even is not padded, so its answers do not move at all. A grid with an odd
side solved with `mg` gives the same answer to the solver's tolerance (1e-9 of the load by default), much sooner, and
no longer gives the warning, unless it is thin, when it is solved as before. No printed size moves.
