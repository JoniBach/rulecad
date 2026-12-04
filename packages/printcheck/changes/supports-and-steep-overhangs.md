---
title: supports are judged by the area they cover, short steep overhangs warn, and faces turned inside out are named
bump: minor
---
### Fixed

- A flat underside was counted as resting on a breakaway support whenever the middle of each of its triangles lay over
  one, so a 40 mm slab on a 14 mm pad passed. Now only the area over the support's top is held; the rest is judged as
  a ledge, a bridge or an underside in mid-air, wherever on the underside it lies (a gap between two supports as much
  as a rim round one). The `print.breakaway` tick gives the area covered, and supports that lie over each other hold
  their footprint once.
- A part on a breakaway support one layer below was also called an island (`print.islands`): the gap sliced to an empty
  layer. The layer over the gap is now held by what lies the gap below it. The same holds where the support is a part
  of its own (`parts`, `role: 'support'`, as `cad` passes a design's support part): each part is sliced alone, and a
  region that starts on an underside resting on another part's top is no longer an island.
- Steep overhangs shorter than about 1.2 mm passed: a collar leaning 75° over 1.15 mm, and the flanks of a Tr8x2
  thread with the standard's flanks, which `threadModel` itself warns about. The sliced overhang now takes the print
  line's grace once over two layers, and these warn (`print.overhang.sliced`). A lean only just past that still
  passes (the README says where the line is): metric threads on the standard's 60° flanks do, as before.
- One face turned inside out was reported as holes in the surface. `print.closed` now says how many faces are turned
  inside out, and those faces are left out of the overhang and underside checks (a top face turned read as a ledge
  in the air). The overhang's range of heights now runs from each face's lowest point to its highest.

### Added

- `bed` may be three numbers, width, depth and height (`[250, 210, 220]`), for a printer whose build volume is not a
  cube. One number works as before; a list of any other length is refused. A part too big as it lies that would fit
  turned a quarter turn on the bed is told so (`values.turned`).
- `flipped(triangles)`, the faces turned inside out, and `flipped` in what `seams()` returns. `islands()` takes
  `support_gap`.

For someone upgrading: no printed size moves. Designs that passed may now warn of short steep overhangs (trapezoidal
threads above all, on standard flanks) and of supports that do not cover the whole underside. A design whose part
rests on a support part no longer warns of an island there. `cad`'s printer rule sets still give the bed as one
number.
