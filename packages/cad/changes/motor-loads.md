---
title: the motor checks count the weight of the parts a motor moves, and work for slides
bump: minor
---

### Fixed

- `motor.torque` and `motor.holds` added up only the loads an assembly declared, so the weight of the arm, lid or leg
  a motor turns was left out: a NEMA 17 turning a 605 g arm passed 14 times over while `motor.accel` in the same report
  said it stalled, and with no `"loads"` nothing was checked at all. They now count the parts as drawn (the printed
  parts by their volume and the project's material, the bought parts, a motor among them, by their rules' mass), the
  declared masses and the task's `payload`, under gravity: down (`-z`) unless the assembly gives `"gravity"`. Both read
  one sum with `motor.accel` (`lib/carried.mjs`), so the three cannot disagree again.
- `motor.accel` now runs for every driven joint, with or without a `task` or a `"gravity"` key.
- `motor.accel` read only the motor's own joint, so through gears (a planetary to an arm, a pinion to a reel) it left
  out what the gears turn: the arm's weight, a declared torque and the arm's inertia. It now reads the motor's whole
  train, as `motor.torque` does: each mass's inertia once, at the nearest joint of the train, and its weight at every
  joint of the train it rides beyond, as `motor.torque` counts it. With no task it gives one finding a motor, named for
  the joint at the far end of its gears.
- `motor.accel` treated a slide (a lead screw or a belt) as a turn: its inertia came out thousands of times too big,
  its weight along the travel counted as nothing, and the result read in °/s². It now reflects the slide's mass
  through the lead's mm per radian (m (lead / 2π)², divided by the drive's efficiency, plus the rotor), holds the
  weight along the travel against the same lever, and gives the acceleration in mm/s². A 1.26 kg block on an 8 mm lead
  vertical screw read 757 °/s² on 31,561 kg mm²; it now reads 42,235 mm/s² on 11.8 kg mm² (2.0 of it the block).
  `task.accel` and `task.time` follow from it.
- A machine's link (`cad link`) carries the masses the motor checks count in its `task.loads` (the parts, the bought
  parts, the declared masses and the payload, each as a point on its item), not only the declared ones, so the torque
  chip on the machine's page agrees with `motor.torque`.
- For a slide, `motor.torque`'s `values.available` was the torque at the screw (N m) while `values.needed` was the force
  (N). Both are now in the joint's own unit, given as `values.unit` (`N m` or `N`); `values.shaft` is the torque at the
  motor's shaft.

### Changed

- A declared joint `torque` or `force` is added the way that makes the load worse, as a belt's push already was:
  a declared 12 N no longer cancels the weight of what a vertical slide lifts.
- `motor.accel` holds a joint's declared `torque` or `force` against its motor as well as the weight, as `motor.torque`
  does, so the acceleration it gives falls where loads are declared: the kit's `arm/arm` pen from 5898 to 5088 mm/s²
  on 12 V (`task.time` is unchanged, as the speed sets it).
- A mass declared at the task's tool is taken to be the task's `payload`, so the two are counted once (the larger).
- Where one motor drives more than one loaded joint (a gear on its own shaft, then the joint it turns), `motor.torque`
  names the joint that asks most of it, not the first in the train.
- Each motor finding says what it counted, as `counted: the parts' own 605 g, 10 g of payload, gravity down`, and in
  `values.counted` (`parts`, `payload` in kg, `declared`, `gravity`, `gravityGiven`).

The kit's own designs: `examples/bench` `arm/arm-upright` declared its links' masses by hand in `"loads"`; those are
taken out, as the parts now count themselves (the shoulder 2.58 times over, the elbow 8.18, from 2.22 and 6.88).
`arm/arm-z` passes 4.85 times over 3.2 N (from 6.32 over 2.45 N: the carriage's own 76 g now counts), and
`arm/arm-z-belt` now warns at 1.6 times (from 2.08). EXAMPLES.md chapter 13 gives the new figures.

Upgrading: motor margins fall for every arm, lid and leg whose parts weigh something, and some designs that passed now
warn or fail: give the joint more ratio, a stronger motor or a lighter link. Where a design declared the masses of its
own drawn links in `"loads"` (as the motor checks needed before), they are now counted twice: keep only what the
drawing leaves out. Slide accelerations change by orders of magnitude and now read in mm/s². A reader of `--json`
that converted a slide's `values.available` from N m reads it in N now. No printed size moves.
