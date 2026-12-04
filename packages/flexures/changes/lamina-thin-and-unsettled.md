---
title: laminas flag slender lips, check spring room without physics, and warn on unsettled solves
bump: minor
---

### Fixed

- The free-end check (`lamina.rigid`) skipped any thin piece of a body or the frame smaller than 9 mm², so a hook
  lip 1 mm thick and 8 mm long, or 0.6 mm and 3 mm, passed, though such lips snapped in test prints. A thin piece now
  also counts as an arm when it is slender: it reaches out of the thick of the part at least half of `check.rigid`
  (1.5 mm), and more than twice its width (its area over that reach). A point sharper than about 45° is slender by
  that measure too. Nibs, short every way, stout points and the slivers rounding leaves at square corners are still
  left alone.
- With the physics off (`physics: false`), nothing checked a flexure against the frame it bends past, so frame in a
  spring's way passed. `lamina.room` now checks each flexure in the planned frames, bent as the kinematic model draws
  it: what it runs into warns (that bend is an estimate, near a plain leaf's and far from a folded spring's), and a
  clear run says what it rests on (information). The same happens when the physics has nothing to solve as beams.
- The physics never looked at whether the beam solver settled at each step, so a force curve, a strain pass, a hold or
  a shot could rest on an unsettled step with no word of it. A step that doesn't settle is now taken again in 2, 4 and
  8 smaller steps; one that still doesn't warns (`lamina.solver`), and where a hold (`lamina.held`), a flexure's most
  strain (`lamina.beams`) or the start of the shot (`lamina.fire`) rests on one, `lamina.solver` fails.

### Added

- `physics.iterations`: the most Newton iterations the solver takes at a step (default 80, as before).

Upgrading: a body or frame with a slender lip or a sharp point gains a `lamina.rigid` warning; a design with
`physics: false` gains a `lamina.room` finding (information, or a warning where a flexure looks to run into the
frame); a lamina whose solve didn't settle somewhere gains a `lamina.solver` warning, or a failure where a hold, a
strain or a shot rests on that step. A run where a step didn't settle at first is slower, as it is tried again. A step
that settled at first is as before; one that settles in smaller steps takes that balance (its force and strain can
move a little: the review's 30 mm leaf gave the same 0.70 N and 1.48%); one that never settles keeps its first try.
No printed size moves.
