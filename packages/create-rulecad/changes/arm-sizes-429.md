---
title: The drawing arm checks clean at every sheet it offers, and its torques and bend follow its links
bump: patch
---

### Fixed

- The arm's and the leg's sun and planet gears print without supports. Printed gear down, the sun's bore steps from
  the round of the motor's shaft to its flat, and that step hung as a ledge (`cad check arm/sun` warned of a ledge at
  z 3.6): a 45° cone now eases the round into the flat. The planet's top step's teeth reach 0.75 mm past the root of
  the wider step under them and hung over its tooth gaps (three ledges at z 8): their undersides are now trimmed by a
  45° cone up from that root, in place of the 0.25 mm chamfer, so the top step's teeth are up to 0.75 mm shorter at
  their lower edge.
- The forearm prints without supports. Its four screw-head seats in the boss, flat roofs over a counterbore printed from
  the bed, each get a breakaway plug one layer under the roof (a support part: snap the plugs out after printing). The
  boss grows from 46 to 48 mm across and the yoke runs 1 mm further past its bolts (`reach` 7 to 8 mm), so a
  millimetre of wall stands round each head's seat where there was none. The leg's shin, which bolts to the knee's
  output the same way, gets the same plugs and the same 48 mm boss (from 46): `cad check leg/shin` warned of four
  ledges at z 4.4.
- `--sheet a6` is refused, saying why: its 80 mm forearm is too short to hold the pen holder clear of the elbow or to
  carry the elbow switch's flag, so an A6 arm neither assembled (`cad check arm/arm` failed) nor printed without
  supports. Draw on an A6 sheet with the A5 arm, inside whose reach it fits.
- A resized arm's `shoulder_torque`, `elbow_torque` and `deflection` are worked out from its own links and far corner,
  with their working in each rule's `source`, where they kept the A5 arm's figures: an A4 arm needs 0.28 N m at the
  shoulder (0.22 before), 0.09 N m at the elbow (0.08) and bends 0.059 mm (0.02). The assembly's description names
  the sheet, and the sheet's rules read "An A4 sheet" where they read "A A4 sheet". An A5 arm's figures are unchanged.
  The larger bend counts in an A4 arm's error at the pen: `cad check arm/arm` now puts its worst at 0.36 mm (0.32
  before), so an A4 arm needs `--accuracy 0.4` or more to pass `task.accuracy` until its play is measured; at the
  default 0.3 mm it failed before this change too.

Upgrading: a new workspace gets these parts; in an existing one, copy `sun.js`, `sun.json`, `planet.js`,
`planet.json`, `forearm.js` and `forearm.json` (on a leg, `shin.js` and `shin.json` in place of the forearm's) from a
new workspace's machine project, and for an A4 arm the three figures from its `rules/arm.json`. Printed sizes move:
the sun's bore (0.5 mm of cone into the flat), the planet's top step's teeth (up to 0.75 mm off their lower edge), the
forearm's boss (48 mm across, from 46) and yoke (1 mm longer), and the shin's boss (48 mm across, from 46). Nothing
else on the arm or the leg moves.
