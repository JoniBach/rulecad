---
title: each side of a joint is held to its own material
bump: minor
---

### Added

- `printedBoltModel` takes `nutMaterial`: what a printed nut, or the part a thread is printed in, is made of where that
  is not the bolt's plastic. Each side's teeth shear at their own strength, and a metal's outlast the bolt's.
- `@rulecad/fixings/internal`, the kit's own entry, gives `readMaterial` and `readMaterialName`: the screw check's way
  of reading a part's material name, so that `@rulecad/cad` reads it the same way. `PA-CF` is now read as `pa_cf`.

### Changed

- **A printed bolt's torque is held to the weaker of its own teeth and the part's.** A joint that passed may now warn or
  fail: an M8 bolt in PA-CF, turned into a thread printed in PETG, was said to break at 1854.6 N and strips at 697 N.
  Turn it to the torque the finding names, or print the part in a stronger plastic.
- **`pinModel` works out a snap pin's push and pull from the pin's own plastic (`pinMaterial`), as it already did the
  strain.** It read the part's. A pin in PETG in a PLA part is now said to hold less, 54.6 N where it said 80.8 N, so
  a `pull` that passed may now warn or fail: give the pin a larger barb, or use more pins. A PLA pin in a PETG part is
  said to hold more. Nothing moves where the two are the same.

### Fixed

- The screw check knows a pilot, or an insert's hole, that `v.fixings` drew from a figure measured for the part's own
  plastic (`x1c.pilot_m3_petg`). It failed the hole as none for the screw. No printed size moves.
