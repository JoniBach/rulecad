---
title: A ledge half a millimetre wide is reported however the surface under it is cut into triangles
bump: patch
---

### Fixed

- `check()` leaves out an underside no wider than a print line anywhere (a step of a slope printed in layers), and it
  read that width at a few points spread over each triangle. On a long, thin triangle those points can all miss the
  widest place by most of a half-millimetre ledge's width: the stepped planets' 0.5 mm ledge read 0.417 mm on the
  lighter gear meshes of @rulecad/gears 0.7, was taken for a step, and went unreported, though it needs support. The
  width is now read to within 0.01 mm however the underside is cut, so the ledge warns on every mesh of it.
- `widest()` reads the widest circle to within 0.01 mm the same way. It read up to about a sixth of a triangle's side
  short before; now it can read a little wider than it did.

Upgrading: a design with a ledge just over a print line wide that used to pass may now warn `print.ledge` (or give a
bridge or mid-air finding for such an underside). The stepped planets of the kit's arm and leg examples warn again, as
they did before gears 0.7. Nothing printed moves.
