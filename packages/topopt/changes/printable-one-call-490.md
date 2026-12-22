---
title: printable is now printableDensities
bump: minor
---

### Changed

- `printable(size, density, { up, ... })`, which empties the cells nothing holds up, is now `printableDensities`
  (#490). Every other library's `printable(model, printer)` gives findings; this one rewrites densities, so it has a
  name of its own. Its refusals name `printableDensities`.

Upgrading: `printable` still works for one more release and is the same function; move to `printableDensities`.
No result changes.
