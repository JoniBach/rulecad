---
title: a cut list in a link must give its kerf and trim
bump: minor
---

### Changed

- A link's build page is now refused, when the link is made (`encode`) and when it is read (`decode`), if its cut list
  lacks the saw's `kerf` or the `trim` under `list.cut.rules`. The model page reads both to write the cut list, and a
  link without them passed the check and then failed on the page ("Couldn't make this part of the page"). Every link
  `cad` makes carries both, so none of those is affected; a link written by another program must give
  `rules: { kerf: { value }, trim: { value } }` with its cut list.
- The table a build page is checked against, `BUILD_SECTIONS` in `fields-machine.mjs`, is exported from that module,
  and a test in `@rulecad/viewer` now holds it to what the page's build page takes apart, both ways: nothing the page
  takes apart goes unchecked, and nothing the page has stopped reading stays required (issue #657). That test found
  the kerf and the trim.

Upgrading: nothing to change for links made by `cad`. No printed size moves.
