---
title: clip, link and motor-mount checks no longer take minutes on a part whose size gives an odd count of cells
bump: minor
---

### Fixed

- The FE (finite-element) checks on a part, a joint's printed clips (`joint.moment`), a link's bend (`link.deflection`)
  and a motor's mount (`motor.mount`), size their grid from the part: its extent over the cell, rounded up. A part
  whose size gave an odd count of cells along a side fell to a slow direct solve in @rulecad/fea: a clip 41 × 21 × 21
  cells took about three minutes and 850 MB, where 40 × 20 × 20 took a second. fea now pads such a grid, and the check
  takes seconds.

### Added

- Where the FE solve still takes the slow way (a part whose cells along a side halve only once or twice), the check
  says so in a note, code `fea.slow`, at info: which part, the grid the solver stopped at, and what sets the cells (a
  joint support's `"cell"` for clips, `"linkCell"` for links).

**Upgrading:** figures from these checks on a part with an odd count of cells may move in their last digits (the
solver's tolerance); every pass, warn and fail is as before. No printed size moves. The FE results kept in `.cache`
are worked out once more, as the solver's code has changed.
