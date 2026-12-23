---
title: The seal function's type matches shapes
bump: patch
---

### Fixed

- `seal` is typed as returning a `Solid` (a JSCAD geom3), the same as the copy in `@rulecad/shapes`, which this file
  is kept line for line with.

Upgrading: nothing to do in JavaScript. TypeScript code sees a typed solid instead of `object`. No printed size moves.
