---
title: shape is meshPieces
bump: minor
---

### Changed

- `shape(triangles)`, a part's pieces and its tips, is now `meshPieces`: @rulecad/pcb's `shape` is its board outlines
  (#490).

Upgrading: `shape` still works for one more release and is the same function; move to `meshPieces`. No finding
changes.
