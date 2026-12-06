---
title: A join's spring about each axis of the beam, and a printed fitting's torque as the build tightens it
bump: patch
---

### Fixed

- A frame's check took one bending spring for a join about both axes across the beam. It now takes each axis's own
  (`@rulecad/frames`' joinStiffness `end`): a 20 x 80's join is stiffer about the axis its long side lies across, and
  as stiff as a 2020's about the other, where it was 64 times a 2020's both ways. `join.stiffness` says both figures
  where they differ.
- A printed bracket's or plate's new `fitting.torque` (`@rulecad/frames`) is checked at the torque the fasten check
  and the build's order tighten its screws to, half what the seat under each head takes, and passes there; outside cad
  it is checked at the slot nut maker's figure, which crushes a printed seat.

For someone upgrading: frames of oblong profiles (2040, 2080, 3060, 4080) sway and sag more about their narrow side
than before; 40 mm profiles with M8 or larger bores a little less. No printed size moves, but a printed fitting is
now sized no thicker than it is wide: one whose load once sized it thicker (about 1000 N on a 2020's bracket) fails
`fitting.load`, saying to use a bought fitting or a larger profile, where a larger load once stopped with an error.
