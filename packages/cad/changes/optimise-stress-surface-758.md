---
title: cad optimise judges a stress limit at the part's surface, and warns when the part is still over it
bump: patch
---

### Fixed

- `cad optimise` printed a stress-limited layout's peak against its limit at the cells' centres, and the surface
  peak (what `min_safety` reads) beside it without a verdict, so a part two thirds over at its surface read as within
  its limit. topopt now judges the limit at the surface, away from supports and loads, and optimises a part over it
  there again under a lower limit; `cad optimise` says where the surface peak is, whether it is beside a support or
  load (with the peak away from them, as the analysis says it), the lower limit held when the part was optimised
  again, and warns with the figure and by how much when it is still over.
- Upgrading: a stress-limited problem whose surface read over its limit is optimised again the first time it is run
  after this release, and may come out heavier (more material, so its printed size moves) and take two or three
  times as long. The kit's examples have no stress-limited problem.
