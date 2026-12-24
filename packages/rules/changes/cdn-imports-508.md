---
title: loads from CDNs
bump: patch
---
### Added

- Every rule set (and the vocabulary and the outlines) also comes as a `.mjs` module beside its `.json`, with the
  same figures as its default export: `import m3 from '@rulecad/rules/m3.mjs'`. A module loads from esm.sh and
  jsDelivr, which cannot hand on a `.json` file imported as JSON. The modules are made from the `.json` files, and a
  test fails when one is out of step.

Upgrading: nothing to change; the `.json` files and their paths are as they were, and no printed size moves.
