---
title: slivers a boolean leaves no longer turn a bridge into a ledge, or into a tip in mid-air
bump: patch
---
### Fixed

- A flat roof held along both long sides was called a ledge (`print.ledge`) or said to start in mid-air
  (`print.mid-air`) when a boolean had cut the top of one side's 45° slope into a sliver dipping less than half a layer
  under the roof, or left a sliver thinner than a hairline (0.01 mm) along the roof's edge, as it does where a screw's
  hole runs up through a nut slot's roof. Such a slope now holds the edge it meets, and an edge is matched to the wall
  under it within a hairline.
- A sliver triangle thinner than a hairline hanging from a face, which a boolean leaves where a cone breaks out of a
  face, was called a tip starting in mid-air (`print.island`). Slivers are now left out of that check.

For someone upgrading: no printed size moves. Some designs that warned of a ledge, mid-air underside or tip now pass.
