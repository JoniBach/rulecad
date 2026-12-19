---
title: the model page can be used by keyboard and screen reader, and its muted text is easier to read
bump: minor
---

### Added

- Every part in the parts panel can be reached with Tab: each row's name is a button, and Enter or Space picks the
  part, or opens a kind of part to its copies. The show toggle (the dot), the download tick and the style button of
  each row are named for the part, and the show toggle says whether the part is shown, so a screen reader announces
  them. After a toggle is used, the keyboard stays on it.
- The model can be turned by keyboard: Tab reaches it, the arrow keys turn and tilt it, and plus and minus zoom in and
  out. Reset view puts the zoom back too.
- On a phone, Tab reaches the grip between the model and the info pane: the arrow keys move it, Home and End take it
  to either end, and Enter puts it back half and half.

### Changed

- The muted text colour (the notes, the panel headings, the counts in the parts list) is lighter, `#8a8a8a` for
  `#5c5c5c`: 6.1 to 1 on the black ground, where it was 3.1 to 1, under the 4.5 to 1 asked of text this size. Faint
  parts (supports, references) are drawn in the same lighter grey, and buttons' outlines are lighter too.
- Rows of the parts panel show a ring when the keyboard is on them.

**Upgrading:** nothing to do; if you host the page, copy the whole `site/` folder as before. No printed size moves.
