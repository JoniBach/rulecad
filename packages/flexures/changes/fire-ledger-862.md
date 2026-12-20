---
title: The firing report counts the disc's spin and the parts pressed into their stops, and calls a gain a gain
bump: patch
---

### Fixed

- The firing check (`lamina.fire`) says where the stored energy is as the disc leaves. It left out the energy still
  held where parts are pressed into what they hit (a pusher against its stop, a disc against its rails), and printed
  that as "lost in its steps and contacts": on the kit's flat launcher 62% of what was stored, and 21% on the test
  shot, when the simulation itself lost under 2%. That energy is now a share of its own, "held where parts are pressed
  into what they hit", and a weak shot names it among where the rest went.
- The disc's spin is counted in the disc's share; when it is a point or more of what was stored, the report splits the
  disc's share into its flight and its spin. The disc's speed, and its energy against `fire.least` and `fire.most`,
  are its flight alone, as before.
- When the shares add to more than was stored, the rest is no longer printed as a loss below nothing: the report says
  the simulation's steps gained that much, which no design does, so its figures are to be read with care.

For someone upgrading: `lamina.fire` lines read differently, and the finding's `exit` gains `spin` and `contacts`
(joules). No check passes or fails where it did not before, no speed or energy figure moves, and no printed size
moves. Kept physics stages are worked out again once.
