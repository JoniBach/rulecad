---
title: a refusal shows any value, and its stack starts at the function that refused
bump: patch
---

### Fixed

- A refusal that shows a value JSON can't hold (a BigInt, an object that holds itself) shows it, or says it can't. It
  stopped with a JavaScript error instead of the refusal (#1002).
- A refusal's stack starts at the function that refused, not in the helper that throws it. A stack keeps ten calls, so
  there is room for one more of the caller's.

### Printed sizes that moved

- None.
