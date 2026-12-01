---
title: A member's deflection limit can be held to its own bending
bump: minor
---
### Added

- `sizing`'s `limits.deflection` takes `held` on a member's limit: the distances from its start where it is held (mm).
  Its movement is then measured from the line through its movement at the first and last of them (or from its
  movement at the one, where there is one), so a short member hanging from a sagging one is held to its own bending,
  not to the other's sag. A `held` that is not a list of numbers is refused by name (`fea.frame.input`).

For someone upgrading: nothing changes unless you give `held`. No printed size moves.
