---
title: every gear kind in one table
bump: patch
---
### Changed

- What sets an outer gear, a ring and a rack apart is now read from one table by `mesh()` and `printable()` too, as
  `contact()` and `diagram()` already did, rather than from checks of the kind's name all through them (#886). Both are
  called as before and answer the same.

Upgrading: nothing to change; no printed size moves and no finding changes.
