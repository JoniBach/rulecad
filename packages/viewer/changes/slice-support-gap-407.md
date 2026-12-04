---
title: the slice panel no longer shows an island over a breakaway support
bump: patch
---
### Fixed

- A part resting on a built-in breakaway support, one support gap above it, was drawn in red as an island when sliced:
  the gap is an empty layer, so nothing was seen under the part. The slice panel now takes the printer's `support_gap`
  (from the link's rules, 0.2 mm when it has none) and holds that layer by what lies the gap below, as the print check
  does. The fix is in the copy of `@rulecad/printcheck` the site is built with: build it with the release that gives
  `islands()` its `support_gap`.

For someone upgrading: nothing to do. No printed size moves.
