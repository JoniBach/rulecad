---
title: a lamina's frame check loads the shot with every blow, at a fair push, and says where it moved a load
bump: patch
---

### Fixed

- `lamina.frame` now loads the frame in the shot with every blow on it. Before, it loaded the frame only at the frames
  the shot keeps, 0.3 ms apart, so a blow between two of them was never put on the frame: a disc striking a stop for
  0.02 ms passed, though the stop bent into the next disc waiting on it. The physics now follows each blow on the
  frame through every step (`fire.blows`: what strikes it, where, its impulse, how long it lasted and its peak), told
  apart by where it lands, so a disc squeezed between two walls is a blow on each, where its two pushes used to cancel,
  and so is a part pressed into a pocket it fills, on each wall. Each part's hardest blow at each place, each way it
  pushes, is a moment of its own, wherever it falls between frames. A contact that goes
  on at one place is cut where its push changes in kind, so a pusher striking its stop and then resting on it is a
  blow and a rest, and the blow is not averaged into the rest; so is a part pressed ever harder on its stop and then
  struck into it. A slide is cut each time it has gone 3 mm, so a disc
  running down a barrel's wall pushes on the frame where it is then, not all at the middle of its run, and a push that
  turns round a curve is not netted into a smaller one.
- A blow loads the frame with its fair push, its impulse over how long it lasted, not the stiff contact's push at one
  instant held as if steady. The finding says so: 'disc pushing 203.74 N (its blow, 4.480 N ms over 0.022 ms: the
  push that passes that in that time; 329.8 N at its peak)'. A short blow's fair push is about two thirds of its peak.
- A spring rooted, or a push landing, where there is no frame used to be put on the nearest frame, up to 12 cells
  away, with nothing said. The finding now names each one moved and how far (`moved`), and one moved further than two
  of the plate's cells warns. The warning that the frame is not held now names the springs left out as well.
- The frame's plate is worked out once for all its moments, and they are solved a few at a time, so the check is
  quicker with more moments than before and its memory does not grow with them.

For someone upgrading: a design that fires may now fail or warn `lamina.frame` for a blow between frames it passed
before, or pass where a contact's peak, held, failed it; a flexure rooted off the frame now warns. No printed size
moves. The frame check is worked out again once (its kept results are not reused).

The kit's launchers (`examples/bench`, `cad check launcher/flat`, `launcher/inline` and `launcher/action`), checked
before and after this change. No pass or fail changes, and `launcher/flat` gains a warning; what moves:

- `launcher/flat`: `lamina.frame` still fails at the same moment, 9.9 ms into the shot, closing 0.27 mm onto the disc.
  The most the frame bends goes from 2.53 mm to 3633.72 mm, at 8.0 ms, where the pusher strikes forward into the
  barrel for 0.054 ms, between two frames: before, that blow was never put on the frame. It lands as two blows, on the
  lower rail (568.4 N, 27.85 N ms over 0.049 ms, 915.7 N at its peak) and on the barrel's roof (635.7 N, 34.32 N ms over
  0.054 ms, 1019.0 N at its peak), and the rail stands far from where the frame is held, on a post down to the guard.
  The figure is the plate's straight-line answer: read it as "this breaks", not as a bend. A new `lamina.frame`
  warning names two loads moved onto the frame: the roof's push, 4.70 mm (the roof is another layer's, only in the
  physics, so its push is put on the rail under it), and the spring's root, 3.61 mm (through the guide's own base
  block, which stands between the leaves and the frame).
- `launcher/inline`: `lamina.frame` still fails at the same moment, returned to pulled, closing 0.60 mm onto the sear.
  The most the frame bends goes from 13.30 mm to 43.66 mm, at 4.0 ms into the shot, where the shuttle strikes the frame
  for 0.046 ms, between two frames (232.3 N, 10.69 N ms, 474.9 N at its peak); before, the most was at 8.1 ms, a kept
  frame's 122.0 N contact. The finding now says the slide's push was moved 0.61 mm onto the frame (under two cells: no
  warning).
- `launcher/action`: no `lamina.frame` finding before or after (it isn't fired), and nothing else moves.
