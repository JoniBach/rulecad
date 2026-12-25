---
title: racks, worms and rings drawn to the print tolerance
bump: minor
---
### Added

- `worm()` takes a `tolerance`, as the other gears do: how far its faces may stray from the true thread, from 0.001 to
  0.1 mm (0.01 mm unless given) (#881).

### Changed

- A helical or herringbone rack is one piece from the chamfer to the top (a herringbone turns at its middle), where it
  was a slice each half millimetre: its teeth run straight up it, so the slices changed nothing. A rack of 20 teeth,
  module 1, 10 mm wide at 20° goes from 14,208 polygons to 1,934, with the same faces (#881).

### Fixed

- A worm's thread keeps within 0.01 mm of the true one. It had 90 points a start and 72 slices a turn whatever its size,
  and strayed 0.027 mm at module 1 on the rack's own flanks, and more on a bigger one. A 20 mm worm of module 1 with a bore goes from 126,960
  polygons to 52,284, and builds in a fraction of the time (#881).
- The rim of a ring gear keeps within the tolerance of its circle. It had 96 points whatever its size, so on a ring of
  100 teeth of module 2 its flats lay 0.06 mm inside the circle, and on a small ring it had more than it needed (#881).

### Printed sizes that moved

- A worm's thread, by up to 0.03 mm at module 1 and in proportion on a bigger one, toward its true shape: its pitch,
  lead and root are as they were. Finer than a print shows.
- A ring gear's rim: its flats lie within 0.01 mm of its circle at any size, and nowhere more than 0.01 mm inside where
  they were. A rim over about 37 mm has more points than its old 96 and fills out between the old corners: by 0.02 mm
  on a rim of 68.5 mm, 0.06 mm on one of 217 mm. A ring of 60 teeth, module 1, 8 mm wide (that 68.5 mm rim) gains
  9.9 mm³, 0.15% of it. A rim under about 34 mm has fewer points, and its flats lie further in: by 0.004 mm on a rim of
  22 mm, which loses 1.3 mm³ at 8 mm wide. Between the two it keeps its 96 and does not move. (A helical ring's rim is
  drawn to half the tolerance, as its teeth are: half those sizes.) Its width across is as it was, and so are its
  teeth. Racks do not move.
