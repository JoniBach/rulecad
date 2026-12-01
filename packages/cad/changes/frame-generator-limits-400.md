---
title: cad new --frame refuses frames the kit cannot build, takes --estimate, and cad frame says the whole frame's size
bump: minor
---
### Fixed

- `cad new --frame ... --inside abc` was refused as "needs at least 2 entries"; a size that is not numbers is now
  refused saying it is numbers in mm, as 300,300,350.
- A generated frame (`"frame": { "kind": ... }`) follows `@rulecad/frames`' generators: an `outside` is the whole
  frame's, its feet and end caps with it, so the beams come out smaller; a cube join, or a bracket, gusset, hidden or
  anchor join with no fitting, a slot join on a profile with no slot, and an inside too narrow for a blind or end-tap
  join's taps are refused by name before anything is written, as is a blind join whose hex key cannot reach its head
  (OpenBeam's 1515, which cad check failed at a corner). Frame sizing asks that last question through
  `@rulecad/frames`' `blindKeyBlocked`, the same as before.

### Added

- `cad new --frame ... --join cube --estimate` (and `"join": { "kind": "cube", "estimate": true }` in an assembly):
  a frame whose join the kit cannot build yet, made all the same and checked by its estimate.
- `cad frame` adds a line with the whole frame's size, its feet and end caps fitted, where it is more than the beams'.

For someone upgrading: a generated frame asked for by `outside` has shorter uprights (by its feet's and caps' height)
and, on levelling feet, beams 4 mm shorter across; an assembly whose frame joins cube, or bracket, gusset, hidden or
anchor with no fitting, is refused until its join says `"estimate": true`. Frames asked for by `inside` keep every size.
