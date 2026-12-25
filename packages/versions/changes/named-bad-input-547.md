---
title: compare names what a snapshot lacks
---
### Fixed

- `compare` given a snapshot without its `object`, `entries` or `js` says which snapshot and what it lacks (#547), not a
  TypeError.

Upgrading: nothing to change. The same snapshots compare as before, and no printed size moves.
