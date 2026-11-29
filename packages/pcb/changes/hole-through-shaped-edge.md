---
title: a hole that breaks through a round or rounded board's edge fails
bump: patch
---
### Fixed

- On a board with an `outline` (`shape.circle`, `shape.rounded`, or any other shape), a hole that broke through the edge used to pass: the check asked only whether each hole's centre was inside the board, so an M3 `mount()` hole with 1.2 mm of it past the rim passed, and the fab would mill a notch where the screw goes. Every hole is now checked as a circle against the edge, on every board shape (a rectangular board's edge is its four sides): its centre inside the board and its whole circle within it. A round plated hole is checked by its copper ring, a hole in an oval pad by its drill.
- The fail names each hole and says how far it breaks out: `the board can't be made as drawn: mounting hole 1 (3.4 mm) breaks through the board's edge by 1.2 mm at (14.5, 0)` (a part's hole reads `J1's hole`, a plated one `J1.pin3's hole`). It used to say only `1 holes break through the board's edge`.
- A round surface pad on a shaped board is checked as a circle against the edge too, not by its centre alone.
- Castellated half holes, and a clone's parts that reach past the edge as its source has them, are left out of the test as before (the clone's parts on a shaped board only, as before).
- On a shaped board a hole that crosses the edge is said once, in that fail, not also as one of the `pads or holes outside the board's outline`; the outline's line then reads `its pads are inside it, but not its holes (above)` (an info) in place of the pass `all N pads and holes inside it`.

Upgrading: a shaped board with a hole that crosses its rim, which passed before, now fails `cad check` (and `checks()`) until the hole is moved in. No printed size moves.
