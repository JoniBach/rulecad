---
title: the README example loads its screw set
bump: patch
---

### Changed

- The README's nut-trap example now loads the M3 rule set (`await load(['m3'])`) before it draws, because
  `@rulecad/fixings` reads its rule sets when asked (#509).

Upgrading: nothing to change; no printed size moves and no finding changes.
