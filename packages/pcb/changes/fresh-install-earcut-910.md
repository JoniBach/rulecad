---
title: a fresh install of pcb exports a board's KiCad files
bump: patch
---

### Fixed

- In a new workspace, `cad export` of a board wrote the fab zip and then stopped with "Cannot find package 'earcut'",
  writing no KiCad files, and `cad check` skipped KiCad's design-rule check with a warning (`pcb.kicad.failed`). The
  library that writes KiCad's files needs `earcut` (a package that cuts outlines into triangles) but does not name
  it, and since pcb 0.13.0 stopped installing tscircuit nothing else brought it in. pcb now names it among its own
  dependencies, at the range that library was built with (`^3.0.2`): one more small package (about 130 kB) installed
  with pcb.

Upgrading: update pcb (`npm install @rulecad/pcb@latest` in the workspace). Anyone who installed `earcut` by hand to
get round this can leave it or remove it. No board or printed size moves.
