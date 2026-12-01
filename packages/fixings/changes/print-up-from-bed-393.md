---
title: holes, seats, nut pockets and nut slots print without supports
bump: minor
---
### Fixed

- A hole (`hole`) or a counterbore's hole (`counterbore` with `length`) going up from the bed (`into: '+z'`) that stops
  short of the `thickness` given now ends in a 45° point, as a blind one does. One given no thickness runs out of the
  far face where the part is as thick as its depth, and past that ends in a point too. Before, either ended in a flat
  roof as wide as the hole (9.1 mm at M8) while its finding said it printed. The finding (`hole.printable`,
  `counterbore.printable`) now says how the hole ends, and the model has `point` and `beyond`.
- A hexagon or lock nut pocket lying on its side (`nutPocket` into ±x or ±y) had a flat top longer than the printer
  bridges from M6 up (5.4 to 7.2 mm on the X1C), with a warning. Its top flat now rises at 45° from each end to a flat
  no wider than 0.8 of the printer's `bridge` (4 mm on the X1C), and the finding passes. The model has `rise` and
  `flat`.
- A nut slot from the side (`nutTrap`, `squareNutSlot`) had a roof exactly as wide as the printer bridges, with no
  margin. Its roof now rises to a flat 0.8 of the bridge wide. The share is `DEFAULTS.bridge_share`, an estimate until
  the fixings coupon measures it. The model has `flat`.

### Added

- `DEFAULTS.bridge_share`, the share of the printer's bridge a seat's flat roof is drawn to (0.8, an estimate).
- `nutTrap` and `nutTrapModel` take `flat`: the widest flat the slot's roof is drawn to, in mm, up to the printer's
  whole bridge, for a slot with no room for the higher roof (its finding then says little margin is left).

For someone upgrading: printed shapes move, so a design's model, weight and release snapshot change. A hole going up
from the bed with no `thickness` cuts a 45° point just past its depth: where the part is exactly that thick the point
is in the air and the part is unchanged. Side nut pockets from M4 up (M4's top rises 0.05 mm) and every side nut slot
from M3 up get a slightly higher, narrower roof; the nut's own room, across its flats and along the screw, does not
change.
