---
title: released with every release of the packages it bundles
bump: patch
---
### Changed

- The viewer's package.json lists the packages it copies into its site (`bundles`: model-link, printcheck and robots),
  and the release script now releases the viewer whenever one of them is released. Before, a new print check or robots
  release left the viewer's npm package holding an older copy under the same version. Nothing changes in the page; no
  printed size moves.
