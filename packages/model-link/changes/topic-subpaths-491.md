---
title: transform sums on /matrix
bump: minor
---
### Added

- `@rulecad/model-link/matrix` gives the sums on 3 × 4 transforms that place an assembly's items: `mul`, `inv` and
  `turn` (#491). `@rulecad/cad` and the model page import them from there.

### Changed

- `mul`, `inv` and `turn` from `@rulecad/model-link` itself are marked deprecated: the main entry still gives them for
  one release, the same functions, and then no longer will.

Upgrading: import `mul`, `inv` and `turn` from `@rulecad/model-link/matrix`. Nothing else changes; no link, file or
printed size moves.
