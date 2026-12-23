---
title: what it does not check, what its levels mean, and every export described
bump: patch
---

### Fixed

- The README says what each level means and which to act on: `fail` (cannot print as it is: off the bed, too big,
  inside out, empty), `warn` (needs supports or care) and `pass` and `info`; a program that stops a print should stop
  on `warn` as well as `fail` (#433).
- The README lists what printcheck does not check: walls thinner than a print line (a 0.3 mm wall passes), parts too
  small to print (a 0.4 mm cube passes), strength, fit and the printer's limits beyond its rule set. It says that a
  part off the bed fails (`print.off-bed`, with the gap in mm), which a new test holds.
- `codes` says what it holds in its JSDoc. Every export now has a sentence of its own on the package's new reference
  page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover.

Upgrading: nothing to change; no printed size moves and no finding changes.
