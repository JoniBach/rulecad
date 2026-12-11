---
title: Planetaries take the smallest gearbox near the ratio asked; worms and the ratio helpers refuse bad input by name
bump: minor
---

### Changed

- `planetary()` and `compoundPlanetary()` count ratios within a tolerance of the one asked as the same, and take the
  smallest gearbox among them; with none that near, the nearest ratio as before. The tolerance is a new option,
  `tolerance`, in percent (default 1.5; `tolerance: 0` asks for the nearest ratio whatever its size). A 44:1 compound
  planetary printed in place now comes back as 18/21/18/60/57, 44.33:1 and 68.6 mm across, where it was 63/33/30/129/126,
  44:1 and 137.6 mm; a 5:1 planetary as 17/25/67 (4.94:1, 75.5 mm) where it was 18/27/72 (80.5 mm). `others` starts with
  the nearest ratio when the best is not it. The `planetary.ratio` and `compound.ratio` findings say how far the ratio is
  from the one asked, to a hundredth of a percent, and the rim across; when no set comes within the tolerance,
  `planetary.ratio` says why where fewer planets or a bigger rim would reach it.
- A worm that locks says it rests on the flanks' friction, an estimate of 0.25 unless you give one, and asks you to hang
  the load on the printed pair before trusting it to hold (`worm.locks` reads "it should lock"; its values carry
  `friction` and `estimated`). `wormModel` gives `frictionEstimated`.
- Barth's velocity factor in `strength()` is cited as what it is, Shigley's cast-profile form (eq. 14-4a), kept as the
  cautious one for printed teeth. The number is unchanged.

### Fixed

- `planetaryRatio` refuses a member that is not the sun, the carrier or the ring, the same member twice, or a missing
  one, by name (it returned 0 or 1). `compoundRatio` and `compoundEfficiency` refuse teeth that are not whole numbers,
  and rings that turn together (ring over planet the same on both), which gave Infinity and 0; `compoundEfficiency`
  refuses a share per mesh outside 0 to 1.
- `wormModel` refuses a friction outside 0 to 1 or not a number (-1 gave an efficiency of -0.115, NaN gave NaN), and its
  pressure angle, backlash and hand by its own name, as every gear's are checked. `worm()` refuses a bore that is not a
  size (-3 and '3' drew). `wormMesh` and `wormWheel` refuse a missing wheel, or one with no whole number of teeth, by name.
- A refusal shows NaN and Infinity as themselves, not as null.
- Teeth brought to a point by a big backlash name the backlash, not the profile shift.
- `mesh()`'s declared options include `width`, and its result is typed; `toothStress`'s cells default reads 32, as the
  code uses; the README names `@rulecad/fea`, which the package depends on.

Upgrading: a `planetary()` or `compoundPlanetary()` call may return a different, smaller set of teeth for the same ratio;
give `tolerance: 0` to keep the nearest ratio. A design that takes its teeth from these calls changes size when rebuilt;
one that writes its teeth down (as the shoulder bench example does) does not. Worm, ratio and efficiency input that
used to give numbers now throws, naming what to give.
