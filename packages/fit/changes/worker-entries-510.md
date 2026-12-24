---
title: a Web Worker entry
bump: minor
---

### Added

- `@rulecad/fit/worker` runs the fit checks in a Web Worker, so a page stays responsive while they work:
  `fitWorker()` gives `closest`, `closestAt` and `overlapAt`, each as a promise of what the package's own function
  gives, and `cancel()` and `close()` to stop the worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources. It holds a copy of `@rulecad/printcheck`, so fit is
  released again whenever printcheck is.
- `@rulecad/fit/codes` lists the codes the worker's refusals carry (`worker.cancelled`, `worker.failed` and the rest),
  each with what it means and what to do, as the other packages' `./codes` do.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.
