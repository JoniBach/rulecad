---
title: printed threads are judged by the overlap and the hole actually drawn
bump: minor
---

### Changed

- `printedBoltModel` works out the load that shears a printed bolt's teeth from the teeth as drawn: the width each
  tooth has where its mate's tips cut it, on that cylinder, for the depth the flanks really overlap. It used the
  standard's full tooth (0.75 π D1 Le), while a printed pair overlaps only 15 to 45% of it, so the stripping load read
  1.5 to 2.7 times too high. An M8 printed bolt in a printed PLA nut now breaks at about 1130 N, its teeth first,
  where it said 1272.7 N, its root first; an M6 at about 494 N, where it said 681.8 N. The `bolt.strength` finding
  states the area and how it was found, and `strip` gives `boltArea` and `teeth` (which teeth go first) as well.
- `threadModel`'s `thread.overlap` finding warns when the flanks overlap less than half the standard's
  (`DEFAULTS.thread_overlap`, an estimate), and fails when they overlap less than half the printer's `hole_comp` on
  the radius, naming the cures (`flanks: 'standard'`, a smaller `gap`, a bought mate, a coarser thread). It was
  always info. `printedBoltModel` now keeps it among its findings; it used to drop it.

### Added

- `stripping` and `screwLoad` take `hole`: the hole the thread is in, as a diameter, a pilot's or tap drill's
  `holeModel`, or a threaded hole's or an internal thread's model (how far its drawn tips reach into the screw's
  crests). The shear area is scaled by the depth of tooth the hole leaves against the standard's, and a hole that
  leaves under half the standard's tooth warns (`stripping.hole`). With no hole the load is as before, and the finding says the hole was not given.
- `threadModel` gives `shear`: the width each member's tooth has where the pair would shear, and on which cylinder.
- `DEFAULTS.thread_overlap`: the share of the standard's overlap under which a thread pair is warned of (0.5).

Upgrading: printed bolts' breaking loads and margins drop, by up to about half; check any printed bolt carrying a
load. Most printed thread pairs with their flanks laid back (the default) now warn of their overlap, and a few very
shallow ones fail. The strip load `stripping` and `screwLoad` give changes only once a `hole` is passed. No printed size
moves.
