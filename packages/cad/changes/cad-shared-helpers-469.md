---
title: cad's commands share one set of small helpers for lengths, names and vectors
bump: patch
---

### Changed

- The small helpers `cad`'s commands use to say a length (`mm`, to three decimals, and `mm2`, to two), to read the
  item a part's name or address is on (`top`), to tell whether a part answers to a name (`isNamed`) and to sum 3D
  vectors (dot and cross products, sums, lengths, unit vectors) are written once, in `lib/helpers.mjs`, rather than
  copied into about thirty files. The lint (`npm run lint`) fails on a new copy of one in `packages/cad/lib`.
  `cad optimise` measured a mesh's volume with two copies of one sum: they are one function.
- Every message keeps the decimals it printed before: a check that said a length to two places still does, and one
  that said three still does. No printed size moves.

### Fixed

- `cad machine`'s motor slots and the wire checks' current read the item at a wire's end up to its first '.' only;
  every other check reads a name up to its first '.' or '@'. They now read it the same way. A wire end written as
  `<item>.<anchor>`, as wires are given, reads as before; only an end with an '@' ahead of its first '.' now reads as
  the item before the '@'.

Upgrading: nothing to do. Two checks, bevel gears' mesh and a frame's tipping (`frame.tip`), now make a direction one
long by dividing by its length rather than multiplying by the inverse, as the rest of the kit does: a figure can move
in its sixteenth digit, far below anything printed. Kept finite-element results of a bent link and of a motor's mount
(.cache) are worked out once again, as the code they are keyed by has moved to `lib/helpers.mjs`.
