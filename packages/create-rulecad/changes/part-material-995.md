---
title: the drawing arm says its pen clamp's hole is an estimate
bump: patch
---
### Changed

- `--machine arm`: the hole for the pen's clamp screw reads `arm.clamp_pilot`, 2.9 mm as before, held as an estimate.
  The holder prints in PETG, and the kit has measured an M3 pilot in PLA only, so `cad check arm/holder` now warns
  that the part reads an estimate. Try the screw in your own print, and write what you find with
  `npx cad measured arm/holder arm.clamp_pilot=<mm>`. No printed size moves.
