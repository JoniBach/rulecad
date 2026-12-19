---
title: the package's code is split into modules, one for each part of the format; the names it gives are the same
bump: patch
---

### Changed

- `model-link.mjs` was one file of over 2,000 lines. It is now a module that gathers the package's others, each for one
  part of the format or of what is made from it: `model.mjs` (a model's corners, triangles and parts), `codec.mjs` (a
  model as a link and back), `nodes.mjs`, `fields.mjs` and `fields-machine.mjs` (the table of a link's fields),
  `read.mjs` (a link read against the table), `fab-zip.mjs` (a board's fab zip), `motion.mjs` (joints),
  `files.mjs` (file names, STL and the 3MF of the parts picked), `mesh.mjs` (a part mended for a slicer),
  `bambu3mf.mjs` (Bambu Studio's 3MF) and `zip.mjs`. Every name `@rulecad/model-link` gave it still gives, doing the
  same; a new test holds the list. The package still runs in a browser, with nothing from Node.

**Upgrading:** nothing to change when you import `@rulecad/model-link`. If you copied `model-link.mjs` alone into a
site of your own, copy every `.mjs` file of the package beside it now (the viewer's build does). No printed size
moves.
