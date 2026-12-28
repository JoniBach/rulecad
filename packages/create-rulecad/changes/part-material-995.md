---
title: the drawing arm's check asks for its pen clamp's hole to be tried in PETG
bump: patch
---

### Changed

- `--machine arm`: `cad check arm/holder` now warns that the hole for the pen's clamp screw was sized in another plastic
  (`hole.material`). The holder prints in PETG, and the kit has measured an M3 pilot in PLA only. Try an M3 in a print of
  your own in PETG, and write what you find with `npx cad measured arm/arm x1c.pilot_m3_petg=<mm>`: the hole is then
  drawn to it. No printed size moves until you do.
