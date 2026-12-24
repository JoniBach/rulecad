---
title: rule sets load on demand
bump: minor
---
### Changed

- motors loads its motor and driver sets when asked, not all as it starts. `await load(['nema17'])` before
  `motorModel('nema17')` loads the motor and, in @rulecad/fixings, the thread its mounting screws take; the calls stay
  as they were, not async. A call on a motor or a driver not loaded yet is refused with the new code
  `rules.not-loaded`, naming the load to make. `motors()` and the variant names a motor is found by read the
  package's index and need nothing loaded.

### Added

- `load(names)`, `isLoaded(name)` and `ruleSets(part)`. `load()` loads every set, `load(['motor'])` every motor. A name
  motors reads no set by is refused with `rules.unknown`, and nothing is fetched.

Upgrading: add `await load([...])` (or `await load()` once) before the calls, or use @rulecad/cad, which loads every
set before a design runs. The figures are the same, so no printed size moves.
