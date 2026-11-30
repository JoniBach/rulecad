---
title: a build follows the files its design imports
bump: patch
---
### Fixed

- A design may import files of its own project (the starter template's `lid.js` imports `./box.js`), but the build
  cache knew only the design's own file: after a helper was edited, `cad check`, `cad export` and every other command
  used the part as it was before, from `.cache/builds/`, without a word, until that folder was deleted by hand. A kept
  build now lists the files of the project its design imported (and the files those import), with a hash of each, and
  is used only while each reads the same; an edit to any of them rebuilds the design. A design run in the tool's own
  process (a trusted workspace) is loaded afresh when one of its helpers changes, where a program that keeps running
  and builds again (one using the library, an editor's server say) used to keep the helper as it first read.
  `build()` now returns `imports`: those files, as paths inside the workspace.
- A trusted design that imports a file the tool cannot read as one of the workspace's (a file outside the workspace,
  or one reached through a link that leads out of it) is built afresh each time rather than kept, so it is never
  served stale.

For someone upgrading: the first build of each design after the upgrade is made afresh (the cache's format moved on),
and designs that share a helper rebuild after it is edited. No printed size moves, except where a part was stale.
