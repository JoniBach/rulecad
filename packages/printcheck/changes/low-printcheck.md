---
title: stray bits over a part's top, and the two measures told the print line
bump: minor
---

### Added

- `widest()` and `ledges()` take the print line's width as a fifth argument (`line`, 0.42 mm where none is given), and
  tell a hole in an underside from a crack the slicer closes over as `check()` does (#1045).

Upgrading: nothing to change. Give the two your printer's `line` to have them read as `check()` does.
