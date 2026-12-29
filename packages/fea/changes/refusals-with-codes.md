---
title: a refusal's stack starts at the function that refused
bump: patch
---

### Fixed

- The stack of an error made by `refuse` starts at the function that refused, not in `refuse` itself. A stack keeps ten
  calls, so there is room for one more of the caller's (#1002).

### Printed sizes that moved

- None.
