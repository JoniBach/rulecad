---
title: the cache is written whole, and only inside the workspace
bump: patch
---
### Fixed

- Only the build, stage and route caches checked that a file of the workspace's `.cache/` folder really lay inside the
  workspace before writing it. The rest (the remembered overlaps, the gears' contact, the finite elements' results for
  fittings, clips, links and motor mounts, assembly orders, optimised shapes and their densities, recorded runs,
  `links.json` and the links files, the record of `AGENTS.md`) were written through whatever was there: a workspace
  cloned from someone else with `.cache/overlaps.json` as a link to a file elsewhere on your computer had that file
  overwritten by the first `cad check` that found an overlap. Every cache file is now written only where it, and each
  folder on its way down from the workspace, is a plain file and plain folders; where one is a link the result is
  simply not kept (that work is done again next time). `cad link` prints the links where it can't keep them in
  `.cache/links/`.
- A cache file was written in place, so a run stopped part way through (Ctrl-C, a time limit, a full disc) left it cut
  short, and every later build of that part failed with "Unexpected end of JSON input" until the file was found and
  deleted by hand. Each is now written to a new file beside it and renamed over it, so it is there whole or not at
  all; and a kept file that does not read as JSON is counted as not kept, removed, and made again.

For someone upgrading: nothing to do. A workspace whose `.cache/` holds a file cut short by an earlier version mends
itself on the next run. Each optimised problem (`cad optimise`) is worked out once again after the upgrade, as the code
that reads and keeps its results is part of what its densities are kept by. No printed size moves.
