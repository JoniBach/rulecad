---
title: a friction past printed plastic's warns; two impossible shapes are refused
bump: minor
---
### Added

- `snapHookModel` and `ratchetModel` warn when the friction given is past the 0.6 printed plastic reaches on itself
  (#808), as the slip clutch already did: the push in, the pull out and the click are worked out at that friction, so
  they may read high. Both models now give `findings`, a list that is empty unless they warn; the warning's code is
  `flexure.friction`, with the friction given and the 0.6 in its `values`. The forces themselves are unchanged.

### Changed

- `curvedLeaf` and `curvedLeafModel` refuse a `rise` over half the `length` (`flexure.geometry`, field `rise`).
  `length` is the chord, root to tip in a straight line, and at a rise of half of it the arc is a half circle: an arc
  that bowed further would leave its root heading away from its tip, and the shape drawn for one did not end on its
  chord.
- `constantForceModel`, `constantForce` and `constantForceCrank` refuse a `crank` longer than the `leaf`
  (`flexure.geometry`, field `crank`): a leaf shorter than its crank stands on end before the stroke is over and the
  slider jams, where the model still gave a stroke, a force and a flat stretch.
- `snapHookModel` and `ratchetModel` refuse a `friction` that is not a number of 0 or more (`flexure.material`, field
  `material.friction`): one that was not a number, or below 0, gave forces of NaN, or too low, without a word. `null`
  is read as none given, 0.3, as the slip clutch reads it.

Upgrading: a design that asked for either shape now stops with a message naming the size; give a rise of half the
length or less, or a crank no longer than the leaf (half the leaf, the default, is what keeps the force level). A
design within those limits is untouched: no printed size moves and no other finding changes.
