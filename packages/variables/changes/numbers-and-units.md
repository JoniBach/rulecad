---
title: lint lets an index through and says what kind of number it lists, and a refused unit is answered with the one to write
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
- **A rule set's refused unit is answered with the one to write** (`checkRuleSet`, `rules.unit`). It listed some forty
  units and left out the empty one. For `count` or `ratio` it now says to give `""`. For `rad` it gives the angle in
  `deg`, and for `mm2`, `Nm` or `cm` the unit that stands for it. Else it names the nearest. The same units are refused
  as before.

No printed size moves.
