---
title: driver Vref ceilings and current measures, corrected motor figures
bump: patch
---
### Added

- `a4988`, `drv8825` and `tmc2209` give `vref_max`, the most their reference pin takes (4 V, 3.5 V and 2.5 V, from the
  Allegro and TI datasheets and FYSETC's page), and `current_measure`, whether their trimmer and current limits are the
  peak (`a4988`, `drv8825`) or the RMS (`tmc2209`). The vocabulary names both, and `pull_in_rate`.
- `bldc2204` gives `resistance`, 10 ohm between two leads: an estimate, as no maker publishes it. Measure yours.
- `28byj48` gives `pull_in_rate`, the 120 Hz its pull-in torque is measured at.

### Fixed

- The `nema17` variant `17HS4401` takes its maker's figures, from MotionKing's catalogue: 1.7 A, 1.5 ohm and 2.8 mH,
  where it said 1.5 A, 1.8 ohm and 4.2 mH from a seller's page that is gone. The 17HS19-2004S1 figures were read again
  against StepperOnline's drawing A0842 and stand; their `checked` dates move to 2026-12-01.

For someone upgrading: a design with a 17HS4401 has a higher corner speed and draws a little more power. No printed
size moves.
