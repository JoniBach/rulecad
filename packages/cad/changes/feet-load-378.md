---
title: feet are checked at the load the frame puts on them
bump: patch
---
### Fixed

- `cad check` judged every printed foot, levelling foot, castor plate and stacking foot at a fixed 250 N, a quarter
  of a 100 kg machine, whatever the frame carried: a box carrying 400 kg passed feet that bend 1.56 times under their
  plastic's strength at their real load, short of the 2 times asked. Each foot under a frame the check solves is now
  judged at the largest downward reaction at its beam's end over the frame's load cases, and its `fitting.margin`
  names it ("the frame's largest reaction at z1.a"); its `refs` carry `support` and `reaction`. A load given in the
  item's fitting is kept where it is the larger. A castor plate drawn for less than its reaction says to give its
  fitting that load, so its thickness is sized for it. Where no frame is solved, the margin says its load is "the
  default 250 N for one foot, not the frame's load".

For someone upgrading: feet under heavy frames now fail where they are short of the margin asked; feet under light
frames are judged at their own, smaller load, and their margins rise. The feet's bearing stresses roughly treble (the
change to @rulecad/frames). No printed size moves unless you give a foot a larger load.
