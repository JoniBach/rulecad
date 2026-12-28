---
title: a mechanism's push to its limit rests on its surface stress, and one over it is warned of
bump: minor
---

### Fixed

- **`cad optimise` prints a lower push for most mechanisms with a stress or strain limit.** "It reaches the limit at ...
  N of push" and the output's travel then rest on the larger of the peak at the cells' centres and the peak at the
  surface of the part as drawn. They rested on the centres alone, and could be several times what the part can take: up
  to 10.8 times on the inverters tried. Where the surface decides, the line says so. If you push a printed mechanism by
  the figure an earlier release printed, run `cad optimise` again and keep under the new one: the old one can break it
  (#996).
- A mechanism over its limit at its input force is warned of, with the figure, by how much, and the push it may be
  given. The command still ends with exit 0, as for a layout over its limit.
- A mechanism whose push is not joined to its output or to a support as drawn (stopped early, or its hinges still grey)
  is given no push, and a warning says what is not joined. It was given a push worked out from the grey design.

### Added

- A warning when a mechanism with a limit is joined only where cells meet at a corner, a hinge of no width, or when the
  outline drawn from it comes apart. It is given whether the mechanism keeps to its limit or not. Most mechanisms on
  coarse cells are so: give yours a smaller cell, and do not trust the push for a part drawn in pieces.
- In `--json`, for a mechanism: `stress.within`, `stress.drawn.travel`, `stress.drawn.apart`, `stress.drawn.corners` and
  `stress.drawn.outline`.

### Changed

- In `--json`, a mechanism's `stress.force` and `stress.travel` are null when it is given no push. They were always
  numbers, so a program that reads them must take a null.
- `docs/optimised-parts.md` has an entry on a mechanism's strength, and the notes from `cad agents optimise` and the
  problem schema's text for `stress` say which reading the push rests on.

### Printed sizes that moved

- None: every part is drawn as it was. `cad optimise` works each optimisation out once more, as after any change to the
  solver's code.
