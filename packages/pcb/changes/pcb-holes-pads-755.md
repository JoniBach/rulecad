---
title: A cloned part turned by any angle keeps its through-hole pads' shape and turn
bump: patch
---

### Fixed

- `clone` (and so `cad clone`): a through-hole pad on a part turned by other than a quarter turn (a connector at 45°)
  was drawn square to the board, as if the part were not turned, and a square one was drawn as a round ring; a hole
  set off its pad's centre stayed where the unturned part had it. The copper sent to the fab stood crooked to its pin's
  slot and to the pads beside it, and could come closer to them than the source board allows. Such a pad is now made
  as the source has it: its oval, rectangular or square copper turned with the part, its slot turned along the same
  angle, a hole off its centre turned with it. The design checks, the fab files (Gerber, drill and KiCad's), the 3D
  view and the clearance checks all read the turned copper.
- KiCad's files for a board: a hole set off its pad's centre, in a pad turned on its part or on a part turned a
  quarter, was put off by the turn between them (KiCad reads the offset in the pad's own frame). It is now written in
  the pad's frame, so KiCad's check and its fab files drill it where the design has it.
- A pad description may give `rect.turn` (degrees, counter-clockwise): the pad turned on its part, its hole and slot
  with it (its `w`, `h`, `offset` and `slot` as they are before the turn).

Upgrading: a cloned board with a through-hole part turned by other than a quarter turn changes copper. Its turned
pads now stand as the source has them, so their size and place on the board move (a square pad is square again, not
a ring); clone it again or rebuild it, and run `cad check`. Boards with no such parts are unchanged, apart from an
off-centre hole on a part turned a quarter, whose KiCad files now drill it in the right place.
