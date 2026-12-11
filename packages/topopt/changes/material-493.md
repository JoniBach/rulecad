---
title: A rules material goes in as it is
bump: minor
---

### Added

- `discretise`, `model` and `optimise` read the material through `@rulecad/fea`'s `material()`, so a rule set's
  `{ modulus, poisson }` from `@rulecad/rules`, or the rule set itself, goes in as it is, where `{ E, nu }` was asked
  (issue #493).
- Upgrading: nothing changes for a material given as `{ E, nu }`. No printed size moves.
