---
title: A rods guide, its drive, its endstop and a bought fitting read every rule set from given.sets before the kit's
bump: patch
---

### Fixed

- `rodsLayout` (and so `rodHolderModel` and `rodCarriageModel`) read the rod, the lead screw's nut, the screw's ball
  bearing, the coupler and the motor from the kit's sets only, whatever `given.sets` held; `motorPlateModel` read its
  motor, and its default coupler's figures, from the kit; `endstopMountModel` its switch. Each now reads `given.sets`,
  then `given.load`, before the kit's, as the linear bearing and the lead screw already did, so a copy of your own,
  measured and corrected, is the one used.
- Each of those models, and a bought fitting's (`boughtFittingModel`), now says whose figures it took: `own` lists the
  sets taken from `given` (a bought fitting's `own` is true or false), and the findings that rest on them name each
  `(your own set)`, as `two rod-8 (your own set) rods`. A set from the kit reads as before.
- A set of the wrong part is refused as before, its message now saying that a set of your own of that part will do.
- Upgrading: nothing changes where `given` holds none of these sets. Where it does, the parts are drawn from its
  figures, so a printed size moves wherever your set's figures differ from the kit's (a rod's diameter, a nut's
  flange, a bearing's outside diameter, a coupler's length or diameter, a motor's shaft, a switch's holes).
