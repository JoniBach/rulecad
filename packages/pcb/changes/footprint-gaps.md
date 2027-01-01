---
title: nothing of a KiCad footprint is left out or changed without a word
bump: minor
---

### Added

- **Notes on what reading a KiCad footprint leaves out or changes (#1151).** `fromKicad` gives them in `notes`, and so
  does `fromKicadPcb`, which `clone` and `cad clone` say. They name pads with no name and pads with no copper (left out),
  surface pads that get paste KiCad's file doesn't give them, and pads of a `custom` or `trapezoid` shape (drawn by their
  plain size). `fromKicad` also names castellated pads, which it reads as whole pads.
- **`fromKicad` reads a plated pad that isn't round at any angle.** It was refused. The pad has `rect.turn`.

### Changed

- **A surface pad is on the side its layers say.** One on the other side of the board was laid on its part's own side. It
  now has `other_side: true`, and no paste where KiCad gives it none there.
- A pad for solder paste alone gets no copper.
- A named pad with no layers is read by `fromKicad`, as it is on a board.
- A pad of a kind KiCad hasn't (`conect`) is refused by name on a whole board too, with code `pcb.file`. It was read as
  a through-hole pad with no hole.

Upgrading: a rule set you have keeps its pads as they were read. Read the footprint or clone the board again to have the
changes. Copper then moves only for pads on the other side and pads for paste alone. No hole changes its size.
