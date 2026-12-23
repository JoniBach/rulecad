---
title: discretise gives a named Spec type
bump: patch
---

### Fixed

- `discretise` was declared to give a bare `object`, so `optimise` and `model`, which take what it gives, were no
  better typed. It now gives `Spec` (exported from `@rulecad/topopt`): the grid, its origin, each cell's state, the
  held directions, the load cases and the problem's options carried on. `model` and `optimise` take a `Spec`.

Upgrading: nothing to do. TypeScript code that read fields of the spec as `object` now sees them typed. No result
changes.
