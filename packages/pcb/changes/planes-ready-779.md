---
title: planesReady loads the copper pour solver ahead of time
bump: minor
---

### Added

- `planesReady()`: loads tscircuit's copper pour solver, which pours a board's planes, with its geometry (a WASM build
  of Manifold), and keeps it, as the first board with planes would. The solver's loader looks up where its `.wasm`
  file is on an object that inherits from `Object.prototype`, so code in the same process that changed that could make
  it read another file; cad's sandbox now calls `planesReady()` before a board's design runs, so the design finds it
  loaded already (issue #779). Nothing changes in the boards it makes.
