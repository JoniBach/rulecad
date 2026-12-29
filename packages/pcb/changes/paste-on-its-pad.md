---
title: solder paste has the shape of its pad, and bare contacts from KiCad are read
bump: minor
---

### Fixed

- **Solder paste has the shape of its pad and lies on it (#1150).** Each opening was a rectangle, 90% of the pad's size,
  whatever the pad's shape. On a round, oval or rounded pad its corners passed the copper, so paste was laid on the
  board beside the pad, where it can make solder balls or join two pads. A round pad now gets round paste, an oval one
  an oval, and a rounded one a rounded outline, turned with the pad. The opening is still 90% of the pad each way. An
  L, a U or another outline that turns back on itself keeps its paste inside its copper too.
- **A KiCad board with bare contacts can be drawn (#1149).** KiCad's `connect` pads are copper that takes no solder
  paste: an edge connector's contacts, and the bare land round a mounting hole. A board with one was read and cloned,
  and `render` then refused it, asking for a hole. Each is now copper with a mask opening and no paste, on its own side
  of the board, in the fab files and in KiCad's.

Upgrading: compare the paste layer of a board with round, oval or rounded surface pads with the one you ordered. Order
a new stencil only if the old one gave trouble. Rectangular pads, and pads turned by other than a quarter turn, have
the paste they had, and so do pads of any other outline seen whole from their middle. A board whose fab files KiCad
plots (one with slots, or with rounded plated pads beside a plane) has KiCad's paste, the pad's own shape at full size,
and none of it moves. No copper or mask opening moves on any board.

### Added

- A pad of a part can say `paste: false` (copper with no solder paste) and `other_side: true` (on the side of the board
  its part isn't on). Any other value than true or false is refused, naming the pad.

### Changed

- **`fromKicad` gives KiCad's `connect` pads, which it left out.** Each has `paste: false`, and `other_side: true` where
  it is on the other side of the board. We read 5,059 footprints of KiCad's own library. 78 that were read before now
  have more pads: 72 mounting holes gain a bare land on one side or on both, and 6 edge connectors gain their contacts.
  44 more, edge connectors and a card slot, were refused as having no pads, and are now read. The land of a mounting
  hole is one pad with its plated hole, so nothing new has to be joined.
- The KiCad files write a pad with `paste: false` as a `connect` pad, off the paste layer.
- The autorouter can't yet be relied on for a contact with another behind it on the other side of the board, whatever net
  each is on. Most edge connectors have such contacts. `render` may then refuse the board with `pcb.unrouted`, naming
  the pad. Draw that track yourself (a `path` in the board's `traces`), or keep the source's (`moveGroup` with
  `{ keep: true }`).
- One pin with bare copper on both sides of the board and no hole to join them is two pads. On a net, `cad check` fails
  such a board, naming the connection, as the router can't join two pads at one place.

Upgrading: a footprint kept in a rule set stays as it was read. If yours is a mounting hole with a bare land, or an edge
connector, read its file again to get its copper. A board cloned before with a `connect` pad in it could not be drawn:
clone it again.

### Printed sizes that moved

- None. This is copper and paste on circuit boards.
