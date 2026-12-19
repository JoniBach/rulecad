---
title: kept optimisation results follow every module of topopt's solver
bump: patch
---
### Changed

- `cad optimise` keeps an optimisation's densities by the code that decides them. That was topopt's file down to a
  comment line marking where drawing a result began, so a moved comment could change what was kept, and `grey`, which
  helps pick a stress-limited result, sat below the line, where a change to it kept the old densities. topopt is now in
  modules, and the key reads each module that decides the densities by name: `regions.mjs`, `optimise.mjs` and every
  module they import; `draw.mjs`, which only draws a result, is left out, so a change to how a shape is drawn redraws
  it without optimising again. The keys of a drawn shape and of a solid part's analysis read every module of topopt.

For someone upgrading: every kept optimisation result (`.cache/densities`, `.cache/optimise`, `.cache/analysis`) is
worked out again once, the first time each problem is optimised or analysed after the upgrade. No printed size moves.
