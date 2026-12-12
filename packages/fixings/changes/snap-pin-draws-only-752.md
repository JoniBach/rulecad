---
title: snapPin says that it only draws, and where its check is
bump: patch
---

### Fixed

- `snapPin` draws a snap pin from plain figures and checks nothing: a pin whose halves would bend past what the
  plastic takes is drawn all the same. Its description and the README now say so, and point to `snapPinModel` (the
  halves' strain at the barb) and `pinModel` by name (held to `fixings.snap_pin_brief`, finding `pin.strain`) for the
  check. In a rulecad design, `cad check` now runs that check on each snap pin drawn through `v.fixings` or
  `v.flexures`.

For someone upgrading: nothing changes in what the package draws or works out. No printed size moves.
