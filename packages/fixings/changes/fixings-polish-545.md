---
title: refusals name the right unit, and a named length, a pause and an odd printer figure are spoken of
bump: minor
---

### Added

- `lengthFor` judges a length written in the screw's name. `lengthFor(3, 'M3x20 cap', { into: 'insert' })` used to
  give back `M3x6 cap` without a word about the 20 mm asked for. It still gives back the shortest sold length that
  fits, and a new finding, `lengthFor.named`, says whether the length named fits (a pass), or is too short, too
  long or not a length sold (a warning), and names the sold length that fits.
- A printer's `hole_comp` over 1 mm is still used as it was given, but every hole, seat, nut pocket, magnet pocket,
  pin hole and printed thread drawn from it now carries a warning, `printer.figure`: that far out it is likelier a
  slip of the decimal point, or a figure in another unit, than a printer. A `hole_comp` of 5 used to draw an 8.4 mm
  M3 clearance hole in silence.
- A threaded hole's `hole.drawn` finding says which screw it is drawn for, and carries it as `refs.mate`. Left at the
  default it is drawn for a printed screw and takes half the printer's `thread_gap`; the finding now says to pass
  `mate: 'bought'` for a bought screw, so the hole takes the whole gap. The default itself has not changed.

### Changed

- A captive nut's pause is always a whole number of layers above the bed, since a printer pauses between two layers.
  `captiveNutModel('M3', { at: [0, 0, 3.1] })` said "pause at z = 5.7 mm, once layer 29 is down", and layer 29 ends at
  5.8 mm: it now says 5.8 mm and layer 29, and `pause` is 5.8.

### Fixed

- A refusal of a force, a torque or a stress no longer says "in mm". `preload('M3', { torque: -1 })` said `torque (the
  tightening torque, in N·mm) is a number above 0, in mm (got -1)`; it now ends `is a number above 0 (got -1)`, the
  unit said once, in the option's own name. A length is still refused "in mm".
  A program that reads a refusal's words should read its `code` and `field` instead, which are as they were.
- A refusal of a thread too short for its lead-ins says "an M8 thread", not "a M8 thread"; a thread given as a
  diameter and a pitch is "an 8 x 1.25 thread". A fixing handed in where another belongs is "an
  insert, not a screw", not "a insert".
- A metric size is read as a number, so `'M3.0x12'` is `M3x12 cap` where it was refused as no thread "M3.0".

### Printed sizes that moved

- A captive nut's pocket whose floor (`at`) is not on a whole layer is drawn a little higher, by less than one layer,
  so that its walls end where the print pauses: 2.7 mm where it was 2.6 mm for an M3 nut on a floor at z = 3.1 mm with
  0.2 mm layers. A pocket whose floor is on a layer is as it was. No other printed size moves.
