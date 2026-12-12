---
title: A kept build or finite-element result is made again when the cad code it was made by changes
bump: patch
---

### Fixed

- cad keeps each part's build in `.cache/` under a key that holds everything the build is made from, so that an old
  part is never used after a change. The key held cad's `design.mjs`, `fixings.mjs` and `frames.mjs`, but a build also
  runs through `designshapes.mjs` (what a design's `v.shapes` and its printer-aware helpers are), `parts.mjs` (how a
  build's parts are named and handed over), `packed.mjs` (how a kept build is written and read back) and the
  sandbox's runner, `sandbox-run.mjs`, which sets up `v` for a sandboxed design with its own copy of that code. A cad
  upgrade that changed one of them left every kept build in place, and `cad check`, `cad export` and model links went
  on using parts the old code had made until the design itself was edited. Those modules are now in the key.
  `design.mjs` lists them by name (`BUILD_MODULES`), and a test follows every module a build runs through and fails
  on one that is neither in that list nor left out with a reason. The rest of cad's code is left out on purpose: a
  module that only checks or reports (`loads.mjs`, a check's wording) does not change what a build makes, so it keeps
  every kept build.
- A kept finite-element result (a printed clip's stress, a bent link's, a motor mount's: `.cache/clip`, `.cache/link`
  and `.cache/mount`) was kept by the code of `@rulecad/fea` that solves it, but cad's own share of the sum (how the
  part is filled with cells, held and loaded: `clipStress` and `linkFE` in `loads.mjs`, `mountFE` in `motors.mjs`, and
  `solidFill` in `optimise.mjs`) was kept only by a version number someone had to remember to raise. Those functions,
  and the helpers they call, are now in each result's key, without their comments and blank lines. A change to the
  checks around them in the same modules keeps every kept result. A test follows what each function calls and fails
  on one of cad's own that is not in the key.

For someone upgrading: no finding changes and no printed size moves. Every kept build and every kept finite-element
result is made again once after the upgrade. For most designs that is a few seconds a part: the bench's gears project
(eleven objects) took about a minute cold, against ten seconds warm. A flat mechanism's kept stages (`.cache/stages`)
and an optimisation's kept densities are not made again. Continuous integration's dimensions job finds its shared
cache cold once, on the first run after this change.
