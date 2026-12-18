---
title: threads backend smooths and fails cleanly
bump: minor
---

### Fixed

- Multigrid with the threads backend (`@rulecad/fea/threads`) took more iterations than without it, and was slower on
  mid-size grids: the backend had no smoothing sweep, so multigrid fell back to damped Jacobi sweeps (12 iterations
  against 8 on a 20 × 10 × 10 cantilever, 13 against 9 at 40 × 20 × 20). It now has its own: symmetric Gauss-Seidel
  in colours, each colour shared over the threads, within one iteration of the plain backend's.
- A worker thread that stopped (out of memory, say) left the solve waiting for ever. A worker that fails, exits, or
  stops answering for 10 seconds now stops the solve with an `Error` with code `fea.thread`, naming the worker and
  what happened; the next solve starts new workers.
- Starting the threads took over a second (each worker read its first grid only after a second's wait): now about a
  fifth of one. Under `node -e`, the workers ran the command's script in place of their own and never answered: they
  are now started without the process's options.
- The workers kept the memory of the grids they had let go of, since a worker hardly ever collects its garbage: a 3D
  optimisation of 16 × 16 × 40 cells used 600 MB with threads against 233 MB without, and cad's bench bracket
  peaked at 2.8 GB. They now collect when they let one go (381 MB, and 317 MB for the bracket), and keep four grids,
  or three past a sixteenth of the machine's memory.

### Added

- `backendFor(grid)`, from `@rulecad/fea/threads`: the threads backend from 8,000 cells in 3D and 50,000 in 2D, plain
  JavaScript below, by size alone; the README gives the timings it was chosen from.
- A backend's operator may have `smooth(scale, fixed, r, x)`, a symmetric sweep multigrid smooths with: now in the
  documented backend type and the README, and checked by `backend-suite.mjs` (fixed unknowns left alone, symmetric,
  no more than one multigrid iteration over the reference). `blockInverses` gives the nodes' diagonal blocks inverted,
  for a backend's own sweep.

**Upgrading:** answers solved with the threads backend move in their last digits (within the solver's tolerance), as
its sweep is new; plain JavaScript's do not move. A grid under 4,096 nodes is now worked on the calling thread with
the threads backend too. No printed size moves.
