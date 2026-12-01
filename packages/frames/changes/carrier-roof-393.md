---
title: nut carriers' slots take fixings' roof with a margin
bump: patch
---
### Changed

- A printed nut carrier's slot (`carrierModel`, `carrier`) is `@rulecad/fixings`' `nutTrap`, whose roof now rises at
  45° to a flat 0.8 of the printer's bridge wide (4 mm on the X1C), where it rose to the whole bridge. Where the carrier
  has no room for that higher roof (an M5 nut in an 8 mm slot), the roof is drawn to the whole bridge as before, and its
  `nutTrap.printable` finding says little margin is left.

For someone upgrading: a printed size moves. The plastic over a carrier's nut is thinner by the higher roof, so what it
holds drops: an M3 nut in MISUMI's 6 mm slot about 579 N where it was 794 N (0.37 g where it was 0.39), an M4 in
Rexroth's 8 mm slot 1529 N where it was 1802 N, an MGN7's M2 strip 905 N a nut where it was 936 N. Each is still well
over twice the load the carrier is sized for; an M5 nut in an 8 mm slot is unchanged.
