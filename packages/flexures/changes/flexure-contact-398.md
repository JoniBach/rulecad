---
title: flexures touch their root body and each other
bump: minor
---

### Changed

- In a lamina's physics a flexure now touches the body it is rooted on, past its root, and the other flexures. Before,
  a flexure's beam was tested only against bodies other than the two it joins, and never against another flexure: a
  block of frame 0.33 mm above a leaf, in the way it bends, left its force at 0.09 N, as if it were not there; now the
  leaf presses on it and the force is 0.38 N. Two springs that cross as they move now push on each other. What sits
  against a flexure's root at rest, closer than half the gap, is the root and not a contact. Pairs of flexures far
  apart are passed over by their boxes, so a mechanism with nothing new touching runs as before.
- The beam solver now judges whether a step has settled beside the contacts' pushes and the hand's pull, not only
  against a fixed small force: a spring pressed on a sharp corner of the frame settled in 3.6 s instead of 27 s, with
  no step left unsettled.
- Not yet: the body at a flexure's far end. The kit's in-line launcher's spring arms press on the pusher between them
  as it is drawn back (5 to 9 N in the physics); counted, that changes how the pusher cocks and catches, and the
  trigger pull and the shot no longer settle. Until it is known whether the arms really rub the pusher, that contact is
  left out, as before.

In the kit's own examples: the wave mechanism's spring now bears on its frame near its root (its force peak 0.486 to
0.490 N, strain 0.46 to 0.47%; it already failed `lamina.room` there); the in-line launcher's shot leaves with 10.7 mJ
instead of 10.8, and its frame check (a fail before and after) now finds its worst moment as the trigger is pulled
(13.3 mm) rather than in the shot (10.6 mm); the latch and the flat launcher each lose one step the solver didn't
settle. The in-line launcher's physics took 377 s instead of 659 s.

For someone upgrading: force curves, latch holds, shot speeds and the strain checks change for designs whose frame
sits in a spring's way near its root (flooded frames) or whose springs meet each other as they move; such a design
that passed may now fail. No printed size moves.
