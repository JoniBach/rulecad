---
title: printable is now printableDensities, and bounds is regionBounds
bump: minor
---

### Changed

- `printable(size, density, { up, ... })`, which empties the cells nothing holds up, is now `printableDensities`
  (#490). Every other library's `printable(model, printer)` gives findings; this one rewrites densities, so it has a
  name of its own. Its refusals name `printableDensities`.
- `bounds(region)` is now `regionBounds`: it gives one list of numbers (`[min x, min y, (min z), max x, ...]`), where
  @rulecad/fea/geom's and @rulecad/printcheck's `bounds` give the lowest and highest corners (`{ lo, hi }`).

Upgrading: `printable` and `bounds` still work for one more release and are the same functions; move to
`printableDensities` and `regionBounds`.
No result changes.
