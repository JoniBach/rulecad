---
title: A sandboxed design can no longer make a package it imports read a file for it
bump: patch
---

### Fixed

- Security: a design in the sandbox could read a file without importing it, so the import hook never saw the read. It
  set `Object.prototype.locateFile` (or changed `URL`) and asked for the Manifold engine (`ops('manifold')` from
  `@rulecad/shapes`) or a lamina mechanism (`@rulecad/flexures`); manifold-3d's loader, which takes the path of its own
  `.wasm` file from such an option, then read the file the design named, and the design got the bytes through a
  wrapped `WebAssembly.instantiate`. A plate or assembly file in the project's `assemblies/` folder read this way left
  the part stale after the file was edited under the same name (`cad check` and `cad export` kept the old size), and a
  file outside the project the sandbox may read (the workspace's `package.json`) was named neither in a release's
  record of what the design read nor by the raw-number check. A board design could do the same through the copper
  pour solver that pours a board's planes. Now the sandbox loads each of these before the design runs, and each is
  kept and never read again, so the design has nothing left to redirect; `@rulecad/shapes` and `@rulecad/flexures`
  also give manifold-3d's loader options that inherit nothing. The README's sandbox table, which says a design reads
  files only by importing them, is now true.
- Every kept build is made again once (the sandbox's runner is part of each build's key). Each sandboxed run takes a
  little longer to start: a few tens of milliseconds, and for a board about half a second more, as the copper pour solver is loaded too.
  Nothing a design builds changes; no printed size moves.
