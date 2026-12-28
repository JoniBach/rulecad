---
title: ledges over walls in many pieces, and supports drawn too near
bump: minor
---
### Changed

- A ledge over a wall whose top edge is drawn in many pieces now warns (`print.ledge`). It passed as a bridge, or was
  given a shorter reach, where it tapered away at both ends, as a curved front over a straight wall does: a 1 mm ledge
  on a 40 mm wall warned with the edge in one piece and passed with it in 24. The reach is now the same however the wall
  and the ledge are cut.
- An underside counts as held on both sides only where a straight line no longer than the printer's `bridge` runs from
  one support to another across it, or in the corner of two walls (below). So a shallow lip held only at two far ends
  now warns as a ledge, and a small half-moon roof or a strap to a round post, which could be called ledges, are
  bridges. A strap to a round post now warns when its sides run further than `bridge`, though its middle does not: 4 mm
  wide, to a 4 mm post 4 mm off, its sides are 6 mm long.
- A shelf across the corner of two walls, its long edge free, warned as a ledge. It is now a bridge when that edge is
  no longer than `bridge`, and still a ledge when it is longer: with a `bridge` of 5 mm and a square corner, 3.5 mm
  along each wall passes and 4 mm warns.
- A support drawn nearer than half a `support_gap` under a part now warns: the two print joined. It passed as a
  breakaway support to snip off. The warning gives the gap drawn; it is `print.breakaway` for a support that is a part
  of its own or built into the part, and `print.pieces` for a separate piece of the part's mesh, which was called loose.
  Between two parts printed together, neither of them a support, it is a note.
- The breakaway tick gives the gap drawn (`values.drawn`, least and most) as well as the printer's, and its words have
  changed to say which is which.

Upgrading: a design that was all ticks can gain a warning. No printed size moves. Slant a ledge's underside in at 45° or
support it; draw a support the full `support_gap` under the part, or join the two into one solid if they should be one.
