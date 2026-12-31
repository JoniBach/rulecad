---
title: cad plates lays out the printed parts of an assembly inside another
bump: minor
---

### Added

- `cad plates` and `cad kit` name each printed part that goes on no plate, and why (`left` in `--json`, and in the kit's
  README): one bigger than the bed takes, which a kit left out without a word, or a printed bolt, which a plate has no item
  for. A kit of such parts alone is now written, where it was refused as having nothing printed (`kit.empty`).
- `cad plates --json` gives a part of an assembly inside another its id in `cad list` too (`from`: `kit.clip-1`, for
  the plate's `kit_clip-1`), one taken off a plate by hand among them. The finding of one too big for the bed
  (`plate.bed`) names it as `cad list` does.
- The finding of a part too big for the bed says how much the bed takes, with the gap left at each edge. One a little
  narrower than the bed was told it was bigger than the bed.

### Fixed

- **`cad plates` and `cad kit` lay out the printed fittings and printed beams of an assembly inside another**, at any
  depth and for each copy, those that a guide, a join, a frame, a panel or a mount makes too. They left them out without
  a word, though `cad list` counted them. An assembly that held only such ones was refused as having nothing printed
  (`plates.empty`), and its kit had no plate (#1158).
- The copies of a printed beam placed with `repeat` go on a plate. They were left out the same way.
- The pad of a levelling foot inside another assembly is counted, by `cad list` and `cad check` (`mass.parts`), and laid
  out beside its foot. A frame's kit says when to screw it in.
- Two parts whose names on a plate would be one (an item `a_b`, and the `b` of an assembly `a`) are told apart by a
  number, which the output and a kit's README say with the part's id in `cad list`. One of them was lost before.
- `cad list` and `cad check` of a plate count what is on it: a levelling foot there whose pad has another name, or was
  taken off by hand, brought a pad that was not on the plate. A pad's row in that list has its own object now (`object`),
  not the foot it goes with (`with`).

Upgrading: run `cad plates` again for an assembly that holds others. Plates already there stand, edited ones too, and
the parts they lacked go on plates of their own.

### Printed sizes that moved

- None.
