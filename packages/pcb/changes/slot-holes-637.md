---
title: A slotted hole is checked by its narrow side and drawn as a slot in 3D
bump: patch
---

### Fixed

- A slotted hole (a long, narrow drilled hole, as a USB-C socket's legs need) is checked against the fab's smallest
  drill by its narrow side. It used to be taken by its size along x, so a slot 4 mm long and 0.1 mm wide lying along x
  passed as a 4 mm hole. A board with such a slot now fails the check, which says how narrow the hole is; KiCad's
  project settings take the board's smallest hole the same way.
- The 3D board cuts a slot as a slot (two half circles joined by a band) of its length and width, and a rectangular
  hole as a rectangle. A slot used to be cut as a round hole as wide as its size along x. Only the 3D view of the board
  changes: no printed size moves, and the fab files are as before.

Upgrading: a board whose slots are narrower than the fab drills now fails; widen the slot's narrow side to the fab's
least (JLCPCB: 0.15 mm, or 0.5 mm for an unplated slot). The 3D board now also turns a slot or rectangular hole by its
`hole_ccw_rotation`, as the edge check already did.
