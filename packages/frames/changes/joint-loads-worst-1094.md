---
title: A frame's sag, stress and buckling take each joint's load in its worst sense
bump: minor
---

### Added

- `worstOf(result, read)` of `@rulecad/frames/check` gives the largest a figure can be in a pose, over every mix of the
  ways its joints' loads may act, with the mix in words and its joints. Each of `results` with loads on joints has
  `senses` for it: the weights and each load, solved by themselves.
- The model `structuralModel` gives has `mixes` and `lastingMixes`: its load cases with every mix of the joints' loads,
  up to 16 a pose, for a program that solves a design anew. `mixesLeftOut` says, in words, where there were too many.
- The findings of `frame.deflection`, `frame.stress` and `frame.buckling` name the joints whose loads make the figure
  worst (`refs.joints`, and in words: "with the loads on a and b each the way that sags it most").
- `frame.buckling` for the whole frame gives `values.least` where its search stopped after 150 solves: the least factor
  any mix it did not solve could have. Where nothing bounds those mixes, it is for information and says so.

### Changed

- **A design can newly fail or be warned.** A joint's load (`onJoints`) may act either way, and the checks took them in
  the sense each joint's axis is written in, all one way and then all the other. So two loads on joints written in
  opposite senses cancelled, and a frame that they overload together passed. Now each sag, stress, push along a beam,
  join's moment and buckling factor takes every such load the way that makes it worst. `frame.tip` did so already.
- **One load on a joint is enough to newly fail `frame.buckling`.** The whole frame's factor took the loads only the way
  their axes are written, never the other way. A load written to pull on a post now also presses on it.
- Turning a joint's axis round changes no figure of the check, to the last digit. `frame.tip` sums the loads put on the
  frame in place of the solve's reactions, so that it holds there too.
- The reactions of one motor on several joints (the same `motor`) are not added up: the motor gives its most torque to
  one of them or shares it, so the largest is taken. Such a frame's figures may be smaller than before.
- `refs.pose` of these findings is the pose alone, where it had `, joint loads +` or `-`.
- `frame.solve` says that each load on a joint acts either way, and no longer counts the cases in words. `posesClause`
  takes the poses and the joints swept together alone.

Upgrading: a frame with loads on its joints may newly fail or be warned. Take a deeper profile, a shorter span or a
brace. A program that reads `refs.pose` gets the pose's label. A frame with no load on a joint keeps every figure. A
frame with many such loads takes longer to check: its buckling is solved for up to 8 mixes, or searched for past that,
or solved for up to 256 where a load by itself would tip the frame over. No printed size moves.
