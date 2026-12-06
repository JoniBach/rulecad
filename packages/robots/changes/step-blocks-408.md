---
title: Step blocks warn of coarse steps, refuse a bad maxRate and hold every axis to a rate
bump: minor
---

### Added

- `stepBlocks` warns (`steps.resolution`) when whole steps can put the tool further off the line than half the plan's
  tolerance: half a step times the length of each axis's Jacobian column, added up over the axes, at every pen-down
  pose. The warning gives the worst error in mm and each axis's share. An arm at 0.5 steps per degree drawing a 35 mm
  circle at 0.1 mm used to pass with no finding, nearly 3 mm out.
- An axis with no `maxRate` is held to 8000 steps/s, the example streamers' limit, and the info finding `steps.maxRate`
  names the axes that took it. Pen-up travel was timed by tool speed alone, so a joint move that barely moved the tool
  could ask for 17,600 steps/s, which the streamer refuses.

### Changed

- A `maxRate` that is not a number above 0 (0, a string, a negative) is refused with `steps.axes`, naming the axis, as
  `gaitBlocks` already did. Before, 0 and a string removed the cap and a negative slowed every move.

For someone upgrading: a machine with a mistyped `maxRate` now throws; a coarse direct-drive arm gets a new warning;
with no `maxRate` some moves take longer. `cad plot` always gives each axis its motor's rate, so its files change only
where a step is too coarse for the drawing (a new warning). No printed size moves.
