---
title: one KiCad footprint reads as it does on a whole board
bump: minor
---

### Fixed

- **`fromKicad` gives a footprint the pads and holes that `fromKicadPcb` and `clone` give it on a board.** Both now go
  through the same code (#1124). A footprint read on its own came out wrong, without a word, in these ways:
  - A surface pad whose copper KiCad sets off its place (`(drill (offset x y))`) was laid at the place, not at the
    copper.
  - An unplated slot was a round hole as wide as the slot's first size, so a longer peg did not go in. It is now a round
    hole as wide as the slot is long, with the slot's own sizes in `slot`, as on a board.
  - A round surface pad was made square, and an oval or rounded one had square corners, unless it was turned by other
    than a quarter turn.
  - KiCad's own corner radius (`roundrect_rratio`) was not read where KiCad writes it, after the pad's layers. A quarter
    of the shorter side was taken.
  - A footprint cut out of a board's file kept the turn it had there in each pad, and one on the back was mirrored. One
    cut from the back now comes out turned half a turn from the library's, as `fromKicadPcb` gives it.
- `clone` keeps the corners of a rounded or oval surface pad, and a round one round, where the pad or its part is turned
  by other than a quarter turn. They were drawn with square corners. An oval surface pad as wide as it is long is round
  too.

Upgrading: a footprint kept in a rule set stays as it was read. If one came from `fromKicad` and has surface pads,
rounded pads or an unplated slot, or was cut out of a board's file, whatever its pads, read its file again, and compare
the board with the maker's drawing before you order it. A board from `clone` with pads or parts at 45° and the like can
have rounder pads: build it again.

### Changed

- `fromKicad` refuses, by name, what it left out before: a named pad or an unplated hole with no place, size or drill,
  or one that is not a number, and a pad of a kind KiCad does not have. KiCad's `connect` pads (an edge connector's
  contacts, the bare land round a mounting hole) are still left out, and the README now says so.
- It also refuses text with a bracket never closed, and text of more than 4 million bracketed lists, as `fromKicadPcb`
  does.
- A footprint read on its own now has round or rounded copper where KiCad does, but its solder paste is still a
  rectangle, 90% of the pad's size, as on a board. The corners of the paste can pass the copper.

Upgrading: nothing to do for a file that KiCad saved.

### Printed sizes that moved

- None. These are pads and holes on circuit boards.
