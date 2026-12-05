---
title: open-edge test fast on open meshes
bump: patch
---
### Fixed

- The closed-solid test (`seams()`, behind `print.closed`) compared every open edge with every other edge, and with
  every triangle, so a mesh with holes or many T-junctions took minutes: a 40,000-triangle block with 1,224 open edges
  took three minutes, and large parts from booleans stalled `cad check`. Each open edge is now measured only against
  the edges and faces near it, found in a grid: that block takes about a second. The counts of gaps, T-junctions and
  hairline seams are the same as before.

For someone upgrading: nothing to do. No finding changes and no printed size moves; checks of open or boolean-heavy
meshes finish in seconds.
