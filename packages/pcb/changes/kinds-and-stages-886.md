---
title: a KiCad board read in named steps
bump: patch
---
### Changed

- `fromKicadPcb()` is cut into named steps (the outline, each part, its pads, its holes, the nets, the planes), and
  reads every board as before (#886).

Upgrading: nothing to change; no printed size moves and no finding changes.
