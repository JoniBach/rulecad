---
title: each optimise strategy is its own step over one loop, every result unchanged
bump: patch
---
### Changed

- `optimise` ran its five strategies (the lightest layout under a stress limit, a mechanism, the worst of a robust
  mechanism's three copies, voids prevented, and the optimality criteria) as branches of one long loop that shared
  about fifteen variables. Each is now a step function of its own, keeping its own state, and `optimise` is one loop
  that calls the chosen one's step, counts, tells `onStep` and stops. The README's new section "Adding a strategy"
  says how to add one.
- No number moves: every step's figures and densities, and the result, of nineteen problems across the five
  strategies (the README's, the tests', with overhang, milling, a feature, a mirror, 3D and robust variants) were
  compared to the bit before and after, and `test/history.test.mjs` now holds one problem of each strategy. No printed
  size moves.

### Fixed

- The densities `onStep` is given at each step, and those `model().physical()` gives, were the model's own array,
  which the next call overwrote: a caller that kept them without copying saw every step as the last. Every array the
  model gives is now the caller's to keep (no later call changes it), as are the temperatures
  `virtualTemperature().evaluate()` gives.

For someone upgrading: nothing to do. A copy of the densities taken in `onStep` is no longer needed, but does no harm.
A run can take a little more memory for a moment, as each call works on arrays of its own. As cad's key for kept
results reads these modules, `cad` optimises each kept result once more, to the same densities.
