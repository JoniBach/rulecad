---
title: printable(model, printer), with the width carried in the model
bump: minor
---

### Changed

- `printable(model, printer)` is called as every library's `printable` is (#490): the width it counts in layers is
  the model's own. `gearModel`, `internalModel` and `rackModel` carry a `width` when given one (the same parameters
  `spur`, `internal` and `rack` take), and `wormModel` carries a worm's `length`. A width or length that is not a size
  above 0 is refused by the model, by name.

Upgrading: `printable(model, printer, width)` still works for one more release and gives the same findings; give the
width to the model instead (`printable(gearModel({ module, teeth, width }), printer)`). A model made with no width
counts no layers, as before. No printed size moves.
