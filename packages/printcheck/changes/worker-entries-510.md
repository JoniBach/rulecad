---
title: a Web Worker entry
bump: minor
---

### Added

- `@rulecad/printcheck/worker` runs the print check in a Web Worker, so a page stays responsive while it works: `printcheckWorker()` gives
  `check(faces, printer, options)` as promises of what the package's own functions give, and `cancel()` and `close()` to stop the worker. The
  worker's module, `dist/worker.mjs`, is the package and all it imports in one file, made when the package is
  packed, so it loads as published, with no import map (a worker cannot use the page's); from a CDN as well. A
  refusal comes back as an error with its code. It needs Web Workers (a browser, Deno or Bun), not Node.
- The package now ships that one built file, `dist/worker.mjs`, beside its sources.

Upgrading: nothing to change; existing imports are as they were. No check passes or fails differently, and no printed
size moves.
