---
title: cad check reads the files a design imports for raw numbers
bump: minor
---

### Changed

- `cad check`, the check of a board, and `cad release` read the files of the workspace a design imports (a helper
  beside it, and whatever that imports) for raw numbers, as they read the design: each number is named by its file and
  line (`numbers in projects/demo/objects/parts/helper.js, which held.js imports, that should be variables: line 3:
  45`). They read only the design's own .js before, so a measurement moved into a helper was never seen. The pass says
  how many files it read. A .json file a design imports is data, not code, and is not read for raw numbers.
- They also find what `@rulecad/variables` now finds: sums made of 0, 1 and 2 alone (`(2 + 2) * 2`), and numbers after
  a regex literal, which were missed.

### Added

- Generated data: a file a script wrote (a spring's shape the beam solver found) may say so on its first line, naming
  the script by its path from the file: `// generated: ../shape-hinge.mjs wrote this, …`. Its numbers are let through
  when that script is a file of the workspace and names the file it writes (other than by importing it); otherwise the
  file is checked as one written by hand, and the finding says why the line didn't count. The kit's launcher's three
  shaped springs carry the line, and its scripts write it.

For someone upgrading: a design whose helpers hold raw numbers now fails `cad check` and is refused by `cad release`,
with each number's file and line: name them as variables in the design's .json (a helper reads them from the `v` it is
handed), or, for data a script made, give the file the generated line. The kit's examples were put right the same way
(the launcher's in-line action, its fit test, magazine and action, the gear sampler and the lever plate, with new
variables in inline.json, fittest.json and sampler.json); no printed size moves.
