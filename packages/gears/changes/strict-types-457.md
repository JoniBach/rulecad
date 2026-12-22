---
title: The gears module is checked against its types, with a TypeScript example
bump: patch
---

### Changed

- The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are made, so a type
  that drifts from the code stops the release. The README has a section, From TypeScript, whose example
  (`mesh(pinion, wheel, { centre: 30, width: 6 })`) is compiled strictly with the package's types.

For someone upgrading: nothing changes in what the package does, and no printed size moves.
