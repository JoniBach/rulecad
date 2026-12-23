---
title: Solids and outlines typed by name
bump: patch
---

### Fixed

- The shape functions that gave a bare `object` now give a `Solid` (a JSCAD geom3) or an `Outline` (a JSCAD geom2),
  as `@jscad/modeling`'s types name them, with the numbers some carry beside them (`bearingSeat`'s `.seat`, a bore's
  `.bore` and `.clearance`, a plug's `.overmould`). Both types are exported from `@rulecad/shapes`.

Upgrading: nothing to do in JavaScript. TypeScript code that read these as `object` now sees them typed. No shape
changes, and no printed size moves.
