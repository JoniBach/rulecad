---
title: frame.tip finds joints' loads that tip a frame in opposite senses
bump: minor
---

### Added

- The model `structuralModel` gives has `jointPushes(case)`: each joint's load of a load case by itself, as
  `{ on, load }`, brief or not. `briefPushes(case)` still gives the brief ones. Each case made of a joint's load says its
  pose by itself (`pose`), without the `joint loads +` or `-` of its label.
- `frame.tip` names the joints whose loads turn the frame over (`refs.joints`), and gives `values.lift` in N where the
  loads pull up with more than the frame weighs.

### Changed

- **A design can newly fail or be warned.** A joint's load (`onJoints`) may act either way, and `frame.tip` now takes
  each the way that tips the frame, over each edge of its feet. It took them in the sense each joint's axis is written
  in, all one way and then all the other. So two loads on joints written in opposite senses, that tip the frame only
  together, passed. Now loads that last fail it, and a brief push that tips it is warned of. Turning an axis round no
  longer changes a finding of `frame.tip`. A frame with a load on one joint alone gets the same verdict as before.
- Two brief pushes written in opposite senses are now taken together and both named. One was taken by itself, and the
  other left out as steadying the frame.
- The reactions of one motor on several joints (the same `motor`) are not added up: the motor gives its most torque to
  one of them or shares it, so the largest is taken. A frame that only their sum tipped is no longer warned.
- A finding of `frame.tip` names its case by the pose, and says which joints' loads turn the frame ("as drawn, with the
  loads on a and b each the way that tips it"). `refs.case` is the pose alone, where it had `, joint loads +` or `-`.
- Where a brief push lifts the whole frame off its feet, that is the warning, and the side push over any other feet is
  read under the loads that last. The warning's advice no longer says to widen the base, which would not help.
- Two poses that differ only by the solve's rounding are a tie, and the first is named. Rounding is judged beside the
  moments on the frame, not beside the small difference left near its balance.
- `tipOf`'s cases give their readings in `over` alone, each with `joints`, `slack` (what is only rounding in its figure),
  and `up` where the net load is upward; `last` and `brief` are gone from each case.

### Fixed

- A failure of `frame.tip` gives the worst case over each edge of the feet. It gave the first that tipped the frame.
- Where the loads pull up with more than the frame weighs, `frame.tip` says by how much, and that nothing presses on the
  feet, in place of "0 N in all".

Upgrading: a frame standing free with loads on two or more joints may newly fail or be warned. Widen its base, carry the
weight lower, or bolt it down and say so with its `supports`. A program that reads `refs.case` of a `frame.tip` finding
gets the pose's label. A frame with no load on a joint keeps every verdict. Its words differ only where two poses tip it
(the worst is given), or where two edges tip at the same push, as in a symmetrical box (the first is named). No printed
size moves.
