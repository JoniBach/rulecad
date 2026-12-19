---
title: three more printers, the Bambu Lab P1S, the Original Prusa MK4 and the Creality Ender-3 V3
bump: minor
---
### Added

- `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4 and MK4S) and `ender3-v3` (Creality Ender-3 V3), each with the
  stock 0.4 mm nozzle and the same 25 rules as `x1c`. Only published figures are `spec`: the build volume (`bed`, the
  shortest side) and, where the maker's page gives it, the nozzle, each naming the page it was read on. Every other
  figure is an `estimate`, most of them the X1C's, and none is `measured`: print the coupons on your printer and write
  what you measure (`cad measured printer.<rule>=<figure>`). The MK4's line width (0.45 mm) and elephant's foot
  (0.2 mm) are guesses at PrusaSlicer's settings; check them in your slicer.

Upgrading: nothing changes for a design on `x1c`. A project that names one of the new printers is drawn and checked
with its figures, so printed sizes there follow its `line`, `hole_comp` and the rest.
