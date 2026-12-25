---
title: A mounting hole's unknown thread keeps @rulecad/fixings' refusal code
bump: patch
---

### Changed

- `mountHole` given a thread `@rulecad/fixings` cannot read is refused in the words it always had, now carrying
  fixings' code, field and value (`fixings.name` for a thread it has no rule set for).

Upgrading: nothing to do. No printed size moves.
