---
title: one sentence for a fastening, shared by cad and the model page
bump: minor
---

### Added

- `fastenerText(f)`: one fastening of a build step in words, the fit, its screws by count and name, the key that turns
  them and how tight (`lid to box (2 × M3 cap 12) with a 2.5 mm hex key, to 0.6 N m`). It is the sentence `cad order`
  has always printed, moved here (a new module, `build-text.mjs`) so that cad and the model page's build page write
  with the same function: the page kept a copy of its own, which had fallen behind for a printed bolt (issue #589).

Upgrading: nothing to change. No link reads differently, and no printed size moves.
