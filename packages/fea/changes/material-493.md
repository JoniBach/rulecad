---
title: material() reads a material in either spelling, and every model takes a rules material as it is
bump: minor
---

### Added

- `material()`: a material in the one shape every model reads. It takes `{ E, nu }`, a rule set's `{ modulus, poisson }`
  as `@rulecad/rules` gives them, or the rule set itself, and gives the values with both spellings set (issue #493). Two
  spellings that disagree are refused by name.
- `analyse`, `frame` (each element's material, by name or given), `sizing` (each choice's material, and the frame's
  own in its buckling check) and `layoutFrame` read their material through it, so a material from `@rulecad/rules`
  goes in as it is.
- Upgrading: nothing changes for a material given as `{ E, nu }`. No printed size moves.
