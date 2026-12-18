---
title: the overlap test is fast for nested parts and long panels, and a corner on a surface is a touch
bump: patch
---

### Fixed

- `overlapAt` and `closestAt` no longer count a corner lying on the other solid's surface as inside it. A lid exactly
  the size of its cavity, a pin resting on the floor or against the roof of a hollow, and solids turned to meet face to
  face were reported as overlapping (`overlap: true`) although they share no volume; they are now a touch (gap 0, no
  overlap). A corner counts only where it lies more than 0.000001 mm inside the other solid.
- The overlap test is much faster where one part sits inside another's box: each solid is cut into triangles once,
  not once per corner, and its corners are tested with the ray grid the face test already used. A pin in a hollow
  housing (about 6,700 + 13,400 triangles) took over a minute and now takes well under a second.
- The search for crossing edges files triangles in cubes sized to them, as the gap search does, and keeps a triangle
  that would fill more than 512 cubes in a list every search reads. A small box through a 2 m panel took 4 s and now
  takes a few milliseconds.

Upgrading: nothing to change. Every other answer is the same; no printed size moves.
