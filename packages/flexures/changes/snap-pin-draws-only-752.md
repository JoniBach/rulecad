---
title: The README says snapPin only draws, and where its check is
bump: patch
---

### Fixed

- `snapPin`, passed on unchanged from `@rulecad/fixings`, draws a snap pin and checks nothing. The README now says so
  and points to `snapPinModel` (or fixings' `pinModel` by name) for the halves' strain. In a rulecad design, `cad
  check` now holds each pin drawn with `v.flexures.snapPin` to the same limit as a pin named in a fit.

For someone upgrading: nothing changes in what the package draws or works out. No printed size moves.
