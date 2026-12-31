---
title: Load cases that are sums of a few loads, each solved once
bump: minor
---

### Added

- `frame(model).combine(parts)` solves each of a few loads once and gives the statics of any sum of them. `soonest(sums)`
  gives the sum that buckles the frame soonest, solving only those that could be worst: each of the others is shown by a
  test not to be. This holds too for a frame that hangs from its pins (`loose: 'hold'`). Where sums tip the frame over,
  `tipping` lists them. `under(sums, limit)` gives every sum that buckles the frame at a factor under a limit.
- `sizing` takes `parts`, and a case may give a `sum` of them in place of its own `loads` and `gravity`. A frame with
  loads that may each act either way is sized under every mix of them without a solve for each. The result's `solves`
  says how many it took.

### Fixed

- `sizing` solves cases that put the same loads on the frame once, and the frame's modes once for the same masses. Every
  figure is as before to rounding. Of cases that come to the same figure but for rounding, the one named may differ.

No printed size moves.
