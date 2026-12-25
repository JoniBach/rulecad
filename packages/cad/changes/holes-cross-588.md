---
title: a beam's holes can say they are meant to cross
bump: minor
---

### Added

- An `access`, `drill` or `counterbore` operation on a beam takes `"cross": true` in an assembly file: the hole is meant
  to cross one drilled from another face, which says so too.

### Changed

- `cad check` fails a beam (`beam.op`) whose holes from two different faces meet inside it, as `@rulecad/frames` now
  does. A blind join's key hole says it may cross, so a generated frame's joins pass as before (#588).

Upgrading: where a beam's own `ops` drill two faces at one place, move one hole along the beam by what the finding
says, or give both `"cross": true`. No printed size moves.
