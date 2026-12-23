---
title: README examples run as written
bump: patch
---

### Fixed

- Every example in the README now runs as written: each imports what it uses (`extrudeLinear` came from nowhere), and
  those that read rule sets get them as plain values in four lines (`resolve` from `@rulecad/variables`), shown in a new
  section, "The kit's rule sets as plain values". The bearing seat reads `v['bearing-608']` (the set's name; the README
  said `v['608']`), and `ops()` is shown with `await`, as it returns a Promise (#431).

Upgrading: nothing to change; no printed size moves.
