---
title: Gaits fail a body that tips or falls and a leg that drags; foot loads never below zero
bump: minor
---

### Changed

- `gait.stable` judges every frame on three feet or more, even where other frames rest on two (a walk's three-foot
  frames were not judged at all), and fails a gait whose centre of mass is never over its feet: a trot with its centre
  of mass half a metre ahead used to come back `ok: true` with an info finding. `summary.best` says how near it comes.
  A gait that never has two feet down together fails too, and says so.
- `summary.clearance` is now an object, `{ least, lift, leg, point, at }`: the lowest point of any swinging leg (its
  joints and its foot, by forward kinematics) over the middle third of its swing, against the lift asked. It used to be
  the peak of the foot's own lift arc, which is the lift, so it could not fail. A new finding, `gait.clearance`, fails a
  leg that goes below the ground there.
- `footLoads` never gives a foot a load below zero: a foot whose even share would go below zero carries nothing and the
  rest share the weight again. On four feet or more the loads are an assumption (the stance is statically
  indeterminate), as the comment now says. The frames' feet no longer carry a `tips` flag; `gait.stable` says whether
  the body tips.
- `ok` is false when any finding fails, `gait.clearance` included.
- Refused now, each with its own code: `steps` that is not a whole number of 1 or more (`gait.steps`; 0 used to pass
  with a margin of Infinity), a phase outside 0 up to 1 (`gait.phase`), `friction` (`gait.friction`: it was taken and
  never used, and no check reads it) and a force for `legTorques` that is not three numbers (`leg.force`; two gave NaN).
  The result no longer carries `friction`.

For someone upgrading: read `summary.clearance.least` where you read `summary.clearance`; take `friction` out of a
gait's options; some gaits that passed now fail on balance or clearance, and a frame's torques can move a little where
a foot's load used to go below zero. No printed size moves.
