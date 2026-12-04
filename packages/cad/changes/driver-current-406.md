---
title: a stepper's current is set on its driver as the peak per coil
bump: patch
---
### Fixed

- The driver check passes a stepper's current (its own `current`, else the motor's rated current per phase) to
  `@rulecad/motors` as the peak per coil, as Pololu advises. A TMC2209's trimmer used to be set for that figure as
  RMS, 41% more coil current than an A4988 or a DRV8825 given the same motor; its trimmer voltage now falls by a
  factor of about 1.41, and the check says the RMS beside the peak. A setting past the 2.5 V a TMC2209's trimmer pin
  takes now fails.
- A geared stepper given no speed (the 28BYJ-48) works at the 120 steps a second its pull-in torque is measured at,
  1.76 rpm, where it used to work at the 600 a second it only starts at unloaded; `@rulecad/motors` now lets its torque
  fall past the measured rate, so the torque margins stay as they were and the speeds and times it reports are a fifth
  of what they were (EXAMPLES.md's wrist Z: 0.23 mm/s, where it said 1.17).
- EXAMPLES.md's leg (chapter 14) gives the 17HS4401's torque from its maker's 1.7 A: 1.484 N m through 38:1 at 0.5 A,
  2.4 times at the knee and 7.5 at the hip (it said 1.682 N m, 2.8 and 8.5).

For someone upgrading: the trimmer voltage `cad check` gives for a TMC2209 changes; a brushless motor's margins fall at
speed (from `@rulecad/motors`). No printed size moves.
