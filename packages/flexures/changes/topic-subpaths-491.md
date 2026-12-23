---
title: imports by topic; need moves to /inputs
bump: minor
---
### Added

- Subpaths give the flexures by topic, for a shorter list to find one in (#491): `@rulecad/flexures/bistables` (the
  flexures that snap over and stay), `@rulecad/flexures/pivots` (the hinges and pivots, the LET joint and the turn's
  stop) and `@rulecad/flexures/lattices`. Each gives the very functions `@rulecad/flexures` gives, which still gives
  them all.
- `@rulecad/flexures/inputs` gives the checks for a model of your own: `need`, `said` and `printerOf`.

### Changed

- `need` is no longer exported by `@rulecad/flexures`: it is a helper rather than a flexure, and now comes from
  `@rulecad/flexures/inputs` alone (#491). `said` and `printerOf` stay in the main entry too.

Upgrading: a design that imports `need` from `@rulecad/flexures` stops with "does not provide an export named need";
import it from `@rulecad/flexures/inputs` instead. It is the same function. No printed size moves and no finding
changes.
