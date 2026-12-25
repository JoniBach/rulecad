---
title: the package ships its CHANGELOG.md
bump: patch
---

### Fixed

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.
