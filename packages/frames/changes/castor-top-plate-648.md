---
title: a castor's top plate, and its bolts said by the generator
bump: minor
---
### Added

- `castorPlate(m, { part: 'castor' })` draws the top plate of the castor a castor plate carries, against the plate, as
  thick as the model's `top` and drilled for its four bolts: a stand-in for the bought part, for a check to follow the
  bolts through. `part: 'plate'`, the default, is the printed plate as before.
- A generated frame's `ends` on castors have `bolts`, `{ screw, count, washer }`: the bolts that hold each castor.

Upgrading: nothing to change. No printed size moves.
