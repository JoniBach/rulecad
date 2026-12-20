---
title: pcb split into modules, with one copy of each geometry helper
bump: patch
---

### Changed

- pcb's code is in modules by what each does, where before it was two long files (pcb.mjs, over 4,000 lines, and
  circuit.mjs, nearly 3,000): parts, the keyboard, KiCad footprints and boards, clones, placement, 3D models, board
  shapes, the board checks (their context, the copper checks, the making checks, and the ordered list), the files,
  and under circuit.mjs the routing, repair, planes, kept copper and schematic. pcb.mjs is the entry and gives every
  name it gave before, and no more; circuit.mjs and kicad.mjs give the same names as before too. No module is much
  over 600 lines.
- The geometry the modules had written again and again is written once: the distance from a point to a segment (nine
  copies), whether a point is inside a polygon (three), the gap between two segments, where a row crosses an outline,
  and union-find (seven copies, for joining tracks and pins into nets) now come from geometry.mjs, which takes the
  shared ones from @rulecad/fea/geom, as @rulecad/smooth does. pcb now depends on @rulecad/fea (already installed
  with smooth). The four copies of the repairs' "which design-rule errors are new" helper are one, designErrors.
- `inside(points, x, y)` is fea's even-odd test. It reaches the same answer by working each edge's crossing from its
  other end, so for a point exactly on an edge, or a hair from one, the last digit of that sum can differ and the
  point can read the other way. The same goes for the strips a shaped board's outline gives the router, and the gap
  between a board's edge and a pad. pcb's tests pass unchanged, and the docs' macropad (on its rectangle and on a
  rounded outline), an autorouted board with its repairs and a four-layer board with a plane give the same Circuit
  JSON and the same findings, KiCad's check among them, to the byte.

Upgrading: nothing to do. No board or printed size moves. A cached board is built again once, as the board engine's
code changed.
