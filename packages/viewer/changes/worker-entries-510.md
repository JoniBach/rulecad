---
title: a dropped STL is checked through printcheck's own worker entry
bump: patch
---

### Changed

- A dropped STL's print check runs through `@rulecad/printcheck`'s own Web Worker entry (copied into
  `site/printcheck/` by the build), in place of the page's own `site/check.mjs`, which is gone. The page shows the same
  findings, the quick checks first, as before. A model dropped while another is still being checked now stops that
  one's check, so its findings can no longer arrive over the new model's.

Upgrading: a page hosted from this package needs nothing new. No check passes or fails differently, and no printed size
moves.
