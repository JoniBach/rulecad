---
title: The motor and belt checks count every mass once, and say when a motor's rotor figure is missing
bump: patch
---

### Fixed

- `motor.accel` took a motor whose rule set gives no rotor inertia (the N20, the NEMA 14, the 28BYJ-48, the SG90 and
  the MG90S today) to have none, so it could give an absurd acceleration: billions of degrees a second squared for an
  N20 turning a light reel. It now warns, naming the motor and the missing `rotor_inertia`, and gives the acceleration
  only as a ceiling (`values.atMost`; `values.alpha` is null), as the rotor would only add to what it turns, and no
  figure at all where the load is under 1 g cm² at the motor's shaft. `task.time` is left out while a motor of the
  task's joints has no rotor figure, rather than planned on a ceiling.
- A belt guide's carried mass added both a mass declared at the tool and the task's payload, where the motor checks
  take them as one mass, counted once (the larger). The belt now reads the same masses the motor checks read, so its
  push (`belt.tension`, the belt's stretch, the load on the joint) no longer counts the payload twice.
- With one motor turning joints in series (a shoulder and, through the same train, the elbow on it), `motor.accel`
  counted a mass beyond both only about the nearer joint. It now counts each mass by how fast it moves round every
  joint of the train it is beyond, so a forearm swings round the shoulder too; a planet's orbit round its sun in a
  planetary is counted the same way.

For someone upgrading: a design driven by one of those motors now has a `motor.accel` warning where it had an
information line; give the motor's rotor inertia (g cm², from its data sheet) to get a figure back. A design with a
mass declared at the tool and a task payload carries less on its belt than before. Acceleration figures through a
planetary move by a few per cent: in `examples/bench`, `arm/arm`'s shoulder from 4314 to 4247 °/s², its elbow from
13808 to 13212 °/s² and the tool's limit from 4671 to 4599 mm/s² (the move time stays 5.24 s); `arm/arm-upright`'s
shoulder from 3351 to 3315 °/s² and its elbow from 9255 to 8968 °/s²; `benchmarks/shoulder-pip-drive` from 16430 to
16135 °/s². `arm/arm-z`, `arm/arm-z-belt`, `arm/gripper-check`, `arm/jaws-check` and `benchmarks/servo-test` now warn
in `motor.accel`, as do the worked examples' `home/driven` (a 28BYJ-48) and `home/winder-driven` (an N20). No printed size moves.
