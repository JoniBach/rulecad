---
title: The frame check gives a bend a printed frame can have, and says when a frame is held too little to give one
bump: minor
---

### Fixed

- The frame check (`lamina.frame`) no longer bends a frame with more energy than the shot stores. A blow lasts a few
  hundredths of a millisecond, but the frame is solved as if each push were held: on a frame held far from where it is
  struck, that put far more energy into it than the shot has, and gave impossible figures (the kit's flat launcher's
  frame was said to bend 1,697 mm, putting some 480 J into it from a shot storing 54.5 mJ). The blows of each moment of
  the shot now bend the frame only as far as the shot's stored energy can; the springs' pull bends it as before. The
  finding says when its blows were kept back, and by how much (`kept`), and gives the frame's size (`size`).

### Added

- `lamina.frame` warns when the frame is held only at a spot (under a tenth of its longest side across): it turns
  about it, and how far it bends is not to be trusted. Say where it is held with `grip`, over more of the frame.
- `lamina.frame` warns when the frame is said to bend further than its own longest side: it is held too little, or too
  far from what loads it, for the figure to mean anything.

For someone upgrading: a frame struck in the shot can give a smaller bend than before, and a design whose frame bent
so far that its walls swung clean past what moves (and so closed no gap) can now fail, as the smaller bend closes on
it. The kit's flat launcher's frame now bends 18.00 mm, not 1,697.15 mm, and the in-line launcher's 15.61 mm, its
shuttle's blow kept to the 40.7 mJ its shot stores; both still fail, closing on what moves, as before. A grip
that holds the frame at a spot now warns. No printed size moves. Kept frame stages are worked out again once.
