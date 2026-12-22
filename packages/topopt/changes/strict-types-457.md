---
title: The types of outlines(), refine() and a model's evaluate match what they take
bump: patch
---

### Fixed

- `outlines()` takes a grid's `nz` (a flat grid: 1, or left out), `refine()` its `smooth` option (box-blur passes over
  the fine cells) and a model's `evaluate` its `multipliers` (the stress limits' own, carried from the step before):
  each read these all along, but their types left them out, so TypeScript rejected them and the published types
  failed to compile in a strict project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.
