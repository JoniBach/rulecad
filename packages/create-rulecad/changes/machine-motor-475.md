---
title: The arm and the leg name their stepper motor once, and stay the same as the bench's
bump: patch
---

### Fixed

- The arm's and the leg's stepper motor is named once, in a new rule `motor` in `rules/arm.json` and `rules/leg.json`
  (`17HS4401`). The housings, the arm's upper arm, the leg's thigh and both suns read it there
  (`v.motors.motorModel(v.arm.motor)`), so changing the motor moves every mount and bore that holds it. Before, the
  suns asked for a plain `nema17`, a different motor with a 48 mm body, while every other part said 17HS4401; the
  sun's bore is the same for both, so nothing printed changes. The sun's `uses` now lists the machine's rule set.
- The arm's `motor17`, the motor's body length that sets the shoulder motor's height on the bench, stays 40 mm (a
  rule's figure cannot read a motor's), and its source is now the 17HS4401 in `@rulecad/rules` rather than a shop's
  page. A test holds it, and every stepper motor item in the assemblies, to the motor named in `motor`: change all
  three together.
- The arm's and the leg's parts mark the sizes other parts mate with as `"interface": true` (the posts', columns' and
  feet's radii and angles, the bolt circles and counts, the hexagons), as the bench's copies already did, so
  `cad release` counts a change to one as a change other parts depend on. Nothing printed changes.

The template's arm and leg are copies of the kit's bench (`examples/bench`, not published), and a test now holds every
file of the two to its bench twin, but for the few that differ on purpose (the bench's arm assembly marks the parts its
builder has; its projects list the gripper, the Z axis and the quadruped). The bench takes the template's printable sun,
planet, forearm and shin (the arm template fix of 0.7.0), so its checks of them no longer warn of ledges (`print.ledge` on
`arm/sun`, `arm/planet`, `leg/sun`, `leg/planet`, `arm/forearm`, `leg/shin`, and `print.overhang.sliced` on
`arm/forearm`); the forearm and shin now read the printer's print gap, an estimate, for their plugs (`rules.estimate`).

Upgrading: nothing printed moves; every part of a new arm or leg is the same shape as before. In an existing workspace,
to have the motor named once, add the `motor` rule to your `rules/arm.json` (or `leg.json`) from a new workspace and
copy `housing.js`, `upper.js` (on a leg, `thigh.js`), `sun.js` and `sun.json` from a new workspace's machine project.
