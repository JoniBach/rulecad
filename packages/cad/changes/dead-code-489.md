---
title: unused names and silent error handling tidied, with no change in behaviour
bump: patch
---

### Changed

- Names the code set and never read are gone, and every place that deliberately ignores a failure (a cache that can't
  be written, a rule set that isn't there) now says in a comment why that is safe. No printed size moves, and nothing
  a design or a check does changes. cad keys its caches on its own code, so the first build after upgrading makes
  cached results once again; they come out the same.
