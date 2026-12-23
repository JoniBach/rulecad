---
title: The README opens on a contents list
bump: patch
---

### Changed

- The README opens on a contents list of its sections, each linked by the anchor GitHub and npm give its heading
  (#438). `node scripts/contents.mjs` keeps the list in step with the headings, and a test fails when it falls behind.
  On the docs site the same sections can be linked by the same anchors, and the page makes its own list.

Upgrading: nothing to do. Only the README changes; no code, and no printed size, moves.
