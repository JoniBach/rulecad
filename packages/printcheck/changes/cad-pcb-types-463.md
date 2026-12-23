---
title: widest and ledges declare what they take and give
bump: patch
---

### Fixed

- `widest` was declared to give a number but gives `null` when nothing holds the underside up; it is now declared
  `number | null`. Its `held` (and `ledges`') was declared to take one edge, `[a, b]`, but is called with the two
  points, `held(a, b)`; it is now declared so.

Upgrading: a TypeScript caller of `widest` handles `null`, and a `held` written to the old declaration takes `(a, b)`.
JavaScript callers change nothing. No finding changes.
