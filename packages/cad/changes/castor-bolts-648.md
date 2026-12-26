---
title: a castor's bolts are checked as every other screw is
bump: minor
---
### Added

- A generated frame on castors has each castor's top plate as an item under its castor plate (`foot-z1-castor`) and a
  `fasten` of its four bolts, so `cad check` gives `fasten.length`, `fasten.stack`, `fasten.access` and the rest for each
  castor bolt, and one too short for its nut fails. Before, nothing checked them: they were only listed.
- A `castor-plate` fitting takes `"part": "castor"`, the bought castor's top plate (from the `holes`, `thread` and `top`
  the plate is given), and its anchors `c1` to `c4` are its bolts', to write the same fasten by hand. The castor is a
  stand-in as wide as the printed plate, with no wheel; it is never printed.

### Changed

- `cad list` counts a castor's bolts, nuts and washers under the fasten that places them, not again as the plate's
  hardware, wherever the fasten says they are and in a component too. The counts are the same. `cad order` has a step for each castor.

Upgrading: a frame written out earlier with `cad frame --expand` keeps its castor plates as they were, their bolts listed
and not checked; add the castor and its fasten (docs/frames.md) to have them checked. An assembly on a generated castor
frame that has an item of its own named `foot-z1-castor`, or the like, has to rename it. No printed size moves.
