---
title: Repeated layers skipped at every height
bump: patch
---

### Fixed

- A part whose pixel rows fell on its layers (a part about 200 mm across, sliced at 0.2 mm) was measured layer by layer
  where its section did not change: the two faces that share an edge cut it at points a rounding apart, so a row of
  pixels came and went from one layer to the next and no layer read as the same as the one below. A 200 mm cube took
  29 to 44 s against 4.8 s for a 199 mm one. Each edge is now cut from its lower end, the same point for both faces,
  and the 200 mm cube measures one layer, as the 199 mm one does.

### Changed

- The layers are drawn into buffers kept from layer to layer, filled a run at a time and compared four pixels at a
  time: the 199 mm and 200 mm cubes now check in about 1.2 s.

### Added

- `islands()` returns `measured`, how many of its layers it measured (the rest were drawn the same as the one below).

For someone upgrading: no finding changes, and no printed size moves; tall and large parts check faster.
