---
title: driver current as peak or RMS, brushless torque at speed, checked motor figures
bump: minor
---
### Added

- `setting(driver, current)` takes the current as `{ peak }` or `{ rms }`, and returns `peak`, `rms` and `current` (in
  the driver's own measure) beside `vref`. `driver()` returns `measure` (`peak` or `rms`), `peak` (the most peak current
  per coil) and `vrefMax` (the most the reference pin takes).

### Changed

- A bare number to `setting()` is the peak current per coil on every driver, as it always was on an A4988 and a
  DRV8825. On a TMC2209 it used to be read as RMS, so the same call drove 41% more coil current there: for the same
  number a TMC2209's trimmer voltage now falls by a factor of about 1.41 (2 A gave 2.817 V, and now gives 1.992 V).
  To keep an RMS figure, pass `{ rms: 2 }`.
- The heat limits (`current_bare`, `current_cooled`) are read in each driver's own measure: RMS on a TMC2209, peak on
  the others.
- `setting()` fails with `motor.driver` when the trimmer voltage would pass what the driver's reference pin takes
  (4 V on an A4988, 3.5 V on a DRV8825, 2.5 V on a TMC2209), and when a TMC2209's peak passes its 2.8 A.
- `performance()` of a brushless motor follows T = Kt (V − n / Kv) / R, capped at Kt times its rated current, so the
  torque falls to nothing at its no-load speed where it used to stay flat right up to it. A motor with no winding
  resistance falls in a straight line to nothing at Kv times V, and `how` and `rests` say it is an estimate.
- `performance()` of the 28BYJ-48 holds its pull-in torque to the 120 Hz it is measured at, then lets it fall in a
  straight line to nothing at 600 Hz, the fastest it starts unloaded; past 120 Hz `rests` includes `estimate`.

### Fixed

- `motorModel(name, change)` refuses a changed figure that is not a number above 0 where the rule has a unit (a length
  may be 0: a part that is not there), not a whole number where it is a count, or not a word the rule takes (a body
  shape, a mount pattern, a thread), naming the figure and the value. Negative, NaN and text figures used to go
  through to `performance()` and come out as nonsense torques.

For someone upgrading: brushless motor margins fall at speed and some may now fail; a 28BYJ-48 run above about 1.8 rpm
is credited with less torque; TMC2209 Vref values for the same call change; a bad changed figure now throws. No printed
size moves.
