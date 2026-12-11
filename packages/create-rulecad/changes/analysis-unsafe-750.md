---
title: The new workspace's AGENTS.md says what to do when an analysed part is predicted to break
bump: patch
---

### Changed

- A new workspace's `AGENTS.md` (the cad package's, copied in) now says that `cad check`'s warning that an analysed
  part is predicted to break (`fea.strength`, a safety factor under 1) is to be reported and put right, with a
  stronger part or a smaller load and then a `min_safety`, never by lowering the load to pass. Upgrading: nothing to
  do; an existing workspace keeps its own copy. No printed size moves.
