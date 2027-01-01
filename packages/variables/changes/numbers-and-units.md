---
title: lint lets an index and the 180 between degrees and radians through, and says what kind of number it lists
bump: minor
---

### Added

- **`lint` says what a listed number is**, in `kind`, where the code shows it: `'sum'` (`2 * 2`), `'turn'` (the 4 of
  `Math.PI / 4`) or `'count'` (the 4 of `for (let i = 0; i < 4; i++)`).
- **`unnamedAngles(source)`** lists the angles worked out from written numbers alone, such as `Math.atan(1)`, which is
  45 degrees and does not say so. `lint` still lets them through.

### Changed

- **`lint` lists fewer numbers, and none that it let through before.** An index, a whole number alone in the brackets
  after a list (`list[3]`), now passes as `list[1]` did. So does the 180 of `(v.lean * Math.PI) / 180` and of
  `180 / Math.PI`. Neither is a size. `45`, `2.5`, `12`, `2 * 2` and `Math.PI / 4` are still listed.

No printed size moves.
