---
title: a fasten fails across air between its parts, warns on thin walls round its far hole, and holds a slot nut's whole length in its slot
bump: minor
---

### Added

- `fasten.stack`: `cad check` walks the parts a screw holds along its axis and fails where one does not meet the next
  (more than 0.05 mm of air), naming both parts and the gap (a beam's slot lips clamped between them, as under a rail on a strip of nuts, fill it). Before, the screw was lengthened across the gap and every
  check passed, so a part placed wrong was hidden and `cad list` bought too long a screw. A fit between the two parts
  whose range holds the gap declares it: then the finding is a warning that names the fit.
- `fasten.wall`: the plastic round the far hole is measured side by side halfway along its first full-size stretch, where the thread is. A heat-set insert's
  hole with less wall than its thread set's `insert_wall`, or a pilot, tapped or printed thread with less than a boss
  twice the screw's diameter leaves (`fixings.boss_diameter`, from `@rulecad/fixings`), warns, naming the thin side.
- `frame.nut` fails two slot nuts whose lengths overlap in one slot, and a nut that runs under the head of a blind join
  in that slot, the head taken at its width across.

### Changed

- `fasten.slot` takes a slot nut's length along the slot, half either side of its screw, and fails a nut that runs past
  either end of the beam, naming the end. Before, each nut was a point.

Upgrading: an assembly with a part that floats above the one it is screwed to, a nut hanging off a beam's end or two
nuts in one place now fails `cad check`; one with thin bosses now warns. Close the gap (move the part), and `cad list`
may then choose a shorter screw. No printed size moves.
