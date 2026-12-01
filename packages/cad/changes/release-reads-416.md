---
title: releases record and rebuild from everything a design reads
bump: minor
---
### Fixed

- A release could not be rebuilt when its design imports a file of its project: after `cad release home/lid` in the
  starter template, `cad check home/lid@0.1.0` (and export, diff and status) failed with "Cannot find module
  .../box.js". A release's folder in `.versions/` now holds its files at the paths they have in the workspace, with the
  files its code imports, so it builds as it did.
- A release was rebuilt with today's rule sets: `loadRuleSet(name, dir)` read the workspace's copy whatever folder it
  was given, so `cad values home/box@0.1.0` gave the wall from a line width measured since, and `cad diff` and
  `cad status` never saw a rule change. A release now reads its own rule sets, as its tag holds them, for its "uses",
  for `v.fixings` and for `v.frames`, and the project's material and printer as they were.
- A changed helper, thread set or object read through "uses" left a released part "up to date". `cad status`,
  `cad diff` and `cad release` now compare every file the release read besides the design's own: an edit to one is a
  patch (`projects/home/objects/box.js changed`, `rules/m3.json changed`, `now reads rules/m3.json`), and an object
  read through "uses" is rebuilt for the release as its tag holds it, so a box released wider since asks the lid for a
  release. A design drawn with `v.fixings` reads every rule set in `rules/` (any of them may hold its threads or
  material) and the project's material and printer, so an edit to any of those asks for its release too.

### Added

- A release commits, and its tag names (a line `reads: {…}`), what its build read besides the design's own files: the
  files its code imported, whether it drew with `v.fixings` or `v.frames` (then the workspace's own rule sets those
  read, and the project's `project.json`, are committed with it), and the files of the objects it reads.
- `build()` returns `reads`, that record; `readTexts(d, reads)` gives the text of each of those files; `inRelease()`
  in `lib/versions.mjs` gives another object as a release has it. `framesContext()` and `fixingsContext()` also return
  the files they read. The build cache's format moved on (a build says whether it used `v.frames`).

For someone upgrading: `cad status` may report released parts as changed for the first time, where a helper, a rule
set or an object they read changed since; release them, or put the file back. A release made before this is rebuilt
with the files its code imports by a path and with its own rule sets, so an old release exports its own geometry,
not today's: an exported size moves where a rule was measured again since. The first build of each design after the
upgrade is made afresh. A release's folder in `.versions/` has a new layout: one written by an earlier version, or from a tag since made
again, is made afresh.
