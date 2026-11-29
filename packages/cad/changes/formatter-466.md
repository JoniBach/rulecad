---
title: the kit's code is laid out by a formatter, so cached builds are made again once
bump: patch
---

### Changed

- Every module of the kit is now laid out by a formatter (Prettier): long lines are broken up and quotes made the
  same, and nothing the code does has changed. cad keys its caches on the code of the packages it runs, so the first
  build after upgrading makes every cached result once again: each object's build, a lamina's slow stages, an
  optimisation's densities and its analysis, gear meshes and boards. The results are the same as before.

Upgrading: the first `cad build`, `cad check` or `cad optimise` in a workspace takes as long as a build from nothing.
A board released before this version is recorded with the board engine's old code, so `cad versions` may say its
engine changed. No printed size moves.
