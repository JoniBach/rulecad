---
title: frame.size says which members its stress limit could not check
bump: patch
---
### Fixed

- `frame.size` held the frame's members to the stress limit, but passed over, without a word, those with no strength
  or no section modulus: each join's rigid link, each panel, a beam whose alloy gives no strength. Its finding read as
  if every member's stress had been checked. `cad check` now says them once, as `frame.size.unchecked` (info): "the
  stress limit does not reach 12 join links (no strength and no section modulus): their stress is not checked by the
  sizing". `cad frame --size` prints the same under its limits, and `--json` lists them as `unchecked`, each
  `{ member, why }`.

Upgrading: a check of a frame with `frame.size` gives one more information finding; nothing fails or warns that did
not before, and no printed size moves.
