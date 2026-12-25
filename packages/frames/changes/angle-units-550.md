---
title: the angles among the working figures are in deg
bump: patch
---
### Changed

- Three working figures, `BELT_DEFAULTS.line`, `DOOR_DEFAULTS.open` and `JIG_DEFAULTS.square`, give their unit as `deg`,
  as the rule sets write an angle; they gave `°`. The figures are the same.

Upgrading: nothing to change, unless a program of yours compares these units as text. No printed size moves.
