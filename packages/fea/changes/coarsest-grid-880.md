---
title: multigrid stays quick on grids that halve only once or twice
bump: patch
---

### Fixed

- `solve` and `analyse` with `mg` are quick on a grid whose sides halve only once or twice. The coarser grids ended at
  the first odd side, and solving that grid directly was nearly all the work: a cantilever of 50 × 26 × 26 cells took
  about 9 s and takes about 2, 26 × 26 × 26 about 5 s and now 1. A coarser grid with an odd side is now halved rounding
  up, where that is estimated quicker than solving it directly. `levels` is larger for such a grid.
- The `warning` that a solve is slow is now given only for a part so long and thin that a direct solve is its quickest
  way, and with so many cells that it takes seconds (1,900 × 15 × 1). It says that larger cells are quicker, and no
  longer asks for sides of a multiple of 8 cells.
- `@rulecad/fea/threads`: the calling thread takes a share of each job, where it only waited. The workers let go of the
  grid used longest ago, not of the one that came first. V8's `gc` no longer reaches other threads that start while
  the workers do: the process's flag is on only for the few milliseconds in which a worker first takes it.

Upgrading: nothing to change. The answers are the same to the solver's tolerance (those of the grids above moved by
under one part in ten thousand million), so no check passes or fails differently, and no printed size moves.
