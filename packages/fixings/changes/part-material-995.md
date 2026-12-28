---
title: a snap pin pushes in as its own plastic bends
bump: patch
---
### Fixed

- `pinModel` of a snap pin works out its push and its pull from the pin's own plastic (`pinMaterial`), as it already did
  the strain. It read the part's: a PLA pin in a PETG part was said to push in at 54.6 N, and is now said to at 80.8 N.
  Nothing moves where the two are the same, and no printed size moves.
