---
title: on a shaped board, rectangular pads and slotted holes are checked against the edge by their whole shape
bump: patch
---
### Fixed

- On a board with an `outline` (`shape.circle`, `shape.rounded`, or any other shape), a rectangular surface pad, and the copper of a plated hole in a rectangular (oval) or pill-shaped pad, was checked against the edge by its centre alone: a 4 mm square pad whose corner hung 0.5 mm past a round board's rim passed `shaped board: all N pads and holes inside it`, and the fab would cut through its copper. Each pad is now checked by its whole copper: a rectangle by its corners and sides, turned as it is, its rounded corners as rounded; a pill as a slot; a polygon by its corners and sides. One that crosses the edge fails `N pads or holes outside the board's outline`.
- A slotted hole was checked as a circle as wide as the hole's width across the board (its x size), so a slot running towards the edge could pass with its end through it (a 1 × 4 mm slot 0.3 mm past a round board's rim passed), and a slot lying along the edge could fail when it was well inside. A slot is now checked as its true shape, its two end circles and the band between them, turned as it is, on every board shape; the fail names it as a slot: `J1.1's hole (a 1 × 4 mm slot) breaks through the board's edge by 0.3 mm at (0, 13.3)`. A rectangular hole from Circuit JSON made elsewhere is checked by its corners.

Upgrading: a shaped board with a rectangular pad or a slot that crosses its rim, which passed before, now fails `cad check` (and `checks()`) until the part is moved in. A board, of any shape, with a slot lying along its edge that used to fail as a hole through the edge may now pass. No printed size moves.
