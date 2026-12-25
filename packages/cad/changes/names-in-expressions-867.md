---
title: assembly expressions read names with hyphens
bump: patch
---

### Fixed

- An assembly's expressions (positions, joints, fits, loads, poses, a task and a gait) read a rule set whose name has a
  hyphen or starts with a digit (`pla-prusament.density`, `28byj48.shaft_diameter`), and an item whose id has a hyphen
  (`far-post.h`, a repeat's `key-0-1.lift`), as a design's own variables read such a rule set. Before, the hyphen was
  read as a minus, and the check stopped with a message that did not say why. An object's anchors and analysis, an
  optimisation problem's figures and the edits (`cad set`, `cad add`) read them the same way (issue #867).
- A joint's error (`errors`) that reads `28byj48.<rule>` is of that rule's kind in the task's error report, rather than
  always an estimate.

Upgrading: nothing to change. An expression that worked before gives the same figure, and no printed size moves.
