---
title: Torques are in N·mm, as in every design library of the kit
bump: minor
---

### Changed

- Every torque `@rulecad/fixings` takes or gives is now in N·mm (newton millimetres), not N·m: `preload`'s and
  `seating`'s and `screwLoad`'s `torque`, the `torque` they give back (`preload`'s `torque` and `full.torque`,
  `torqueFor`'s `torque`, `seating`'s `most.torque` and `most.washerTorque`, `screwLoad`'s `preload.torque`), and
  `screwGroup`'s `moment` and `turns`. The design libraries work in newtons, millimetres and MPa, and `@rulecad/gears`
  and `@rulecad/flexures` already gave torque in N·mm, so a figure handed from one to the next was a thousand times
  out with every check passing (issue #493). The findings say a torque in N·mm with N·m beside it, the unit on a
  torque wrench: "500 N·mm (0.5 N·m) on an M3 screw".
- A tightening torque under a hundredth of what tightens the screw fully (1,313 N·mm on an M3), or under half a N·mm,
  is refused, saying the unit: it is a figure in N·m given by mistake far more often than a tightening.
- Upgrading: multiply every torque you give by 1,000 (`preload('M3', { torque: 0.5 })` is now
  `preload('M3', { torque: 500 })`), and read every torque given back as N·mm: figures in the old unit now differ by
  1,000. A torque in N·m now is refused rather than read as N·mm. No printed size moves.
