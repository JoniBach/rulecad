---
title: seating() holds the pressure under a head to half the strength of what it sits on, as cad's seat check does
bump: patch
---

### Fixed

- `seating()` passed a head as within up to the full strength of what it sits on, with no margin, though a strength
  is an estimate and a torque's clamp scatters by a quarter to a third, so it told a caller a head was fine at twice
  the pressure cad's seat check warns about. It now holds the pressure to `fixings.load_margin`, as cad does: at or
  under half the strength it passes, between half and all of it it warns (naming the most to tighten to, half what
  the seat takes bare, and the washer where that brings it under half), and over all of it it fails, even where the
  washer would bring it within (it used to warn: the bare head crushes the part as it is done up). `within`, and the
  washer's `within`, now mean at or under half the strength.
- Upgrading: `limit` and `most` do not move: they are still the full strength and what the seat takes at it, and a
  caller that tightens to `most` divides it by `fixings.load_margin` itself. A seat that used to pass at more than
  half its strength now warns, and one over its strength that a washer would have brought within now fails. The
  torques frames and cad name for a seat do not move, and no printed size moves.
