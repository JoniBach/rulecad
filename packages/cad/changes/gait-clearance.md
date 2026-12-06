---
title: gait.clearance checks the lowest point of each swinging leg, knee and shin included
bump: patch
---

### Fixed

- `gait.clearance` in `cad check` passed every gait: it compared the peak of the foot's own lift arc, which is the
  lift, with half the lift. It now takes the lowest point of each swinging leg, its joints and its foot, over the middle
  third of its swing (from @rulecad/robots' `summary.clearance.least`), names that leg and point, and fails it below the
  clearance the assembly asks (half the lift unless it says) or below the ground. A foot that lifts as asked shows
  about 0.87 of its lift there, so the figure in the finding is lower than before.
- `gait.stable` now fails a gait whose centre of mass is never over its feet, and a frame on three feet or more that
  tips where other frames rest on two (from @rulecad/robots).
- A gait's `"steps": 0` was skipped, and the cycle run at 48 frames without a word; it is now refused, as any number of
  steps that is not a whole number of 1 or more is.

For someone upgrading: a gait whose knee or shin dips below the ground, or whose foot lifts less than asked in the
middle of its swing, now fails; so does one whose body tips. The kit's leg examples still pass. No printed size moves.
