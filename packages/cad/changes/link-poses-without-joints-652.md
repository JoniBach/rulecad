---
title: cad link makes a link for an assembly with poses and no joints, such as the bench's tray-fit
bump: patch
---

### Fixed

- `cad link` (and `cad show`) of an assembly whose poses change its parts' shapes but that has no joints, such as
  the bench's `flexures/tray-fit` (a tray flat as printed and folded), stopped with "Cannot read properties of
  undefined (reading 'part')" and gave no link. The link now carries the assembly's poses, with each part's shape in
  each pose, so the page shows a button for each pose and draws the parts as they are in it. Nothing moves on a
  slider, as the assembly has no joints.

For someone upgrading: nothing to change. An assembly with no joints whose poses change no part's shape links as
before. No printed size moves.
