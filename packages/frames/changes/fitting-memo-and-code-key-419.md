---
title: fittings' results kept by their code, and a bounded memory
bump: minor
---
### Fixed

- `fittingFE` kept every result it worked out in a map that never emptied, so an editor left open grew it with each
  fitting shown. It now keeps the last 64 and lets the oldest go.
- A bracket's and a plate's results were kept under a version number written by hand, so a fix to the finite
  elements, with the number left as it was, read the old stresses from a kept result (cad's `.cache/fitting`). They
  are now kept under `fittingCode`, a hash of the code that works them out: fittingFE, the bracket and plate models,
  and every function `@rulecad/fea` exports, without comments or blank lines.

### Added

- `fittingCode`, that hash, for a caller that keeps fitting results itself and wants them to follow the code.

For someone upgrading: kept fitting results are worked out again once. No printed size moves.
