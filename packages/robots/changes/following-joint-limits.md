---
title: arms whose joints follow one another
bump: minor
---
### Changed

- A joint that turns and follows another has no limits unless you give them, as one that slides already had none. It was
  held to -180 to 180 degrees that nobody had written, so a joint geared two to one stopped its leader at 90. No printed
  size moves.
- A chain is refused (`chain.limits`) when the limits of a following joint allow none of the poses its leader can take.
  No target could be reached on such a chain before.

Upgrading: a chain with a following joint that must stop at half a turn needs `limits: [-180, 180]` written on it.

### Fixed

- `ik` finds the poses of an arm with a joint that follows another within limits of its own. About 4 reachable targets in
  10 were refused on a plain three-link arm, and `planToolpath` failed strokes the arm can draw: the solver took the
  first pose that landed on the target, though it put the following joint past its stop. It now bends the driven joint
  no further than its followers can go.
- A target stopped by a following joint's limits names that joint and the one it follows, and the margin that `reach`
  gives counts those limits.

Upgrading: nothing to change. If you had narrowed the leading joint's limits by hand to get round this, you can put them
back.
