---
title: a lamina with many booleans no longer holds gigabytes of memory
bump: patch
---
### Fixed

- Checking a large `lamina` mechanism takes far less memory (#809). Each 2D boolean, offset and area left some of its
  lists of points in the memory of manifold-3d, the library that works them out, whose JavaScript never frees them:
  over the thousands a large mechanism takes, that came to about 2 GB for the kit's in-line launcher. They are now
  freed as each operation ends. No finding changes and no printed size moves.
