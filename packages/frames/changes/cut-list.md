---
title: the cut list buys bars by material, leaves printed beams out, fits a beam that fills a bar, and packs short lists into the fewest bars
bump: minor
---
### Fixed

- `cutList` put beams of one profile in different materials on the same bars: an aluminium and a steel tube of one
  section were cut from one bar. Each profile in each material is now stock of its own, with bars of its own; each
  entry in `stock` has `material`, and `label`, the profile's name with the material beside it where the frame has the
  profile in more than one material.
- A printed beam (`bought: false`) had 6 m of extrusion bought for it. It now buys no stock and has no mark: it is
  listed apart in the new `printed` (each with `item`, `profile`, `material` and `length`), and `cutListText` names it.
- A kerf was taken after the last beam on a bar even where the beam ended at the bar's far mill end, so a beam that
  filled a bar after the trim (5990 mm on a 6000 mm bar) failed `frame.cut`. The last cut is now taken only where bar is
  left after the beam, and never more than is left. The `frame.cut` failure says what a bar gives after the trim alone.

### Changed

- `packBars` packs a list of up to 20 pieces exactly, into the bars that buy the least metal and then the fewest bars,
  starting from first-fit decreasing's plan; longer lists are packed by first-fit decreasing alone. About one random
  list in 25 now buys a bar fewer.

For someone upgrading: cut lists of frames that mix materials gain bars, printed beams no longer appear among the marks
or the bars, some short lists buy one bar fewer, and bars and their numbering in printed cut lists may change. An
offcut thinner than a kerf now reads 0. No printed size moves.
