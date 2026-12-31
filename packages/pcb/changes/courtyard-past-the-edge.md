---
title: an edge connector's courtyard may reach past the board's edge
bump: minor
---

### Fixed

- **A part is no longer failed for its courtyard alone passing the board's edge (#1164).** An edge connector's courtyard
  is the room for its socket, and reaches past the edge. `pcb.drc` took it for the connector itself, so a board with one
  always failed. A part is now judged by its pads, its holes and its body. One whose pads or holes pass the edge still
  fails, and the finding now says how far they pass, not how far the courtyard does.

Upgrading: if you gave a part a `courtyard` as the size of its body, give it as `body` too, or its body is no longer held
inside the edge. An info finding names each such part. The switches, the Pico and the XIAO need nothing: they fail as
they did.

### Added

- **A part can give its body, `body: { w, h }`**, in its options or beside its footprint's data. It is held inside the
  board's edge. `x` and `y` move it off the middle of the part.
- A new info finding, `pcb.drc.body`. It names the parts whose courtyard passes the edge and whose body isn't known, so
  isn't judged. A part's 3D model is taken for its body where it is made of boxes.

Upgrading: nothing to do.

### Printed sizes that moved

- None. These are checks on circuit boards.
