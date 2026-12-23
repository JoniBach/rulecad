---
title: Models and solids typed by name
bump: patch
---

### Fixed

- The part functions that gave a bare `object` now name what they give: each `...Model` function a `FrameModel` (its
  kind, name, title, figures and findings, and the fields of its own its README entry names), each solid function a
  `Solid` (a JSCAD geom3, as `@jscad/modeling`'s types name it), and those that give a solid with its model beside it
  `Solid & { model: FrameModel }`. Both types are exported from `@rulecad/frames`.

Upgrading: nothing to do in JavaScript. TypeScript code that read these as `object` now sees their fields, and may see
new errors where it relied on `object`. No model, figure or finding changes, and no printed size moves.
