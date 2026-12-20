---
title: A 3D result's surface is a closed solid even where the part touches itself along an edge
bump: patch
---

### Fixed

- Where a solid result touched itself along an edge (two solid cells meeting only at an edge on the grid's faces,
  common on an all-or-nothing result), `surface` joined the two pieces of surface that meet there: two faces took
  the edge the same way round, and the slivers beside it (triangles with no area) were left in place. Slicers read
  such a file as not a closed solid and mend it each in their own way, so what printed could differ from what was
  checked. Of 20 seeded all-or-nothing grids, 15 drew such edges (issue #860).
- Now the two pieces are kept apart, each with corners of its own in the same place, so every edge is taken by one
  face each way round, and the slivers beside them are taken out like any other. A flat sliver whose short edge
  can't be collapsed without folding the surface is flipped instead, and a flat tetrahedron left by itself, which
  encloses nothing, goes whole.

Upgrading: nothing to do. No corner moves, so nothing printed moves; the mesh can have a few more corners (one more
for each piece that met another at a point), and pieces that met only along an edge are now separate
pieces of the mesh, as they are when printed.
