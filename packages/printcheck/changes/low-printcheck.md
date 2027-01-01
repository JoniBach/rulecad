---
title: stray bits over a part's top, and the two measures told the print line
bump: minor
---

### Added

- `widest()` and `ledges()` take the print line's width as a fifth argument (`line`, 0.42 mm where none is given), and
  tell a hole in an underside from a crack the slicer closes over as `check()` does (#1045).
- The overhang warnings say where the overhang is: the three biggest places, each with its area, a point on it and its
  heights, and how many more there are. So do the finding's values (`places` and `more`) and its `at`, which was the
  middle of all of them. `islands()` gives every place, as `overhangs` (#1188).

Upgrading: nothing to change. Give the two your printer's `line` to have them read as `check()` does.

### Changed

- A bit drawn one support gap over the highest face of a bigger part is called a loose piece again. The part was taken
  for the bit's breakaway support, and the two passed as one piece. Now a piece is no support when more than half of its
  top is bare and it is bigger than what lies over it (#1044).
- A support given as a part of its own (`role: 'support'`) that touches what it holds warns that the two print joined
  (`print.breakaway`), as one a hair away does. It was passed, or called a bridge (#1108).
- A breakaway support drawn nearer than half the `support_gap` to a sloped underside warns that the two print joined, as
  one under a flat underside does. The gap is measured square to the slope, and the finding says so: straight up, a gap
  under 45° reads 1.4 times as wide. Two pieces of one part that close along a slope warn in the same way, and two that
  touch there count as one (#1109).

Upgrading: a pad of your own that is much wider and heavier than what it holds now warns of a loose piece. Make it a
part of its own with `role: 'support'`. Draw a support part the printer's `support_gap` under what it
holds, square to the slope where that slopes.

### Fixed

- A solid that touches the underside of another in the same part holds it, and the two count as one piece. A slab on a
  touching pad was called a bridge as wide as the slab, and a smaller pad a loose piece (#1108).
- A point joined to what holds it only by slivers is no longer said to start in mid-air (`print.island`). One that hangs,
  with nothing beside it, still is (#1135).
