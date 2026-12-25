---
title: the build page says of a printed bolt what cad order says
bump: patch
---

### Fixed

- A link's build page said of a printed bolt only "to 0.2 N m", as of a steel screw done up with a key, where
  `cad order` says "to 0.2 N m and no further (a printed bolt, turned by hand, not tightened)". The page kept its own
  copy of cad's sentence and the copy had fallen behind. Both now write with one function, `fastenerText` in
  `@rulecad/model-link` (copied into `site/model-link/` with the rest), so the two cannot differ again (issue #589).

Upgrading: a page hosted from this package needs nothing new; links already shared show the fuller sentence when
opened on the new page. No printed size moves.
