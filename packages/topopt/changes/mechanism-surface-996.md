---
title: a mechanism's force and travel to its limit rest on its surface stress
bump: minor
---

### Changed

- **The force reported for a mechanism falls, often by several times.** For a mechanism with a stress or strain limit,
  `result.stress.force` (the push that takes it to the limit) and `result.stress.travel` (how far its output moves then)
  are worked out from the larger of two readings: the peak at the cells' centres (`peak`), and the peak at the surface
  of the part as drawn (`drawn.judged`, which `cad check` judges a part by). They rested on the centres alone, which read
  low in a thin bar that bends. The README's inverter with `robust: true` at a strain limit of 0.3% was given 9.66 N and
  2.42 mm. It is now given 1.85 N and 0.45 mm. On other runs of that inverter the force was up to 10.8 times too high.
  Where the centres read higher the force does not move, and `peak` itself is as it was. If you have printed a mechanism
  and push it by the `force` an earlier release gave, optimise it again and keep under the new one: the old one can
  break it (#996).
- `travel` is worked out from the lesser of the design's travel and the part as drawn's. A result that ends partly grey
  can move its output several times as far as the part drawn from it does.
- `force` and `travel` are null when the solid cells do not join the push to the output (a run stopped early, or hinges
  still grey) or to a support. They were a figure from the grey design, or Infinity. A program that reads them must now
  take a null.

### Added

- `result.stress.within` for a mechanism: whether both readings keep to the limit, to 2%, at its input force.
- A warning in `result.warnings` when a mechanism is over its limit at its input force, with the figure, where it is, by
  how much, and the force it may be pushed with; and one when no force can be given. `result.stress.drawn.apart` then
  says what the push is not joined to: `'output'` or `'support'`, or `'push'` when nothing solid takes it.
- A warning when a mechanism is joined only where cells meet at a corner, a hinge of no width, or when the shape drawn
  from it comes apart, whether it keeps to its limit or not. `result.stress.drawn.corners` and `drawn.outline` say
  which, and `drawn.travel` how far the output of the part as drawn moves.
- The README's "A mechanism's strength" has a worked robust example, its table the surface readings, and the readings on
  finer cells. The force from a run's own cells was 1.1 to 1.8 times too high by cells half the size, and up to 3.2
  times by the finest tried, so leave room.

### Printed sizes that moved

- None: every layout comes out as it did. Only what is reported of it changes.
