---
title: Progress on long checks, lower memory on assemblies
bump: patch
---

### Changed

- A `cad check` that runs longer than two seconds now says what it is doing on one line of the terminal, without
  `--progress`: each item built, the overlaps part by part, each fit, the joints, the finite-element checks of the
  loads and the motors, each pose of a gait, the order of assembly. The line is cleared before the findings print,
  and before any other note (a rule set copied into the workspace), so each starts on a line of its own. Output sent
  to a file or a pipe, and `--json`, are unchanged: no line. `--progress` still shows the line anywhere, from the
  start, and now with the check's stages too.
- The first check of an assembly in a workspace (nothing kept in `.cache/overlaps.json` yet) says first, on the
  terminal, that it builds every part and takes minutes, that later checks are kept, and to check one part first.

### Fixed

- Checking an assembly in many poses (a leg's gait, an assembly's named poses) holds less memory: a part's faces in
  another pose are moved only when a check reads them. The leg machine's `cad check leg/stand`, with its parts already
  built, peaked at 943 MB and now peaks at 625 MB; the arm machine's first check stays under 1 GB with a 1 GB heap.

Upgrading: nothing to do. The findings are the same, word for word. A script that reads stderr from a terminal sees
the progress line; give `--json` or send stderr to a file to leave it out. No printed size moves.
