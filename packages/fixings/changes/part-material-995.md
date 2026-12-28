---
title: a snap pin pushes in as its own plastic bends
bump: patch
---
### Added

- `@rulecad/fixings/internal`, the kit's own entry, gives `readMaterial` and `readMaterialName`: the screw check's way
  of reading a part's material name, so that `@rulecad/cad` reads it the same way.

### Fixed

- `pinModel` of a snap pin works out its push and its pull from the pin's own plastic (`pinMaterial`), as it already did
  the strain. It read the part's: a PLA pin in a PETG part was said to push in at 54.6 N, and is now said to at 80.8 N.
  Nothing moves where the two are the same, and no printed size moves.
