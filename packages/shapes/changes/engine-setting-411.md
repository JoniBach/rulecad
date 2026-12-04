---
title: The README names the workspace's engine setting
bump: patch
---
### Changed

- The README's "Booleans: JSCAD or Manifold" section names the third way a workspace chooses Manifold for `v.ops`:
  `"engine": "manifold"` in its cad.config.json, which @rulecad/cad now reads and a new workspace has. Nothing in the
  package's code changes, and no printed size moves.
