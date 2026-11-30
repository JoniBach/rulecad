---
title: a fitting's stress is read at its surface
bump: patch
---
### Fixed

- `fittingFE`, which sizes the printed brackets and plates, read the stress at its cubes' centres and lifted it by
  across / (across − 1). In bending that still read 8 to 10% low (a plain cantilever three cubes thick), while where
  the stress runs through the part's whole thickness, as in a plate pulled in its own plane, the lift read it up to
  50% high. It now reads `@rulecad/fea`'s surface stress, within 5% of beam theory on the cantilever
  (`test/fitting-fe-cantilever.test.mjs`), and the lift is gone. A fitting's finding says what its stress reading
  rests on.

Upgrading: margins move both ways, most of them up (by a quarter at the median; down by up to 45% where a corner
concentrates the stress, such as the root of a bracket's tongue in its slot). Every fitting still keeps its 2× margin.
Printed sizes that move, at the default load and thread: the corner bracket for `profile-2020-bosch`,
`profile-2020-motedis-b6` and `profile-2040-bosch` from 5 to 5.2 mm thick (4.53 to 4.82 g); for
`profile-1515-openbeam` from 5.8 to 5.2 mm (3.72 to 3.09 g); the L plate for `profile-1515-openbeam` from 5.2 to
3.4 mm (4.85 to 3.21 g). The corner bracket for `2020-misumi-hfs5` stays 6.4 mm thick, now sized from its load (6.4
mm) where it was as thin as M5 lets it be (5 mm) before a sold screw's length made it 6.4 mm. Other loads, threads and
options can move too. The finite elements kept in a cache are worked out again (their keys changed).
