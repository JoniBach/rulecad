---
title: README examples run as written
bump: patch
---

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. Every block imports what it uses.
  New: a table of what `discretise` takes, the MBB beam of the published 88-line code as a block that prints its 127
  steps and 218.80, the 3D example made printable with `printableDensities` before it is drawn, with its run time, and
  `reduce` shown on a surface of its own. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.
