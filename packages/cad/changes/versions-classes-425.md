---
title: cad release suggests a bigger bump for a narrowed interface range or a changed rule set list
bump: patch
---

### Changed

- `cad release` now suggests major when an interface variable's tweak range loses values, and minor when one only
  gains values or a rule set is added to the object's `uses`; a rule set dropped from `uses` is a patch with its own
  reason, where it used to count as no change (`@rulecad/versions`).

For someone upgrading: a release you would have made as a patch may now be suggested as minor or major. No printed
size moves.
