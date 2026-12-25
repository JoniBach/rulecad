---
title: a motor's model and its mount in named steps
bump: patch
---
### Changed

- `motorModel()` and `mountModel()` are cut into named steps, with the same answers (#886). A rule set of your own with
  no figures at all is refused naming the figure it lacks, where it stopped with an error of the program's own.

Upgrading: nothing to change; no printed size moves and no finding changes.
