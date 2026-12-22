---
title: inside(faces, point), the shape first as every library has it
bump: minor
---

### Changed

- `inside` takes the solid first and the point second, `inside(faces, point)`, as every library's `inside` does
  (#490). The old order, `inside(point, faces)`, is still read for one release: a point is a list of numbers, and a
  solid's faces never are, so the two cannot be mistaken.

Upgrading: nothing breaks; move calls to `inside(faces, point)`. No answer changes.
