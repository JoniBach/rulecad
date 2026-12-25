---
title: fewer slow finite-element checks, and fewer notes that say so
bump: patch
---

### Fixed

- The finite-element checks of a printed clip, a link and a motor's mount are quick on a part whose count of cells
  halves only once or twice, such as 50 × 26 × 26 (`@rulecad/fea`), so the note `fea.slow` is no longer given for it. A
  part so long and thin, with so many cells, that it is still slow keeps the note, which now says that larger cells are
  quicker.

Upgrading: nothing to change. No check passes or fails differently, and no printed size moves.
