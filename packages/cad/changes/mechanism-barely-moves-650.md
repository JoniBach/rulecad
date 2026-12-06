---
title: cad optimise warns when a mechanism it made barely moves
bump: patch
---

### Fixed

- `cad optimise` on a mechanism (a problem with an `output`) printed how far its output moves and nothing more, so a
  layout that barely moves, which keeps any stress or strain limit, looked like a good result. It now prints a warning
  when topopt says the mechanism barely moves (its output, as made, travels less than the first step moved it), with
  what to try; `--json` gives `mechanism.firstTravel` and `mechanism.barelyMoves`.

For someone upgrading: nothing to do; a mechanism that moves as it should prints as before. No printed size moves.
