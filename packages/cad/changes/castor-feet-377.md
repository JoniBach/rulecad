---
title: generated frames on castors build, with the castors' bolts on the list
bump: minor
---
### Fixed

- A generated frame with `"feet": "castor"` stopped every build with "holes is the castor's hole spacing ... (got
  nothing)". `"feet"` now takes `{ "kind": "castor", "holes": [100, 40], "thread": "M6" }` (and `"top"`, the castor's
  top plate's thickness), which the castor plates are drawn from; `"castor"` alone is refused, naming holes and thread.

### Added

- A castor plate's four bolts, their nuts and the washers their seat on the plastic needs go on `cad list`, and its
  `fitting.seat` finding gives the torque to tighten them to. Every printed end part's screw into its beam has a
  `fitting.torque` finding too.
- A castor plate item's `fitting` takes `"top"`, the castor's top plate's thickness, as the generated frame writes it
  out (`cad frame --expand`), so `cad set` and `cad add` accept the expanded assembly.

For someone upgrading: no printed size moves on a frame without castors; a generated frame on castors now builds,
with thicker plates for a rectangular castor than a hand-placed castor plate had before.
