---
title: a sandboxed design can no longer import its way out of an allowed package
bump: patch
---
### Fixed

- A design in the sandbox can no longer climb out of a package it may import. The import filter checked only that an import began with an allowed package's name, not where it led, so `@jscad/modeling/../../graceful-fs/graceful-fs.js` handed a design a module that reads files, and a longer climb loaded any file of the workspace outside the design's project, which was free to import the network. An import of an allowed package must now name a file by its plain path in the package (no `..` or `.` folders, no `node_modules` folder, backslashes or `%`), and the file it finds must lie in that package's own folder, as rulecad finds it, or in the design's project. Anything else stops the build with a `design.sandbox` message naming the import.
- Upgrading: nothing to do for designs that import `@jscad/modeling` or a file in it by its path (`@jscad/modeling/src/primitives/index.js`), or the other allowed packages by name: none of the kit's own designs changes. A design whose import of a package goes through `..` is refused: name the file by its path inside the package. A design whose project holds its own copy of an allowed package keeps working; one that reaches a package through a link out of the project to some other folder, or a copy outside the project that is not the one rulecad itself uses, is refused: the message says where the import led and which copy rulecad uses (`npm ls <package>` lists the copies a workspace has). No printed size changes.
- The README's Sandbox paragraph now lists `@rulecad/frames`, which designs could always import.
