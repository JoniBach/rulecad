---
title: a gear mesh takes the addendum its tip check advises
bump: minor
---
### Added

- A joint's `"mesh"` takes `"addendum"`, one figure for each gear in modules ([the driver's, this one's], 1 where left
  out): how far its teeth stand out past the pitch circle. `mesh.tipClearance` tells a profile-shifted pair short of room
  under its tips to be drawn with a smaller addendum, and until now the assembly had nowhere to say it had been, so the
  finding stayed. Draw each gear with the figure advised (`addendum` in `v.gears.spur`) and give the mesh the pair. It is
  for spur gears, a ring and its pinion, and a rack; a figure a gear does not take (outside 0.5 to 1.5) is refused,
  naming the joint, and so is an addendum on a worm or a bevel.

Upgrading: nothing to change. A mesh without `"addendum"` is checked as before, and no printed size moves.
