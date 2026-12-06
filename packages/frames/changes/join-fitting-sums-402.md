---
title: Brackets, joins and section figures are worked out from the right quantities
bump: minor
---

### Added

- A printed fitting's `fitting.torque`, one for each screw: the most it may be tightened to, half what the plastic
  under its head takes (`@rulecad/fixings`' `seating`), and a check of the torque against it. The torque is the one
  given with the new option `torque` (N·m, or `'seat'`: tightened to what the seat takes, as cad's fasten check
  tightens it) of `bracketModel` and `plateModel`, else the slot nut maker's figure. That
  figure is for a nut in aluminium: MISUMI's 6.8 N·m on an M5 slide-in nut clamps an M5 cap head on PLA at about
  260 MPa, so the default bracket and plate on a 2020 now fail it, saying to tighten to 0.45 N·m at most.
- `fitting.load`: a load no printed fitting carries at twice its strength on that profile fails, saying to use a
  bought fitting or a larger profile. Fittings are sized no thicker than they are wide (`FITTING_DEFAULTS.thickest`).
- `joinStiffness` gives each axis its own figure (`end.ry`, `end.rz`), `scales`, `capped` and the `thread` it was
  scaled by, and takes `thread`.

### Fixed

- A printed bracket's head bearing was checked only against the 100 N design load, and passed twelve times over a
  seat the slot nut maker's tightening torque crushes (`fitting.torque` above).
- `bracketModel(..., { load: 5000 })` and `plateModel(..., { load: 3000 })` stopped with an internal error ("the
  fitting is too small for it"); they now return the fitting as thick as it is wide with a `fitting.load` failure.
- A join on a larger profile was scaled by its longer side cubed on every axis, so a 2080 blind join (one M5 screw)
  counted 64 times a 2020's, 6.7 times its own beam's end. It is now scaled about each axis by the side across it,
  squared, and by its screw's stress area over an M5's, and never scaled past the beam's own 4EI/L, though never below the 20 mm figure (`JOIN_SCALE.size` is now
  2, an estimate until the joint rig measures a series of sizes). Blind joins at a 500 mm beam, N·m/mrad, about the
  section's x and y: 2040 1.5 and 6 (was 12 and 12), 2080 1.5 and 24 (was 96 and 96), 4040 item 8 15.5 and 15.5 (was
  12). `bending` is now the softer axis.
- A section modulus the sheet leaves out was the drawn outline's beside the sheet's second moment (80/20's 1515 read
  8.5% high, so its stress 8% low): it is now the sheet's second moment over the outline's farthest fibre.
- A slotted profile's torsion constant worked out from its drawn outline was marked `derived`, as if exact; it is now
  `estimate` (about 30% high on Bosch-like sections), and says where the outline's area already misses the sheet's.
- The torsion constant's raster put each wall half a cell from the last cell's centre, so thin walls came out 2 to 4%
  stiff (a 40 x 2 strip +2%, a 10 x 1 strip +3.7%). Each wall is now where the outline crosses: rectangles, thin strips
  among them, are within 0.1% of Timoshenko's series. Outline torsion constants move a little (HFS5 2020 809.3 to
  810.2 mm⁴; Bosch's 4080 outline 105 483 to 101 668).

For someone upgrading: frames of 2040, 2080 and other oblong profiles solve less stiff about their narrow side and
40 mm profiles with M8 or larger bores a little stiffer; generic and Bosch-like profiles keep their figures but say
their torsion constant is an estimate. A printed bracket or plate now fails `fitting.torque` until the torque its
screws are tightened to is given (`torque`), where its slot nut's set gives a maker's torque. No printed size moves at
the loads a fitting carries within its width; one that used to be sized thicker than it is wide now fails
`fitting.load` at its width (on a 2020: a bracket at 1000 N, once 24.4 mm thick, or a gusset at 1500 N, once 29.4 mm),
and one whose load used to stop with an error is now drawn as thick as it is wide, failing the same way.
