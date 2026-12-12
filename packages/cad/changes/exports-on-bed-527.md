---
title: Exports stand centred on the bed and name the design's material, and cad export --stl writes an STL
bump: minor
---

### Fixed

- `cad export` moved a design's own origin to the bed's centre, so a part drawn from its corner hung off the plate (a
  35 × 200 × 48 mm part from 0 spanned y 128 to 328 on a 256 mm bed) although `cad check` said it fit. Each object
  now stands on the bed (its lowest point at z = 0) with its middle at the bed's centre, on the project's printer's
  bed (its `bed` rule; 256 mm without one). A plate (`cad plates`, a hand-made `kind: "plate"`, `cad kit`'s plates,
  the jigs of `cad beams --jigs`) keeps its layout, the whole centred; objects that overlap as drawn are laid side by
  side in rows 5 mm apart, and a set that cannot fit one bed is refused, saying so.

### Added

- `cad export <project>/<object> --stl` (and a plate) writes an STL instead of the 3MF, in `exports/`: every part as
  one mesh, where the design draws it, for PrusaSlicer, Cura and other slicers. In `cad help`.
- The 3MF names the design's material (its `"material"`, else the project's): as the model's metadata
  (`rulecad:material`) and as each filament slot's type in `Metadata/project_settings.config`. A design with no
  material named anywhere gets neither.

### Changed

- Upgrading: no printed size moves. Exported parts land in a different place on the plate (centred, standing on it),
  so a 3MF exported again differs from the last one; a plate's parts keep their places relative to each other.
