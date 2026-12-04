---
title: The arm and leg machines say "overlap": "allowed" where their parts may overlap
bump: patch
---
### Changed

- The `--machine arm` and `--machine leg` workspaces' assemblies give `"overlap": "allowed"` in place of a large
  negative `min` (-1, -2, -20, -30, -1000) on the fits whose parts may overlap by any amount (rods through their
  bushings and ties, switch flags on their levers, drivers plugged in), as `@rulecad/cad` now asks.

For someone upgrading: nothing to do in a new workspace; in one made before, `cad check` names each fit to change.
No printed size moves.
