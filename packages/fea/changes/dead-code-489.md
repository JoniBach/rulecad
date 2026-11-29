---
title: the stress of each cell is worked out by the one von Mises formula
bump: patch
---

### Changed

- `stress()` now calls `vonMises()` rather than writing the same formula out again, so a fix to it is made in one
  place. The figures are the same, except that a stress so small that rounding made the sum under the square root a
  hair below zero now reads 0 rather than not-a-number. Two values the code never read are gone. No printed size
  moves, and nothing a design or a check does changes.
