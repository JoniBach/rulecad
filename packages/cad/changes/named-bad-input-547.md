---
title: a padded STL is read
---
### Fixed

- `cad measure` reads a binary STL with a few bytes of padding after its last triangle (under 50), as the model page
  does (#547); it said "not an STL: no triangles found".

Upgrading: nothing to change. Files read before are read the same, and no printed size moves.
