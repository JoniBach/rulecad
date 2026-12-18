---
title: flexures reports travel and firing energy fully, and its README figures match the defaults
bump: patch
---

### Fixed

- `lamina.force` gave the travel of the hand's straight line, so a leaf whose state sets 11 mm of tip travel read
  "driving leaf 12.83 mm" (the body's centre swings further than the tip). It now gives the joint's own travel as the
  state sets it, in the joint's units (mm along a slide's axis, mm of a leaf's tip travel, degrees for a turn), with
  the hand's line beside it: "driving leaf 11 mm (its tip; the hand moved 12.83 mm along its line) takes up to
  0.70 N". Where the physics took the joint more than 5% short of or past the set travel, the line says how far it
  went. The finding's values gain `travel`, `unit`, `reached` (read back through the joint's motion) and `line`.
- `lamina.fire` now says where all of the stored energy is as the disc leaves: in the disc, in the other moving parts,
  still in the springs, in the flexures' own motion, taken by the simulation's damping, and the rest, lost in its steps
  and contacts. It also says how much mass the simulation added to keep its time steps stable, and warns
  (`lamina.fire`, `warn`) when that is more than a tenth of the moving mass, since the speeds then read low. The
  finding's values gain `added`, `damped`, `nodes` and `unaccounted`; `fire: { dt }`, the time step, is documented.
- `rollingJointModel`: `strain(angle)` past the joint's range used to return Infinity; it now refuses the turn by name.
  `angle(strain)` is documented as what it is, the turn the lugs bound (the whole range when the bands' strain is
  within the one given, since it does not grow with the turn, else none); `travel`, `contact` and a null `tension`
  are declared in its types.
- `outOfPlane` (outofplane.mjs) declares the `nodes` and `most` it returns, and is marked internal: it is not exported
  from `@rulecad/flexures`, and stays so.
- README: the buckled-switch row of the linkages table was worked out with a 12 mm frame base the README never showed.
  It now gives the documented call, at the default 10 mm base: the frame gives 0.120 mm, 15.8 N, bows 2.03 mm, 5.70 N
  switches it, 1.39%, 9.6 g, and it warns `switch.frame`; the 12 mm base's figures are given beside it. The sentence
  that put the other flexures' large-deflection models "on the roadmap" now says the beam solver runs on them. The
  Kresling tube's print-check paragraph quotes what `@rulecad/printcheck` now says of it, the sliced overhang and the
  islands both, with what to do about each.

**Upgrading:** `lamina.force` lines read different millimetres (or degrees, for a turning joint), and `lamina.fire`
lines are longer; a design whose shot needs more than a tenth more mass gains a `lamina.fire` warning.
`rollingJointModel(...).strain` throws past the range rather than returning Infinity. No printed size moves.
