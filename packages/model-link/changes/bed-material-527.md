---
title: 3MF objects stand centred on the bed and name the material; stlFile writes an STL from triangles
bump: minor
---

### Fixed

- `bambu3mf` (and `threemf`, the model page's Download 3MF) placed every object by moving its own origin to the bed's
  centre: a part drawn from its corner hung off the plate, and objects that overlap as drawn (an assembly's parts)
  all landed on top of each other. Each object now stands on the bed (its lowest point at z = 0) with its middle at
  the bed's centre. Several keep their places, the group centred, when none overlaps another seen from above and they
  fit the bed; otherwise they go side by side in rows, and a set that can't fit one bed is refused with a message
  that says so.

### Added

- `bambu3mf` options `bed` (the bed's size, 256 mm or `[x, y]`; `centre` defaults to its middle) and `gap` (mm
  between objects laid side by side, 5), and `material`: named in the model's metadata (`rulecad:material`) and as
  each filament slot's type (`filament_type` in `Metadata/project_settings.config`). `threemf(m)` passes a link's
  `material` on. A `bed`, `centre` or `gap` that is not a size in mm is refused, saying so.
- `stlFile([triangles, …], { name })`: a binary STL of parts given as triangles, the mesh `stl(m)` writes from a link.

### Changed

- Upgrading: no printed size moves. A 3MF's objects land in a different place on the plate. A call to `bambu3mf`
  with many large objects that used to write them all on one spot is now refused; pass a larger `bed`, or fewer
  objects.
