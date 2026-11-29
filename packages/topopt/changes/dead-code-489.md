---
title: dead code removed and documentation put back on its functions
bump: patch
---

### Changed

- `lift()`, a function nothing called, is deleted (`settle()` fills downward bumps with `fill()`, and the comment
  above it now says so). The documentation of `discretise()` and of `model()` sat above other code, so editors and the
  generated types showed it on the wrong thing; each is now directly above its function. No printed size moves, and
  nothing a design or a check does changes.
