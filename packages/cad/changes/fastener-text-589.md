---
title: cad order's fastening sentence is shared with the model page
bump: patch
---

### Changed

- The sentence `cad order` and a frame's build steps print for a fastening (its fit, screws, key and how tight) now
  comes from `@rulecad/model-link`'s `fastenerText`, the function the model page's build page writes with too, so a
  shared link says of a printed bolt what cad says (issue #589). cad's words are unchanged, and `lib/order.mjs` still
  gives `fastenerText`, the same function.

Upgrading: nothing to change. No check passes or fails differently, and no printed size moves.
