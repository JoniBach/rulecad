---
title: a stopped worker thread's reason is never lost
bump: patch
---

### Fixed

- `@rulecad/fea/threads`: when a worker thread stops, the `fea.thread` refusal always says why: "worker thread 1 of 3
  stopped (exit code 3), so the solve stopped". Now and then, on a busy machine, it said only "worker thread 1 of 3
  stopped": the worker marked itself stopped before it had written its reason, and the calling thread could read
  between the two. Each worker now writes its reason first, in memory of its own.

Upgrading: nothing to change. The refusal's code and words are the same, no answer changes and no printed size moves.
(`@rulecad/cad` keeps an optimisation's densities and a motor mount's check by the code that made them, this module's
too, so each kept one is worked out again once, to the same result.)
