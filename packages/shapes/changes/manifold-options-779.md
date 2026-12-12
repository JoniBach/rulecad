---
title: The Manifold engine can no longer be led to read another file by an option set on every object
bump: patch
---

### Fixed

- Security: `ops('manifold')` started manifold-3d's loader with no options, so the loader made a plain object and
  looked up its options (among them `locateFile`, where its `.wasm` file is) on `Object.prototype`. Code in the same
  process that set `Object.prototype.locateFile`, such as a design in cad's sandbox, could make it read any file it was
  allowed to read in place of its `.wasm`, and see the bytes. The loader is now given an options object with no
  prototype, so nothing is inherited, and it is run once: every `ops('manifold')` after the first uses the same
  Manifold, and its `.wasm` file is read only the first time (cad's sandbox loads it before a design runs).
  Nothing changes in what a design builds; no printed size moves. A failure to load manifold-3d is kept: a second
  `ops('manifold')` in the same process fails the same way rather than trying again.
