---
title: Torques in N·mm in every model, a buckling check on the slider-crank's joints, and rules materials read as they are
bump: minor
---

### Changed

- `sliderCrankModel`'s and `fourBarModel`'s `torque` and `gripperJawsModel`'s servo `torque` are now in N·mm, as the
  clutch and every other model already were (issue #493), and the slider-crank's `force(deg, torque)` takes N·mm. The
  slider-crank took N·m beside the clutch's N·mm, so a figure moved from one to the other was a thousand times out with
  every check passing. A torque under half a N·mm, which shows as 0 N·m, is refused by every model that takes one (`splitToothGearModel`'s
  `torque` too), with
  the code `flexure.torque`, as a figure in N·m given by mistake. The findings say torque in N·mm.
- Every model reads a material from `@rulecad/rules` as it is: a rule set's `{ modulus, poisson }`, or the rule set
  itself, is read as `{ E, nu }` through `@rulecad/fea`'s `material()`, so `leafModel(spring, plaRules)` works where it
  refused "the material needs a modulus E". `flexureMaterial` takes the rule set itself too. A material that gives the
  modulus both ways, differently, is refused by name. `materialOf` and `need` give back the material as the models read
  it, a new object with E and nu set beside modulus and poisson, not the object given.

### Added

- `sliderCrankModel` checks the coupler's push against each joint's flexure buckling (`linkage.buckle`): Euler's
  4π² E I / l² for a strip held from turning at both knuckles, taken as carrying the push along it. Under half of it
  passes, under all of it warns, over it fails, so 200 N·m given as 200,000 N·mm (14,750 N on a 6 mm joint that buckles
  at about 870 N) fails.
- Upgrading: multiply the servo's and the crank's torque by 1,000 (an SG90's 0.1765 N·m is 176.5): figures given in the
  old unit now differ by 1,000, and one under half a N·mm is refused. A slider-crank driven hard enough to buckle its
  joints now fails. No printed size moves.
