---
title: a dropped STL is checked beside the page, so the page keeps answering
bump: patch
---
### Fixed

- Dropping an STL ran the quick print checks on the page itself before the model was shown, so a large or open mesh
  (a downloaded file with holes) froze the tab for seconds, or minutes. All the checks now run beside the page: the
  model opens and turns at once, the list says "checking…" until the quick checks come, then "slicing it" until the
  whole check is in. Build the site with the `@rulecad/printcheck` release whose open-edge test is fast.

For someone upgrading: nothing to do. No printed size moves.
