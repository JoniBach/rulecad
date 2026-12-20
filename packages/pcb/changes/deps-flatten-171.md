---
title: Shape geometry library 1.7.1
bump: patch
---

### Changed

- pcb, and the board checks it uses, now get @flatten-js/core 1.7.1 (was 1.6.14), the library that measures pads,
  tracks and outlines against each other. Its new releases fix how it tells whether a point is inside a shape where a
  shape's edge runs along the line it measures on, or has very short edges: a rounded pad could make it stop with an
  error. Boards come out as before: the 70 boards of pcb's tests give the same findings, their Gerbers are byte for
  byte the same, and the thin-picro module exports as the same board (its recorded fingerprint).

Upgrading: nothing to do. No board or printed size moves.
