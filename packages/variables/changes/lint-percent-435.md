---
title: The raw-number check reads a percentage in a message as a conversion
bump: patch
---

### Fixed

- `lint` listed the 100 in a message such as `` `the spring sees ${(strain * 100).toFixed(1)}% strain` `` as a
  measurement that should be a variable, so a design that put a percentage in its error messages failed `cad check`
  (the kit's own launcher magazine did, from 2026-11-07 until it was rewritten). A 100 multiplied inside a template's
  `${…}` that a `%` follows straight after is now read as turning a share into a percentage, and passes. Any other 100,
  and every other number in the same `${…}`, is still listed.
- Upgrading: nothing to do. A design that failed only on such a percentage now passes. No printed size moves.
