---
title: Motor, load and power checks name the figures they rest on; one lead-screw formula; panel clips take nuts that load
bump: patch
---

### Fixed

- A lead screw's efficiency is now worked out as the t8-screw rule set works it out, tan(a) / tan(a + atan(f / cos 15°))
  with a the lead angle at the pitch diameter, in place of a formula at the outside diameter with no flank angle. A T8
  at the set's friction of 0.15 now passes 66.1%, 52.4% and 36.4% at leads of 8, 4 and 2 mm (it was 64.7%, 50.3% and
  34.2%). A screw guide hands the screw's pitch diameter and flank on from its set (`@rulecad/frames` `rodsLayout`). A
  hand-written `leadscrew` may give `pitch_diameter` and `flank`; with none, a T8's are taken (1 mm under the diameter,
  15°), and with no `friction` the set's 0.15 in place of 0.2.
- A panel's clips with no `"nut"` take the first slot nut that goes in through the slot's opening, of the clip's own
  thread (drop-in, then roll-in, hammer, t-bolt), in place of a slide-in nut. A bay's beams are shut at both ends by the
  beams across them, so the README's panel on any closed bay failed `frame.nut` for every clip and `assembly.order`,
  and `cad kit` refused to write the kit. The README's and AGENTS.md's panel example now shows `"nut"`.

### Changed

- The working figures of the motor, load, power and machine checks are in tables of their own, each with its rule, kind,
  source and the date it was checked, as the fasten checks' FASTEN is: `MOTOR_CHECK` (lib/motors.mjs: the torque margin
  of 2, a shaft's 0.05 mm off its axis, a lead screw's friction, flank, diameter and pitch where the drive gives none, a
  belt's 0.95, the mount's margin of 2 and its 0.2 mm fit, the 25 °C room, a shaft bore's slack and tightness and the
  grip a part wants on it), `LOAD_CHECK` (lib/loads.mjs: the planned 0.7 of the motors' acceleration, the 500 mm/s² and
  50 mm/s `cad machine` and `cad plot` take where the task gives none, a joint's bearings' or clips' margin of 2) and
  `POWER_CHECK` (lib/power.mjs: a servo's 0.7 A, 0.2 duty and 5 V, a board's 0.1 A at 5 V, the supply's margin of
  1.25). A finding that rests on one names it in its refs, `figures: ["MOTOR_CHECK.margin"]` (motor.axis, motor.torque,
  motor.holds, motor.mount, motor.heat, motor.accel, shaft.bore, shaft.grip, joint.moment, task.time, power.supply,
  plot.time), and `cad machine`'s description says where its acceleration came from (`task._why.accel`). No figure's
  value changes.
- Upgrading: a motor driving a slide through a lead screw gives about 2 points more efficiency at the same friction, so
  `motor.torque`'s force and margin rise a little (the bench's T8 Z axis: 15.5 N, 4.86 times over, is now 15.9 N, 4.98
  times), and a motor stalled against a stop pushes as much harder on the frame (`frame.solve`). A hand-written
  `leadscrew` with no `friction` now reads 0.15, not 0.2: a 4 mm lead T8 no longer holds with the power off on the screw
  alone (the set says it back-drives), so `motor.holds` may now warn where it passed. Give `"friction"` to keep a figure
  of your own. A panel clip with no `"nut"` on a 2020 now takes an M5 roll-in nut (`cad list` shows
  slot-nut-6-misumi-m5-roll-in in place of the slide-in), and its printed tongue keys 1.1 mm into the slot in place of
  1 mm, as the roll-in's tongue is lower: that printed size moves by 0.1 mm. The panel's own size does not move.
- Tests whose expected figures moved with the lead-screw formula: test/guides.test.mjs (the chapter's Z, 15.9 N),
  test/frame-checks.test.mjs and test/printed-beams.test.mjs (a NEMA 17 stalled through an 8 mm lead screw: 273.1 N,
  was 266.4 N), test/motor-loads.test.mjs (a hand-written screw's efficiency), and test/fittings.test.mjs (a clip's
  tongue and its nuts on the list). EXAMPLES.md's Z axis chapter says 15.9 N at about 59%, 4.98 times over.
