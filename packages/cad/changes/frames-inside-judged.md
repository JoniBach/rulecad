---
title: cad check of an assembly judges the frames inside it
bump: minor
---

### Added

- **`cad check` of an assembly judges each frame inside it, at any depth, by the checks that frame gets by itself**: its
  sag, stress, buckling, tipping and racking, its joins and its screws. Each finding says the way to the frame
  (`inner: x3 at x3.top@50% sags ...`, `frame` in its `refs`). Frames alike are judged once.
- `frame.inside` says what each was judged at: its own loads, and where it was held. What the whole puts on it is not in
  that, and the finding says so. It warns where a frame could not be judged, or stands another way up than in its own
  file, with the command to run.

### Fixed

- An assembly passed with a frame inside that fails by itself (#1181). It now fails, and so does its `cad kit`
  (`kit.check`).
- A foot of a frame inside is judged at the load its own frame puts on it, not at the default 250 N.

Upgrading: an assembly that passed can now fail. The findings name the frame inside, and `cad check` of that frame gives
the same ones. A frame with no feet is taken as standing on its lowest ends, and may tip: where the whole holds it down,
name those places in that frame's own file, in `"frame": { "supports" }`.

### Printed sizes that moved

- None.
