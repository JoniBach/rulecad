---
title: Smaller build cache, pruned by size
bump: patch
---

### Fixed

- The build cache wrote every part three times over as JSON text (its polygons, its triangles and its solid), and was
  pruned only by the number of builds (800, on one run in twenty), so a few large parts could fill a disc: one
  workspace's `.cache/` reached 4.9 GB, one part 149 MB. A kept build now holds each part's corners once, as the exact
  numbers the build made, and each list of faces as lists of those corners. Nothing is rounded and nothing is worked
  out again when a build is read back, so every check reads the same numbers from a kept build as from a fresh one
  (a minus zero now too, which JSON text lost).
- The whole of `.cache/` (builds, stages, routes, the finite elements' results and the rest) is held to a size, 4 GB
  unless `"cacheSize"` in cad.config.json (megabytes) or `CAD_CACHE_SIZE` says otherwise. Before a run writes to the
  cache, the files least lately used go until it fits; the optimised layouts and their densities (`.cache/optimise`,
  `.cache/densities`), which take minutes to make again, go only once nothing else is left. A design's own folder of
  stages or routes left empty goes too. A file directly in `.cache/` (the overlaps, the links) is not removed.

Measured on one machine (warm: a build read back from the cache, in a fresh process; the median of five or more runs, or their range where it is within the timer's step):

| part | triangles | kept build before | after | warm load before | after |
|---|---|---|---|---|---|
| the starter soap tray | 452 | 106 kB | 27 kB | 10 to 15 ms | 10 to 16 ms |
| a block, ball and two holes | 22,948 | 9.0 MB | 1.8 MB | 261 ms | 138 ms |
| a 380-segment ball (read alone) | 143,640 | 51.9 MB | 10.7 MB | 1.45 s | 0.34 s |

For someone upgrading: the first check after upgrading builds every part once more, and removes the builds kept by
the older version. `.cache/` shrinks. No printed size moves, and no check's figure moves: the kept meshes are the
same numbers as before.
