---
title: Pads brought in from KiCad keep their shape at the fab
bump: patch
---

### Fixed

- A surface pad turned by other than a quarter turn (brought in by `fromKicad`, or copied by `clone`) now gets a solder
  paste opening: its outline drawn in towards its centre, as a plain pad's opening is. It used to get none, so an
  assembler would not paste it and the part would not be soldered.
- A square through-hole pad (KiCad's `rect` or `roundrect` with equal sides, which often marks pin 1) stays square. It
  used to be made round. A rectangular through-hole pad keeps its square corners too (it used to be drawn with round
  ends), and a `roundrect` one its own corners: pad data now carries them as `rect.corner`.
- `clone` no longer drops a slotted hole in a pad whose copper is as wide as it is long.

Upgrading: footprints already kept in a rule set are unchanged until imported again with `fromKicad`; import them
again to get square pads. A board made by `clone` changes at once, from the circuit already kept: its square pads are
square and its rectangular ones have their own corners, so check its clearances again. The copper of square and
rectangular pads changes on the board and in its fab files (no printed part moves); square-cornered pads need no KiCad
to plot beside a copper plane, so such a board may now be plotted without it. `fromKicad` now refuses a square
through-hole pad turned by other than a quarter turn, as it does any pad that isn't round: turn it in KiCad and turn
the part instead.
