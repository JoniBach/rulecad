---
title: Printed beams are checked for real buckling, sag after creep and softening
bump: minor
---
### Fixed

- `beam.printable` (#367) judged a printed beam's buckling by Euler's load with both ends pinned, so a post fixed at
  its foot and free at its top was told it had four times the margin it has (a 2020 post 400 mm tall with 30 kg on
  it, in PLA: 2.13 said, 0.53 true). It now uses the whole frame's buckling solve with the beam printed, as
  `frame.buckling` does, in the case that squeezes the beam most, wanting twice its load (or the frame as drawn, 2%
  less, where that already buckles sooner). Euler's pinned load is still given, in words only. Where the frame's
  buckling cannot be found, the beam is taken free to sway at one end: a quarter of Euler's load.
- `frame.deflection` held a beam drawn printed only to its sag under a short load. Where any beam is drawn printed,
  the frame is now solved again with each printed beam at its creep share of its modulus
  (`PRINTED_DEFAULTS.creep_modulus`, 0.5, an estimate), and each sag is held to the limit at the worse of the two,
  said as 'after creep (estimate)' (`values.creep`, `refs.creep`). A printed 2020 cantilever 150 mm long with 4 kg at
  its middle: 0.273 mm at first, about 0.546 mm after creep, against 0.417 mm: it now fails.
- `frame.heat` held printed fittings to their plastic's softening point but not printed beams, and grew every beam by
  aluminium's expansion. Printed beams are now held to their plastic's softening point too, and every beam grows by
  its own material's `expansion` (PLA's is about three times aluminium's); a frame of several materials says how far
  its beams grow apart.
- `beam.printable`'s words: a sag missed along a beam is no longer said to be `frame.deflection`'s (it checks load
  points, named points and guides, not each beam along its length), and a beam already drawn printed is said to stay
  printed, never told it 'needs pla'.

Upgrading: printed posts and shelves that passed may now fail on buckling (`beam.printable`) or on their sag after
creep (`frame.deflection`); printed beams in warm air may fail `frame.heat`; growth figures for printed beams are about
three times larger, and those for metal beams move slightly to their alloy's own figure (MISUMI's 6N01 23.3 rather than
23.4 x 10⁻⁶ /K). No printed size moves.
