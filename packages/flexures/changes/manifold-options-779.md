---
title: A lamina's geometry can no longer be led to read another file by an option set on every object
bump: patch
---

### Fixed

- Security: the plane geometry that lamina mechanisms and folded sheets use started manifold-3d's loader with no
  options, so the loader made a plain object and looked up its options (among them `locateFile`, where its `.wasm`
  file is) on `Object.prototype`. Code in the same process that set `Object.prototype.locateFile`, such as a design in
  cad's sandbox, could make it read any file it was allowed to read in place of its `.wasm`, and see the bytes. The
  loader is now given an options object with no prototype, so nothing is inherited, and it is loaded once, even when
  two mechanisms ask for it at the same moment (cad's sandbox loads it before a design runs). Nothing changes in what a
  mechanism builds; no printed size moves.
