---
title: simulate's documentation lists only what it reads
bump: patch
---

### Changed

- `simulate()` no longer lists a `force` option: it never read one. The most a hand pulls or pushes is read by
  `lamina()` from `physics.force` in its spec, as before. Its documentation was also written twice; it is now once,
  above the function. A comment in bent.mjs that described a second, finer solve the code does not do now says what
  it does: one solve, with lamina deciding whether the peak sits in a sharp corner. Names set and never read are
  gone, and an unused helper (`nearest`) is deleted. No printed size moves, and nothing a design or a check does changes.

Upgrading: a call that passed `force` to `simulate()` still works, and is the same as before without it.
