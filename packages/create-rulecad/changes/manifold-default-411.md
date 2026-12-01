---
title: New workspaces build with Manifold
bump: minor
---
### Changed

- A new workspace lists `manifold-3d` in its package.json and sets `"engine": "manifold"` in its cad.config.json, so
  its designs' booleans run in Manifold (faster, and watertight where JSCAD's unions can leave seams that read as
  overlaps). The first `npm install` is larger. Where `manifold-3d` is missing, cad builds with JSCAD and says how to
  install it.
- So a workspace made with `--machine arm` or `--machine leg`, most of whose objects ask for Manifold by name, has
  the engine they need: before, its first `npx cad check` stopped with "the manifold engine needs manifold-3d".
- AGENTS.md says how the engine is chosen, and that an overlap finding naming Manifold is settled by doing what it
  says (installing it, or building the part with it), not by widening a bore.

For someone upgrading: an existing workspace is unchanged; to use Manifold there, `npm install manifold-3d` and add
`"engine": "manifold"` to cad.config.json. A design built in Manifold can differ a little from its JSCAD mesh (fewer
seams); no printed size moves.
