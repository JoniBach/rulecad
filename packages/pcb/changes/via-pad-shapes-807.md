---
title: a via in a pad is held to the fab's via sizes whatever its shape
bump: minor
---
### Changed

- The board check now holds every via to the fab's smallest via hole and via pad, whatever its shape. A plated hole
  inside a surface pad of its own pin (a chip's thermal via) was compared only when it was a round hole in a round
  pad: a slotted one, or one in a rectangular or oval pad, always passed. Its hole is now read by its narrowest drill
  (a slot's narrow side) and its pad by its smallest copper width (a rectangle's or an oval's smaller side, an
  outline's narrowest way across), and `pcb.via.size` gives those two figures as `hole` and `pad`.
- In a pad drawn as an outline that is not convex (an L, or one with a notch), a slot's copper ring is now measured
  all along the slot, not only at its two ends, so the narrowest place beside the slot's middle is found. A slot whose
  middle crosses a notch in its pad is said to break out of the pad.

Upgrading: a board with an undersized slotted via in a pad, or with a slot whose ring is thin mid-way in an L-shaped
or notched pad, passed `pcb.via.size` or `pcb.ring` before and fails now; that is why this is a minor and not a
patch. Round vias, and holes in round, oval, rectangular and convex pads, are judged as before. Only the check
changes: no copper, hole or printed size moves.
