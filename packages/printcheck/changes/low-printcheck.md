---
title: stray bits over a part's top, and the two measures told the print line
bump: minor
---

### Added

- `widest()` and `ledges()` take the print line's width as a fifth argument (`line`, 0.42 mm where none is given), and
  tell a hole in an underside from a crack the slicer closes over as `check()` does (#1045).

Upgrading: nothing to change. Give the two your printer's `line` to have them read as `check()` does.

### Changed

- A bit drawn one support gap over the highest face of a bigger part is called a loose piece again. The part was taken
  for the bit's breakaway support, and the two passed as one piece. Now a piece is no support when more than half of its
  top is bare and it is bigger than what lies over it (#1044).

Upgrading: a pad of your own that is much wider and heavier than what it holds now warns of a loose piece. Make it a
part of its own with `role: 'support'`.
