---
title: cut lists name each bar's material where a profile comes in more than one, and short ones may buy less
bump: patch
---
### Fixed

- Where a frame has one profile in two materials (an aluminium and a steel tube of one section), `@rulecad/frames` now
  lists their bars apart. The buy list, the build page and the frame's build steps name each by its profile and
  material, so the two lines can be told apart.

### Changed

- The cut lists of short frames may buy fewer or shorter bars, as `@rulecad/frames` now packs a list of up to 20 beams
  exactly: the worked example's box (EXAMPLES.md) now buys three 1000 mm bars, 3000 mm of metal, where it bought one
  4000 mm bar.

For someone upgrading: bars and their numbering in a cut list may change. No printed size moves.
