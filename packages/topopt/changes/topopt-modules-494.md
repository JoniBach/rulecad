---
title: the code split into modules by concern, every result unchanged
bump: patch
---
### Changed

- `topopt.mjs` was one file of over 4,000 lines. It is now a short main module that gathers seven others by concern:
  `regions.mjs` (problems in shapes and `discretise`), `filters.mjs` (the density, overhang, tie, draw, tool and feature
  filters), `model.mjs` (the part analysed, with its gradients, and the virtual temperature), `mma.mjs` (the method of
  moving asymptotes), `optimise.mjs` (the optimisation, and `grey`, which it uses to pick a sharpened result),
  `draw.mjs` (outlines, surfaces and the checks of a result) and `words.mjs` (how messages write values). The package
  exports the same names as before, and imports of `@rulecad/topopt` need no change.
- No number moves: three small problems (the stiffest part, a mechanism, voids prevented) are held to the bit, every
  step of their history, by a new test, and the README's examples and every problem in the tests gave the same results,
  to the bit, before and after. No printed size moves.
- A comment on robust stress-limited runs said the dilated copy's material is what is made least; it is the design as
  made's, as the code always did. The comment now says so.

For someone upgrading: nothing to do. A copy that reads `topopt.mjs` as a file of its own (rather than through
`import`) must now take every module of the package.
