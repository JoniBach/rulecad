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
  2.42 mm. It is now given 1.85 N and 0.46 mm. On other runs of that inverter the force was up to 10.8 times too high.
  Where the centres read higher, nothing moves, and `peak` itself is as it was (#996).
- `force` and `travel` are null when the part as drawn comes apart (a run stopped early, or hinges still grey), as its
  surface cannot be read then. They were a figure from the grey design, or Infinity. A program that reads them must now
  take a null.

### Added

- `result.stress.within` for a mechanism: whether both readings keep to the limit, to 2%, at its input force.
- A warning in `result.warnings` when a mechanism is over its limit at its input force, with the figure, where it is, by
  how much, and the force it may be pushed with; and one when the part as drawn comes apart. `result.stress.drawn.apart`
  then says what the push is not joined to: `'output'` or `'support'`, or `'push'` when nothing solid takes it.
- The README's "A mechanism's strength" has a worked robust example, and its table the surface readings.

### Printed sizes that moved

- None: every layout comes out as it did. Only the force and the travel reported change. If you have printed a mechanism
  and push it by the `force` an earlier release gave, optimise it again and read the new one: the old one can break it.
