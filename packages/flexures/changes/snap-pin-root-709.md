---
title: snapPin, passed on from fixings, draws a solid root
bump: patch
---

### Changed

- `snapPin`, `snapSocket` and `snapPinModel` are still @rulecad/fixings' own, passed on here, and they change with
  it: a snap pin's slot now ends 1 mm above its foot unless `slot` is given, so solid plastic joins its halves, and
  a `slot` that would run into the foot is refused. **Printed sizes move** for a pin drawn without a `slot`: the
  split is shorter (7.8 mm from the tip on a 4 mm pin with a 6 mm shaft, not 12 mm); the outside is the same.
  `snapPinModel` needs the shaft's `length` or the `slot`. See fixings' note for the strain the halves are held to.
