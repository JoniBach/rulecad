---
title: a mechanism's run ends in the same place on every machine
bump: minor
---

### Fixed

- A mechanism (a problem with an `output`) no longer ends in another layout for a hair's difference in the volume, or
  on another machine. The README's PLA inverter moved its output 0.12, 0.35 or 0.70 mm at volumes of 0.29999, 0.3 and
  0.300001; it now moves 1.61, 1.54 and 1.63 mm. With `robust: true` it moved 2.54, 2.53 or 4.84 mm; it now moves 1.73,
  1.74 and 1.74 mm, and so do its copies made a little thin and a little thick (1.49 mm before) (#651).

### Changed

- A mechanism takes steps half as long as before: `optimise`'s `move` is 0.1 for a mechanism and its `tol` 0.005, where
  neither is given (0.2 and 0.01 for every other problem, as before). `optimise(spec, { move: 0.2, tol: 0.01 })` runs a
  mechanism as it ran before.
- The README records every setting tried, and what is still sensitive: a bigger change in the volume without `robust`,
  and a robust mechanism optimised under a stress or strain limit.

### Printed sizes that moved

- Every mechanism topopt optimises comes out as another layout, so a part drawn from one changes shape when it is next
  optimised, and its travel and peak stress with it: the inverter above, without `robust`, moves further and peaks at
  17.9 MPa under 10 N in place of 5.0. Check its stress and travel before printing it again. Parts that are not
  mechanisms (the stiffest for a volume, the lightest under a stress limit) are as they were.

Upgrading: nothing to change. `cad optimise` works a mechanism out again, as its kept result came from the older solver.
