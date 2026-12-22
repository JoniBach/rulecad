---
title: The types of islands() and the print checks match what they do
bump: patch
---

### Fixed

- `islands()` is typed with its `onLayer` option (its description had been parted from it, so TypeScript rejected
  the option) and with the two things it gives besides the islands: `firstSprawl` (the first layer's outline against
  a circle's of the same area) and `fused` (where two parts stand nearer than `firstGap` on the first layer). Given no
  faces, it now gives those two as well (0 and an empty list), as it does for any other mesh.
- `bounds()` is typed: it takes the faces and gives `{ lo, hi, size }` (its types had said it took anything).
- `PRINT_CHECKS` is typed with each check's `ends` mark (a check that stops the list when it finds anything).
- The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are made, so a type that
  drifts from the code stops the release. The README shows the package used from TypeScript, and that example is
  compiled strictly with the types.

For someone upgrading: no finding changes and no printed size moves.
