---
title: the frame check of a flat flexure design also loads the frame during the shot, and leaves out springs on loose frame pieces
bump: patch
---

### Fixed

- `lamina()`'s frame check (`lamina.frame`) now loads the frame during the shot as well as at each step of the planned
  motions: at the moment of the shot with the most force on the frame, and at its end. A disc pressing open the wall
  of its barrel as it flies, which nothing touches at any planned step, used to pass unseen; now the frame is bent by
  its push and every gap to what moves is checked on it, and the finding says when ("in the shot from drawn, 4.2 ms
  after it lets go") and carries `shot: true`. In the shot, the disc is checked where it is then, not where it was put.
- A spring rooted on a piece of the frame the plate does not join to where it is held (a post standing apart in the
  plane, held by straps over and under it) no longer loads the plate, as what pushes on such a piece already did not:
  the plate carried that piece off on nothing and reported a bend that cannot happen. The finding names the springs
  left out, in its text and in `untied`.

Upgrading: launchers and other designs with a `fire` may now get a `lamina.frame` warning or failure from the shot:
stiffen the frame where the finding says, or tie it across. Designs with a spring on a strap-held post lose a bend
that was never there. The frame stage's cache key changes, so it is rebuilt once on the next build. No printed size
moves.
