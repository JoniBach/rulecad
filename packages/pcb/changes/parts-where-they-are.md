---
title: a part's courtyard and its 3D model are where its pads are
bump: minor
---

### Fixed

- **A KiCad footprint's courtyard is drawn where the footprint has it (#1168).** `fromKicad` read its size and not its
  middle, so it was drawn round the part's origin. Most connectors have their first pin there: KiCad's
  `BUS_PCIexpress_x1` had its courtyard 9.5 mm to one side. Two parts that would collide could pass, and two clear of
  each other could fail. The courtyard now has its middle too, `{ w, h, x, y }`, turned and mirrored with the part. How
  far it passes the board's edge (`pcb.drc.body`) is right with it.
- **An arc in a courtyard is read**, as its lines, rectangles and polygons are. A battery holder's, drawn half in arcs,
  came out up to 28 mm short. A footprint written on one line has its courtyard read; it was lost without a word. A
  courtyard drawn as one circle still isn't read, and is `null`. One with a corner that has no place is refused
  (`pcb.file`), as a pad is.
- **KiCad's files have a turned part's courtyard where it is.** On a part turned a quarter it was written with its sides
  swapped, and KiCad's own check judged it there.
- **The 3D model of a part on the back of a board is where its pads are (#1169).** It was half a turn round from
  them, so a case that cleared the drawn part could hit the real one. A board cloned from KiCad had its models right,
  and has them as before.

Upgrading: a board that passed can now fail, where a courtyard's true place overlaps another part's. Read a footprint
again with `fromKicad`, or run `cad clone` again, to get the middle: data kept in a rule set has none, and is drawn as
before. After running `cad clone` again, return `clone: { circuit, arranged }` from the design, or overlaps the source
has will fail. If you turned a back part's model by hand to put it on its pads, take that turn out.

### Added

- **A cloned board keeps its parts' courtyards**, so a part you move too near another fails. Where two overlap as they
  do on the source, that is said (`pcb.inherited`) and not failed, in KiCad's check too: the same two parts, on the same
  sides, the same way round and of the same sizes. Two parts of one name can't be told apart, so their overlap fails. A
  part's own `courtyard` can give its middle as `x` and `y`, and a `turn` in degrees.

Upgrading: a circuit cloned before has no courtyards in it, and is checked as before. After running `cad clone` again,
return `clone: { circuit, arranged }` from the design, or overlaps the source has will fail.

### Printed sizes that moved

- None of a board. In a design that takes the board's `components` part, the 3D model of a part on the back moves half a
  turn round the part, on to its pads.
