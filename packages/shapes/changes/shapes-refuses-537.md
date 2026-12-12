---
title: Enclosure helpers refuse bad sizes by name; text draws any word; dovetail slots leave the full gap
bump: minor
---

### Fixed

- `shell`, `lid`, `slab`, `vents`, `gabled`, `diamond` and `dovetail` refuse a missing size, one 0 or less, or one
  without end (`Infinity`), with their own name and the size's: a shell without `wall` used to say "outline: NaN × NaN
  mm is not a shape", and `vents` with `count: 0` "wrong number of arguments". Sizes that cannot go together are refused
  too: walls that meet, a floor as deep as the box, a shell's sloped edge that would cut through its wall into the room,
  a lid's lip with no room inside it, a range given high end first, and slopes, rounds and clearances below 0 (a `slab`
  with `bottom: -3` used to draw 6 mm too wide without a word).
- `countersink` refuses a head no wider than its hole, `nutPocket` a hole no narrower than the nut's flats,
  `crushRibs` a `protrude` larger than its `radius` (the rib used to float clear of the wall and print as a loose
  piece) or a `z` range given high end first, and `wallOpening` a `bridge` of 0.
- `text` draws words an object answers to, such as "toString" and "constructor" (they used to draw nothing), and
  writes a number given as `text` as its figures (it used to fail with "input.split is not a function").

### Changed

- `dovetail` slots now leave the whole `gap` square to each sloping flank, where before they left `gap` across, which
  is only 0.71 × `gap` of clearance on a 45 degree flank. A slot is `gap` × 0.41 wider each side than before: about
  0.17 mm each side at a 0.4 mm gap, so existing rails slide more loosely; reduce `gap` to keep the old fit. The rail
  (no `gap`) is the same shape, without the repeated corner its outline had.
- The documents now say what `height` in `text` measures: a capital's lines are `height` apart from stroke centre to
  stroke centre, so a capital stands `height` plus a stroke (no printed size moves).

Upgrading: a design that passed one of these bad sizes and got a shape now gets an error naming the size; give it a
size that fits. Dovetail slots print about 0.17 mm looser each side at a 0.4 mm gap.
