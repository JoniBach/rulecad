---
title: an edge connector's courtyard may reach past the board's edge
bump: minor
---

### Fixed

- **A part is no longer failed for its courtyard alone passing the board's edge (#1164).** An edge connector's courtyard
  is the room for its socket, and reaches past the edge. `pcb.drc` took it for the connector itself, so a board with one
  always failed. A part is now judged by its pads, its holes and its body. One whose pads or holes pass the edge still
  fails, and the finding now says how far they pass, not how far the courtyard does.

Upgrading: read the new info finding `pcb.drc.body` on your boards. It names each part that failed for its courtyard and
no longer does, with how far it passes the edge. If you gave a part a `courtyard` as the size of its body, give it as
`body` too, to have it fail again. A standard footprint (`part('J1', 'pinrow4', ...)`) has a courtyard of its own and no
body, so the same goes for it. The switches, the Pico and the XIAO need nothing: they fail as they did.

### Added

- **A part can give its body, `body: { w, h }`**, in its options or beside its footprint's data. It is held inside the
  board's edge. `x` and `y` move it off the middle of the part.
- **A new info finding, `pcb.drc.body`.** It names the parts whose courtyard passes the edge and whose body isn't judged,
  and says how far each passes. A part that gives no body still fails where its 3D model, made of boxes, passes the edge.
- On a board with an `outline`, a part's body is not held to the edge, as before. The same finding now names the parts
  whose courtyard or body passes it. They passed without a word.

Upgrading: nothing to do.

### Printed sizes that moved

- None. These are checks on circuit boards.
