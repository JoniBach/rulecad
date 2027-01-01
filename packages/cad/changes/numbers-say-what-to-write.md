---
title: The finding on a raw number says what to write in its place, and an index is let through
bump: minor
---

### Added

- **`lint.numbers` may newly warn.** An angle worked out from small numbers alone, such as `Math.atan(1)`, is 45
  degrees and does not say so. The warning says to name it in degrees. It fails no design.

### Changed

- **`lint.numbers` says what to write.** It named the line and the number, and no more. It now says to give each a name
  and a rule. For a part of a turn (`Math.PI / 4`) it says to name the angle in degrees and to write
  `jscad.utils.degToRad(v.<name>)`, or `v.printer.overhang` for the printer's own. For a count it gives the unit `""`.
- An index into a list (`list[3]`) and the 180 between degrees and radians no longer fail. No design that passed fails.
- `cad rules check` says what to write for a unit it refuses: `""` for a count or a ratio, `deg` for an angle in
  radians, and else the nearest units, not the whole list.

No printed size moves.
