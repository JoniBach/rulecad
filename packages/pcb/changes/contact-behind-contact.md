---
title: the autorouter joins a contact that has another behind it
bump: minor
---

### Fixed

- **The autorouter joins either contact of an edge connector (#1157).** Most edge connectors have a contact on each side
  of the board at one place. The end of a track there was taken to be on the smaller of the two, whatever side the track
  was on and whatever net. The other was then counted as left without a track, and `render` refused the board
  (`pcb.unrouted`). A track's end is now found by its own net and by the side of the board it is on.
- A track that comes in on the other side of the board from its pad now changes side clear of a longer pad behind it. One
  that changes side in a plated hole does it in its own net's hole, not in one close beside it.

### Added

- **One net can be on a contact and on the one behind it.** They are joined first, by a short track from one, through a
  via, to the other. The via is clear of both contacts. It stands past their ends on the way in from the board's
  edge. Where there is no room there, it stands beside them or between them and the board's edge, where a socket would
  slide over it. This also joins one pin with bare copper on both sides of the board and no hole. Where there is no
  room within 3 mm for the via and its track, `render` refuses the board (`pcb.unrouted`), names the two pads, and says
  what to do.

Upgrading: nothing to do. A board that was refused for this can be built again as it is. The tracks of the example
boards are the same as before.

### Printed sizes that moved

- None. These are tracks on circuit boards.
