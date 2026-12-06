---
title: Rule sets are held to sense whatever their part, with real dates and sources that say something
bump: patch
---

### Fixed

- `checkRuleSet` passed rule sets with gross errors outside threads, profiles, slots and nuts. It now holds every set
  to the vocabulary's `checks` for its part (a bearing's bore inside its outside, a motor's square pattern of holes
  inside its face) and to its `ranges`, for a set of any part or none (a density in g/cm³ from 0.01 to 23, a Poisson
  ratio from 0 to 0.5, a modulus in MPa, a printer's layer under a millimetre), as `rules.sense` or `rules.unit`.
- Units are checked against the vocabulary for every set, not only one with `part` (a material's modulus in `GPa`
  passed).
- A source of only spaces fails `rules.source`; a `checked` date that is no day of the calendar (`2026-13-45`) or
  after today (`2099-01-01`) fails `rules.checked`. A date written today east of Greenwich passes.
- A variant needs a real `checked` date as its rules do, and a source that says something.

### Added

- A vocabulary check may say `"when": { "<rule>": <value> }`, and holds only where the set's rule has that value; a
  vocabulary may give `"ranges"`: `{ "<rule>": { "unit", "low", "high", "says" } }`.

For someone upgrading: a rule set of your own that has a unit slip, a blank source, a date in the future or a variant
with no `checked` date now fails `cad rules check`; put the figure right, or give the date you checked it. No printed
size moves.
