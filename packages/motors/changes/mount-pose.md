---
title: motor mounts print without supports in their pose, and say which pose
bump: minor
---
### Fixed

- A NEMA 17 or NEMA 14 mount printed with the motor's face on the bed had a flat roof over the boss's pocket, a ring
  8 mm wide with nothing under it (the 28BYJ-48's 1.6 mm); turned over with the screw heads counterbored, each
  counterbore ended in a 1 mm flat ledge round the screw's hole. Neither was said. Motor face down, the pocket now ends
  in a 45° cone, in to the shaft hole or out of the far face where the plate is thinner than that.

### Added

- `mount` and `mountModel` take `pose`: `'motor'` (the default: the face the motor bolts to on the bed) or `'outside'`
  (the face the screw heads are on, on the bed), where each counterbore is `@rulecad/fixings`' counterbore going up
  from the bed, ending in a 45° cone, and the pocket keeps its flat end (a floor that way up).
- `mountModel` says the pose it is drawn for, `mount.printable`, and warns where the options leave a span: motor face
  down with a `recess`, whose roof is as wide as the body. The model has `pose` and `roof` (the pocket's cone: `rise`,
  `top`, `through`; none where the plate is no thicker than the pocket is deep, which is cut as it was).
- Outer face down, a counterbore goes as deep as its head is high and its 45° cone besides (4.25 mm for an M3 cap
  head). In a thinner plate `mount.printable` fails and `mount` refuses, saying what to do: a thicker plate, no
  counterbores, or the other pose.

For someone upgrading: printed shapes move for every motor with a boss (NEMA 17, NEMA 14, 28BYJ-48, N20), so a
design's model, weight and release snapshot change. In a 6 mm plate a NEMA 17's pocket cone opens out of the far face
15.3 mm across around the shaft: if the part is printed outer face down, give `pose: 'outside'` and the pocket is cut
as before (and counterbores get their cone instead). Servos and the brushless motor do not change. Where the cone
opens out of the plate, `cad check`'s line for how far the shaft moves against its seat can read a tenth worse (the
worked examples' shoulder went from 2.1 times inside its fit to 1.9, under the 2 asked): stiffen what holds the part,
as that chapter's housing now does at its posts, and keep the cone.
