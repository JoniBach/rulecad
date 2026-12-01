---
title: bores going up from the bed end in a cone, and seats that go through take a thickness
bump: minor
---
### Fixed

- Going up from the bed (`into: '+z'`), `plainBearing` and `pulleyBore` with no wall, and `lm8uuPocket`'s rod hole,
  ended in a flat roof as wide as the bore (8.5 mm for an 8 mm shaft, 10 mm for an LM8UU's rod), and `bearingSeat`
  with `through` ended its relief in an 18.5 mm roof in a part thicker than its depth and relief. Each now ends in a
  45° cone, as a blind `bearingSeat` does; one that goes through ends in it past the far face.

### Added

- `bearingSeat` and `lm8uuPocket` take `thickness` with `through: true`: the part's thickness along the seat, which the
  relief or the rod's hole runs out of. Left out, it is the depth they ran to before, except for `bearingSeat`
  going up from the bed (below).
- `nutPocket` takes `bridge`: across a part, a hexagon's top flat longer than that rises at 45° from each end to a flat
  that wide. Left out, the pocket is drawn as before.

For someone upgrading: printed shapes move only going up from the bed. A bore going up that stopped inside the part now
has a cone above it, a little more cut away; one that went through has the cone past the far face, in the air, so the
part is unchanged. `bearingSeat` going up with `through` runs to its depth and relief (or the `thickness` given) and
then a cone, where it ran to the seat's depth and the pocket's radius before: give `thickness` for a part thicker than
the seat and relief.
