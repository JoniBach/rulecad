---
title: unused names removed and ignored failures explained
bump: patch
---

### Changed

- Names the code set and never read are gone, and each place that ignores a failure (a route that is tried another
  way, a cache that can't be written) says why in a comment. No printed size moves, and nothing a design or a check
  does changes.
