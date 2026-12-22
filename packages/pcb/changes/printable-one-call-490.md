---
title: mount is mountHole, grid is keyGrid and bounds is outlineBox
bump: minor
---

### Changed

- `mount(thread, x, y)` is now `mountHole`: @rulecad/motors' `mount` cuts a motor's mount into a part (#490). Its
  refusals name `mountHole`. In a cad design `v.pcb.mountHole` reads the workspace's thread sets, as `v.pcb.mount` did.
- `grid(rows, cols, pitch)` is now `keyGrid`: @rulecad/fea's `grid` is a grid of cells for an analysis.
- `bounds(points)` is now `outlineBox`: it gives an outline's centre, width and height, where @rulecad/fea/geom's and
  @rulecad/printcheck's `bounds` give the lowest and highest corners (`{ lo, hi }`).

Upgrading: `mount`, `grid` and `bounds` still work for one more release and are the same functions; move to the new names. No
board changes.
