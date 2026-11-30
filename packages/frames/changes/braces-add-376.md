---
title: braces add to a frame's joins
bump: patch
---
### Fixed

- `braces` on a generated frame replaced the join asked for at each corner of the sides named with a printed corner
  bracket, so a braced side was held by the brackets alone and racked far more than the same side unbraced (the
  default box braced on all four sides: 5.34 N/mm, against 65 N/mm plain). The join asked for now stays at every
  corner, with its screw and its drilling, and the bracket is added beside it as a second join at the same corner:
  the braced box racks 68 N/mm. A printed gusset keeps its plate on a braced corner too.
- Where the join is a printed bracket already, a brace draws that bracket braced (a web across its inside corner)
  instead of putting a second bracket in its place. A bracket join that is bought, or not chosen yet, is refused with
  braces, by name: its own bracket stands where the brace's would.
- `frameModel(...).braced` counts the corners a brace stiffens.

For someone upgrading: a braced frame gains the asked join's screws, nuts and drilled holes at each braced corner,
so its shopping list and drilling sheet grow. No printed size or cut length moves (the bottom ring was already
lifted by the join asked for). A design with `join: 'bracket'` (not printed) and braces is refused: give
`{ kind: 'bracket', fitting: 'printed' }`, or leave braces out.
