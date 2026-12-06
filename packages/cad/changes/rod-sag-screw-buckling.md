---
title: cad check holds a rods guide's rods to a sag limit, and a screw guide's screw to buckling and whip
bump: minor
---

### Added

- `rods.span`: each rod of a rods guide is held to how far it bends under its carriage, at the middle of the stretch
  and the worst pose, against 0.1 mm, its ends taken as free to tilt in the printed holders (an estimate). A rods
  guide takes `"sag"` (the most allowed, mm) and `"fixity"` (`"pinned"`, the default, or `"clamped"`), and the
  assembly schema takes both, so `cad set` and `cad add guide` can write them.
- `screw.buckling` and `screw.whip`: a screw guide's screw is held to Euler's buckling load on its root diameter
  against the thrust its motor pushes at its holding torque (a stall, or a crash into an end), and to its first
  critical speed against the fastest its motor turns (its `speed` where the motor is given one). Each fails past the
  critical figure and warns past 80% of it. The ends are pinned with a bearing in each holder, fixed at the motor and
  free at the far end with `"support": null`; the screw's whole length is taken.
- A workspace's own rule sets of `"part": "leadscrew"` (in `rules/`) can be named by a screw guide: a T8 of lead 2 is
  the kit's `t8-screw` with its lead 2 and one start. A design that reads `v.frames` now counts those sets among the
  files it reads, so a change to one rebuilds it.

### Changed

- A long rods axis, or a long screw on a fine lead, that passed `cad check` now fails or warns: a 500 mm stretch of
  8 mm rods with 2 kg on its carriage sags 0.69 mm (fails), and a 400 mm lead-2 T8 driven by a NEMA 17 buckles under
  the 635 N it can push (fails). Shorten the stretch, take thicker rods or a rail, give the holders' real fixity or a
  looser `"sag"`; for the screw, a longer lead, a larger screw or a shorter one. No printed size moves.
