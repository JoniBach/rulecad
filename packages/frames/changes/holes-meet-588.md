---
title: holes from two faces are checked where they meet
bump: minor
---
### Changed

- Two holes drilled into a beam from different faces that run into each other inside it now fail as `beam.op`: one
  down from the top and one in from the front at the same distance, or one from the top beside one from the bottom.
  Only holes on one face were compared before, so such a pair passed and the cut sheet went out with a thin or broken
  wall between them. Each hole is taken as the cylinder it cuts, to its own depth; the finding names both holes,
  where along the beam they meet and how far to move one. Holes that share space only where the section has no metal
  (in a tube's hollow, inside an end bore) pass, as does a hole wholly inside a wider one from the opposite face.

### Added

- `cross: true` on an `access`, `drill` or `counterbore` operation says the hole is meant to cross one from another
  face. Two holes that both say it pass; one that says it and one that does not still fail. A blind join's key hole
  says it, so two blind joins at one height on an upright (a beam across and a beam along, as in every generated box)
  pass as before.

Upgrading: a beam whose own `ops` drill two faces at one place may now fail where it passed. Move one hole along the
beam by what the finding says, or give both `cross: true` if they are meant to meet. A hole of your own written at a
blind join's place (in place of the join's) needs `cross: true` where it crosses another join's. This is a minor, not
a patch, because it can newly fail a design. No printed size moves: nothing printed is drawn differently.
