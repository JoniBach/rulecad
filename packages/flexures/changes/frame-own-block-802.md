---
title: the frame check counts a flexure's own base block as frame for its roots, and measures a flexure's push from its face
bump: patch
---

### Fixed

- `lamina.frame` warned that a spring was rooted "where there is no frame" when the spring was rooted in its own base
  block and that block stood out of the frame it sits on: a parallel guide whose frame reaches only a little way into
  its base, as the kit's key and latch and the flat launcher are drawn (2.16 to 3.61 mm out). The block is part of the
  flexure's drawing, not the frame's, so the check took the roots for loads off the frame. A root in the flexure's own
  block (its shape where it is thicker than its beams), followed through the block to the frame, now counts as on the
  frame. A block standing in the air, with no frame under it, still leaves its roots off the frame and warns.
- `lamina.frame` warned that a flexure's push on the frame landed "where there is no frame" when the push was on the
  frame's face: the physics measures where a flexure touches at the middle of its beam, half the beam's thickness off
  the face (the kit's wave spring, 0.53 mm). The distance it was moved is now taken less that half thickness.
  **Upgrading:** a design that had this warning only for these reasons no longer has it; the frame is loaded where it
  was before, so how far the frame bends, and every pass or fail, are unchanged. No printed size moves.
