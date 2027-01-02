---
title: an unplated slot is drilled as a slot
bump: minor
---

### Added

- **Unplated slots (#1138).** A hole of a board or of a part can be a slot: `{ x, y, slot: [1, 5], turn: 30 }`. It is a
  slot in the drill file, in KiCad's files, in the drawings and in the solid. Tracks, planes and a plane's vias keep
  their room from the slot's own edge.
- `holes(json)`, and so `board_holes` in a design, gives a slot's `slot` and `turn`, with `d` its width.

### Changed

- `fromKicad` and `fromKicadPcb` give an unplated slot its `turn`. A board cloned from KiCad now has the source's slots.
  They were round holes as wide as the slot is long, which cut away more of the board than need be.

Upgrading: a rule set you cloned before keeps its round holes, and the clone's notes say so. Run `cad clone` again to have
the slots. The board then has a narrower hole there, and a track the autorouter draws near it may run otherwise. No other
hole changes.
