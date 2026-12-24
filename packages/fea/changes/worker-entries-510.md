---
title: a Web Worker entry
bump: minor
---

### Added

- `@rulecad/fea/worker` runs the heavy solves in a Web Worker, so a page stays responsive while they work:
  `feaWorker()` gives `analyse`, and `statics`, `buckling`, `modes`, `sizing` and `layout` from `./frame` and
  `./layout`, each as a promise of what the package's own function gives, and `cancel()` and `close()` to stop the
  worker.
  The worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- `@rulecad/fea/codes` lists the worker's codes (`worker.cancelled`, `worker.failed` and the rest) with the rest.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.
