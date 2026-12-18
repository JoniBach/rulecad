---
title: optimisations and motor-mount checks use threads only on grids where they pay
bump: patch
---

### Fixed

- `cad optimise` and the FE checks of an optimised part and a motor's mount (`motor.mount`) handed every solve to
  @rulecad/fea's threads backend, which smoothed poorly, used several times the memory and was slower than plain
  JavaScript on mid-size grids. They now use threads from 8,000 cells in 3D (50,000 in 2D) and plain JavaScript below,
  and the threads backend smooths as the plain one does. cad's bench bracket (16 × 16 × 40 cells) optimises in the
  same time as before with 317 MB at most, against 2.8 GB; its result is the same to every figure cad prints.
- A worker thread that stops during a solve now stops it with an error naming the worker (code `fea.thread`), where
  the command waited for ever. In a motor's mount check (`motor.mount`) that error stops `cad check` with its own
  message (run it again), rather than being reported as a mount it couldn't solve.

**Upgrading:** every kept optimisation and FE result in `.cache` is worked out once more, as the solver's code has
changed. Results of 3D optimisations and motor-mount checks may move in their last digits (the solver's tolerance);
no printed size of the kit's own designs is expected to move.
