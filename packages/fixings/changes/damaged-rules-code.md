---
title: a damaged install of the rule sets is refused with a code
bump: patch
---

### Fixed

- When a rule set's module holds another set, or none, `load` refuses it with the code `rules.damaged`, the field `name`
  and the set's name. It threw a plain error with no code. The words are the same: reinstall `@rulecad/rules`. The
  `load` of `@rulecad/frames` and `@rulecad/motors` gives the code too (#1002).

### Printed sizes that moved

- None.
