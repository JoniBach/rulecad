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
  check's directions read 0.06 mm tighter than it is, and a hub that holds could fail as splitting. Now it does not.
- A stress that still cannot be worked out is a warning that says why, never a pass.
- A printer's rule written as a sum (`"hole_comp": { "value": "fit / 2" }` in your own `rules/x1c.json`) is worked out in
  the checks of a shaft's fit, a bearing's seat and a joint's running gap. It was read as text: a press passed at NaN MPa,
  and a slide fit stopped `cad check` with "x.toFixed is not a function". Where it does not come to a number, `shaft.hoop`,
  `shaft.slide` and `joint.running` warn and name the rule.
- `joint.moment` holds two bearings named at one place to their rating where nothing tips them. It passed them at "NaN
  times over", whatever they were rated for.
- `shaft.hoop` gives its stress, the strength and the wall in `values` when it passes too.

### Printed sizes that moved

- None.
