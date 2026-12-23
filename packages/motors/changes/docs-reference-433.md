---
title: every export described
bump: patch
---

### Fixed

- `codes`, the finding codes in `@rulecad/motors/codes`, says what it holds in its JSDoc. Every export now has a
  sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).
- A test holds the README's own mount, a NEMA 17 in a 5 mm plate, to what it says: it prints motor face down
  (`mount.printable` names the pose) with no bridge, ledge or underside in mid-air.

Upgrading: nothing to change; no printed size moves and no finding changes.
