---
title: The vocabulary holds bearings, motors, drivers and materials to sense, and every variant says when it was checked
bump: minor
---

### Added

- `vocabulary.json` has `checks` for bearings, linear bearings, idlers, pulleys, motors and drivers (a bore inside its
  outside, a flange outside the ring, a square pattern of holes inside a motor's face and a pair inside its tabs, a
  shaft narrower than its motor, a driver's pin rows inside its board), and `ranges` for density (g/cm³), Poisson
  ratio, modulus (MPa) and a printer's layer height. These were held only by the kit's own tests; `cad rules check`
  now holds a maker's own sets to them too.
- The units the kit's sets already use are in the vocabulary's list: `g/cm³`, `1/K`, `°C`, `°`, `T`, `pins`, `A/mm²`,
  `mm³/s`, and `J` for energy.

### Changed

- The 47 variants with no `checked` date have one: the day each was written from the source it names.

For someone upgrading: no figure changes, and no printed size moves.
