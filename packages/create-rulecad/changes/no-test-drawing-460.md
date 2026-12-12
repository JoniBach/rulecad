---
title: the package no longer ships the arm's test drawing, which every workspace writes for itself
bump: patch
---

### Fixed

- The package carried `machines/arm/projects/arm/drawings/test.svg`, a leftover from testing: `--machine arm` has
  always written that drawing afresh, sized to the sheet chosen, over the copy. The copy is gone and the folder is made
  when the drawing is written. Upgrading: nothing to do; a new `--machine arm` workspace has the same test drawing as
  before. No printed size moves.
