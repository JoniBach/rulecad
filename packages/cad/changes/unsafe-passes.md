---
title: a hub's stress that is not a number is never passed, and hardware on a large part no longer overlaps it by a hair
bump: minor
---

### Fixed

- **A hub pressed on a motor's shaft that passed may now fail, or may warn.** The check measures the hub's wall along
  rays. A ray through a corner of the bore read a wall of 0 mm, the stress came to NaN, and `shaft.hoop` passed it: "NaN
  MPa (PLA takes 39 MPa)". A corner is now met once, and the stress is worked out. If yours now fails, give the hub a
  thicker wall or draw a slide fit (#1080).
- The same hub gives the same finding however it is turned on the shaft. A D-shaped bore drawn 2.5° round from one of the
  check's directions read 0.06 mm tighter than it is, and a hub that holds could fail as splitting. Now it does not. The
  play `shaft.grip` gives is now the play drawn: on the bench's leg it read 0.05 to 0.09 mm, and is 0.1 mm.
- **A narrow groove or slit in the hub is found on every turn.** The check looked every 5°, so a groove 0.15 mm wide that
  leaves 0.3 mm of wall failed on some turns and passed on others. It now looks beside every corner of the hub's outline
  too. A hub with a slit right through its wall now fails `shaft.bore` on every turn, not some: draw it closed. A hub
  slit to be clamped on is not a press or a slide, so leave its `shaft` fit out (#1080).
- **A bore a flatted shaft can spin in now fails `shaft.flat`, whatever its shape.** A square or hexagonal bore on a D-shaft
  passed, and so did a round one with a narrow slot in it, on some turns. Draw the bore with `bore()` in
  `@rulecad/motors`, or add a grub screw (#1080).
- A stress that still cannot be worked out is a warning that says why, never a pass.
- A printer's rule written as a sum (`"hole_comp": { "value": "fit / 2" }` in your own `rules/x1c.json`, where the
  assembly reads it with `"uses": ["x1c"]`) is worked out in the checks of a shaft's fit, a bearing's seat and a joint's
  running gap. It was read as text: a press passed at NaN MPa, and a slide fit stopped `cad check` with "x.toFixed is
  not a function". Where it does not come to a number, `shaft.hoop`, `shaft.slide` and `joint.running` warn and name the
  rule.
- `joint.moment` holds two bearings named at one place to their rating where nothing tips them. It passed them at "NaN
  times over", whatever they were rated for.
- **A screw's head, a washer or a nut seated on a large part no longer overlaps it by a hair.** With Manifold, a nut on
  the face of a plate 150 mm wide failed "no parts overlap" by 0.017 mm³, over a depth of about 0.0002
  mm. The hardware was placed from a copy of the part rounded to a grid that grows with the part, and the overlap
  check reads the part as it was drawn. Both now read the part as drawn. Nothing is let pass that was not before: a
  nut drawn 0.02 mm into its part still fails. The hardware's place moves by about a thousandth of a millimetre at
  most on a plate of 400 mm (#1001).
- **The screw chosen for a joint no longer depends on how large the part is.** An M5 screw through a 20 mm beam into
  another's end is an M5x30. On a beam 300 or 500 mm long the same rounding read 20.002 mm and chose an M5x35, and on
  one 200 or 400 mm long an M5x30. Look at your order list if a screw is chosen for you: a length may move by one step
  sold, and a figure such as a hole's size by 0.001 mm.
- `shaft.hoop` gives its stress, the strength and the wall in `values` when it passes too.

### Printed sizes that moved

- None.
