# Assemblies: motors, gaits and drives

Part of [the `cad` reference](../README.md): motors on joints, what they must lift and how fast, and the animations of
a gait or a drive.

<!-- contents -->
**Contents**

- [Motors](#motors)
- [Gaits and drives, played](#gaits-and-drives-played)
<!-- /contents -->

## Motors

An item can be a motor instead of a printed object: `{ "id": "drive", "motor": { "model": "nema17", "drives": "elbow"
}, "at": […], "rotate": […] }`. It comes from `@rulecad/motors`, is bought and not printed (a reference, in the
assembly but never on a plate), and its anchors (`shaft`, `tip`, `face`, `horn`, `hole1` …) work in joints like any
other.

`set` changes a figure (`{ "holding_torque": { "value": 0.5, "kind": "measured", "source": "…" } }`), `speed` is the
motor's speed (rpm), `margin` how many times over the torque must be (2 by default), `duty` the share of the time it
runs. Each is a number or an expression in the assembly's names, and each is held to its range when the assembly is
read: `speed`, `margin`, `current` and `deflection` above 0, `duty` above 0 and up to 1, a lead screw's `lead` and
`diameter` and a belt's `teeth` and `pitch` above 0.

One out of range is refused by its file and field (a figure as written fails the `schema` check), rather than worked
into a nonsense finding.

- `"drives"`: the joint it turns, a revolute. The viewer's slider moves in a stepper's steps; a servo brings its
  range. Whatever follows that joint through a `mesh` or a `planetary` moves with it. `motor.axis` fails if its shaft
  isn't on the joint's axis.
- What a motor lifts is counted for you: the weight of every part it moves, as drawn (each part by its
  volume and its own material, else the project's, the bought parts, a motor among them, by the mass their rules give), under
  gravity, which is down (`-z`) unless `"gravity": [0, -1, 0]` says otherwise (a direction: all three naught is
  refused), and the task's `payload` at its tool.

  `"loads"` at the top of the assembly add what is not drawn: `{ "mass": 0.2, "at": "forearm.tip" }` (kg, a mass
  carried at an anchor, whose torque at each joint comes from where the pose puts it),
  `{ "joint": "elbow", "torque": 0.5 }` (N m) or `{ "joint": "slide", "force": 12 }` (N), each torque or force added
  the way that makes it worse.

  Declare only what the drawing leaves out (the payload, a cable's drag): a mass declared for a part that is drawn is
  counted twice. A mass declared at the task's tool is taken to be its payload, so the two are counted once. The check
  runs the motor through its range and reports the worst, and each motor finding says what it counted
  (`counted: the parts' own 605 g, 10 g of payload, gravity down`, and `values.counted`).
- A compound planetary is a `planetary` with `"output": { "ring", "planet", "teeth" }`: a second ring on the planets'
  second step, following them in phase.
- The working figures these checks rest on where no rule set gives one (the torque margin of 2, a belt's 0.95, a lead
  screw's friction and flank, the mount's margin, a servo's 0.7 A, 0.7 of the motors' acceleration for a task's plan)
  are in three tables, each figure with its rule, kind, source and date, as `FASTEN` is for the fasten checks:
  `MOTOR_CHECK` (lib/motors.mjs), `LOAD_CHECK` (lib/loads.mjs) and `POWER_CHECK` (lib/power.mjs).

  A finding that rests on one names it in its refs (`--json`: `"figures": ["MOTOR_CHECK.margin"]`); give the drive its
  own figure (its `margin`, its leadscrew's `friction`, a servo's `duty`) to replace it.
- `motor.torque`: what reaches the joint through the gears, against the load: a fail under 1 times, a warning under
  the margin. It says what its figures rest on. Its `values.available` and `values.needed` are in the joint's own
  unit, `values.unit`: N m about a revolute, N along a slide (a lead screw's or a belt's force); `values.shaft` is the
  torque at the motor's shaft.
- `motor.accel`: how fast the motor can speed up what it moves, from the same weight: the inertia of the parts and the
  payload reflected to the motor's shaft through the gears (divided by the ratio squared and the train's efficiency),
  plus the rotor's, against the torque left once the weight and the declared torques and forces are held. A revolute's
  is in °/s²; a slide's in mm/s², its mass through the lead's mm per radian (m (lead / 2π)², the usual motion-sizing
  figure), with gravity along the travel.

  It fails when the load leaves no torque at all (the joint stalls). Where one motor turns joints in series (a
  shoulder and, through the same train, the elbow on it), a mass beyond both is counted by how fast it moves round
  both, so a forearm swings round the shoulder as well as the elbow; a planet's orbit round its sun counts the same
  way.

  A motor whose rule set gives no `rotor_inertia` is a warning that names the motor and the figure: the acceleration
  is given as a ceiling (`values.atMost`, with `values.alpha` null), as the rotor would only add to what it turns, and
  not at all where the load is under 1 g cm² at the shaft, as the rotor may then be most of it.

  A task's `task.time` reads it, and is left out while a motor's rotor is unknown: it plans the task's moves at 0.7 of
  the worst acceleration the motors give at the tool (`values.accel`; the task's own `accel` where it gives one), and
  `cad machine` writes that same figure into the machine description, worked out there too, so it does not depend on a
  check having run. `cad machine` refuses an assembly whose motors stall, naming the joints.

  `motor.speed`: how fast it moves and how long its range takes. Stages pass on `stageEfficiency` of the power (0.95 a
  mesh, an estimate).
- A stepper's torque at speed is worked out at its driver's supply: the volts of the assembly's bought supply item
  (`supply-12v`, `supply-24v`), or 24 V where it has none. A stepper's torque is flat to its corner speed, 60 V / (2 L
  I × full steps a turn), and falls as one over the speed past it, so a 17HS4401 at 300 rpm gives 0.269 N m at full
  current on 12 V against 0.283 on 24 V. `motor.torque` says the volts and the rpm it read (`values.supply`,
  `values.rpm`).
- `"have": true` on a motor or bought item marks it as in hand: `cad list` lists it under `Bought, in hand`, apart
  from what is to buy (and leaves it out of the bought cost), the kit's `buy.csv` gives it the kind `in hand`, and its
  build page a table of its own. A printed item is refused.
- `motor.holds`: with the power on (holding torque, or stall torque) and off (detent torque, a built-in gearbox's
  friction, a worm that locks, gears under 50% efficient, or `"brake": "a ratchet and pawl"` on the joint). Dropping
  with the power off is a warning: it may be what you want.
- `motor.mount`: the part a motor is fastened to (a `fasten` into the motor, or a fit that `fastens`), read as drawn:
  how thick it is at the screw holes against the screws' size, the screws' engagement in the motor's tapped holes (the
  screws as bought: their length past the plate, held to the motor's `mount_hole_depth`, at least one diameter,
  `engagement.steel`, or it fails; a motor item's `"screw"` may name a whole screw, `"M3x8 cap"`, to check that one),
  and the screws' bearing on the plastic under the motor's full torque.

  Its screws are counted in `cad list` and `cad order` (at the length sold that stays in the motor's thread, with the
  tool that turns them: a hex key in a cap screw, a socket or spanner on a hexagon head, `"M3x8 hex"`). Then the whole
  part bent, by FE on the part as drawn (cubes, two across the plate at the screws): the motor's weight at its centre,
  along `gravity` in the pose it's checked in, and its full torque (the larger of its working and holding torque),
  both carried into the plate where the screws clamp it.

  The part is held at the joint that carries it, if one does; else where it meets the printed parts it's fastened to
  that sit below it; failing both, on its lowest face.

  It reports how far the shaft's tip moves (against the driven joint's seat, where that is on the same part, since the
  two move together), against the printer's `fit` clearance (or the motor's `"deflection"` in mm), and the peak stress
  against the plate's own `strength`; under 2 times either fails, and says what fixes it: the plate thickness that
  would do (bending goes with its cube), ribs, or how much stiffer a material would have to be.

  Cells this coarse read a plate 10 to 20% stiff, and the stress is read at the plate's surface (`@rulecad/fea`'s
  surface stress), about 5% low on two cells across; it's an estimate, said as one. Kept in `.cache/mount`.
- `fea.slow` (a note, at info): the FE of a motor's mount, a joint's printed clips (`joint.moment`) or a link
  (`link.deflection`) took the slow way. `@rulecad/fea` keeps most parts quick whatever their count of cells,
  but one so long and thin that solving it directly is its quickest way still takes seconds or more when it has very
  many cells (a strip 1 × 15 × 1,900 cells).

  The note names the part, the grid the solver stopped at, and what sets the cells: the joint support's `"cell"` for
  clips, `"linkCell"` for a link.
- `motor.heat`: the motor's case against the softening point of the material the mount prints in. Too hot says the
  current to set the driver to; the motor item's `current` set to it is read (the maker's rise at rated current,
  scaled by the current squared, as the heat is), so the check then passes.
- A `"shaft": true` fit (or `"press"`) between a motor and what it drives reads the bore from the part as drawn: that
  it's on the shaft (`shaft.seat`), that its flat is there (`shaft.flat`; the shaft turns to meet it, so where the
  flat faces doesn't matter), how much of the flat it grips (`shaft.grip`), and, pressed on, the hoop stress in the
  hub (`shaft.hoop`). A hub drawn as several bodies is read as one, and a springy tongue in the bore is left out.

  `"slide"` holds the bore to a slide fit as printed (`shaft.slide`): the drawn gap less half the `hole_comp` of the
  printer the project names must leave the shaft clear, as a part printed in place needs, since it can't be pressed on.
- `cad preview --check` of an assembly with a motor writes `<assembly>-check.png`: the same six views, with a label at
  each joint the motor's torque passes through (what reaches it, and at the loaded joint the margin and whether it
  holds unpowered). The rest view never carries them.
- `cad preview` of an assembly with a motor draws each one at work beside the picture, as SVG:
  `<assembly>-<motor>-curve.svg`, its torque against speed at the output with the load and the working speed marked,
  and `<assembly>-<motor>-train.svg`, the torque from its shaft through each stage to the joint with the load, against
  what the load needs there, and whether it holds with the power on and off. The numbers are the check's.

## Gaits and drives, played

An assembly with a `gait` ([EXAMPLES](../EXAMPLES.md) chapter 14) plays too: `cad animate <project>/<assembly>` writes the cycle as an
animated SVG in `.preview/` (a side view of the legs and a plan of the feet and what they stand on) and its data as
JSON. The model page plays the same cycle in its Motion panel.

`cad machine <project>/<assembly>` on such an assembly describes it as a legged machine, an axis for each motor's
shaft in the order its controller's slots are wired, and `cad plot <project>/<assembly>` with no drawing writes the
gait as a step file for the streamer: `--cycles` of it (3) from a pose (`--pose`, by default the one shown) and back,
every axis in each block, slowed where a motor cannot keep to the gait's period (`--period` to set it) and where a
joint turns back, with a picture of each axis through the run in `.preview/`.

A motor wired to a slot out of the streamer's order (X, Y, Z on a CNC shield; S0 to S7 on a Mega 2560) fails by name.
The machine's `controller` is the bought board the streamer runs on: a `cnc-shield-v3` (an Uno, three axes, and the
default) or an `arduino-mega-2560` (eight axes, the quadruped's). A motor on a driver of its own reaches its slot
through its wire to the driver's breakout and the breakout's signal wire on to the Mega.

An assembly with a motor, or with gears that follow a joint, plays its drive: `cad animate <project>/<assembly>`
writes `<assembly>-drive.svg`, the gears cut across their shafts through their teeth (up to three cuts side by side, a
compound planetary's two rings each in its own), each part turning and moving as it does, the part with the load
picked out.

It turns the drive until the slowest part has moved about 60° (one to six turns; `--turns n` to choose). Each part's
outline is drawn once and moved, so a gearbox stays a few hundred kilobytes.
