---
title: Guide rods are checked for sag, and lead screws for buckling and whip
bump: minor
---

### Added

- `rodSag(layout, load, { span, fixity, limit, weight })`: how far each guide rod bends under a carriage's load, at
  the middle of its span, its worst place (Roark's Formulas for Stress and Strain, table 8.1: `P L³ / 48 E I` with the
  rod's ends free to tilt, `P L³ / 192 E I` with them held square). Its `rods.span` finding fails past the limit,
  0.1 mm unless given. The ends are taken as free to tilt (`fixity: 'pinned'`) unless said, as a rod pressed into a
  printed holder is not held square: never less sag than the rods give. A 500 mm pair of 8 mm rods under 50 N sags
  1.54 mm, which `rodMargin` passed sixteen times over.
- `screwBuckling(screw, { length, thrust, fixity })` and `screwWhip(screw, { length, rpm, fixity })`: a lead screw
  held to Euler's buckling load and to its first critical speed, both on its root diameter (`root_diameter` in its
  set), its ends as `fixity` says (a bearing at each unless said). `screw.buckling` and `screw.whip` fail past the
  critical load or speed and warn past 80% of it. A 400 mm T8 buckles at 582 N, which a NEMA 17 at its holding torque
  pushes through a 2 mm lead; a 1 m T8 whips near 670 rpm.
- `SPAN_DEFAULTS`: the sag limit, the rods' default fixity, steel's modulus and density, and the 80% share, each with
  what it rests on.
- `rodsLayout` reads a lead screw of your own from `given.sets`, as it reads a bearing, and its layout's `screw` gives
  the screw's root diameter (`root`).

Upgrading: nothing changes for code that does not call the new functions. No printed size moves.
