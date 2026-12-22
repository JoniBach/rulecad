---
title: shaftBore() and plainBearing() are typed with their what option
bump: patch
---

### Fixed

- `shaftBore()` and `plainBearing()` are typed with `what`, the name their messages start with (a caller's own, as
  a motor's bore gives it): they read it all along, but their types left it out, so the published types failed to
  compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.
