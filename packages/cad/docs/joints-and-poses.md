# Assemblies: joints and poses

Part of [the `cad` reference](../README.md): things that move, checked in every position and swept for collisions.

<!-- contents -->
**Contents**

- [Joints and poses](#joints-and-poses)
<!-- /contents -->

## Joints and poses

Things that move (a lid, a hinged screen, a drawer, a ball head) are one assembly with joints, not one assembly per
position. An object names its **anchors** in its .json, as expressions over its own variables: a point, with an axis.

```json
"anchors": { "pivot": { "at": ["width / 2", 0, "height"], "axis": [1, 0, 0] } }
```

A **joint** ties an anchor on its child item to one on its parent item. At value 0 the two anchors lie together, and
the joint's value moves the child from there. A joint's child has no `at` or `rotate`: the joint places it.

```json
"joints": [
  { "id": "lid", "type": "revolute", "parent": "case.pivot", "child": "lid.pivot", "min": -180, "max": 0, "label": "Lid" },
  { "id": "lid_r", "type": "revolute", "parent": "case.pivot_r", "child": "stay.pivot", "follow": "lid" }
],
"poses": { "shut": { "lid": 0 }, "open": { "lid": -110 } }
```

| Type | Values | For |
|---|---|---|
| `fixed` | none | a part bolted on in a set place |
| `revolute` | angle | hinges, pivots |
| `prismatic` | distance | straight rails, drawers |
| `cylindrical` | `[angle, distance]` | a pin that turns and slides in a slot |
| `ball` | `[x, y, z]` angles | ball joints; `"cone": 30` limits how far the child's axis may tip |
| `path` | distance | curved rails: `"path": [[x, y, z], …]`, a polyline in the parent anchor's frame, the child's axis along it |

Angles are in degrees about the anchor's z axis (its `axis`); distances are in mm along it. A `ball` turns about x,
then y, then z, as `rotate` does.

- **Anchors:** `<item>.<anchor>`, or `<item>.<component item>.<anchor>` inside a component. An anchor can also be
  written in place, in the assembly's names: `{ "item": "case", "at": ["case.width", 0, 0], "axis": [0, 1, 0] }`.
  Without an `item` it is in the world. `ref` sets which way the anchor's x axis points (what angle 0 means), or
  `rotate` turns the anchor as `rotate` turns an item.
- **Limits:** `min`, `max` and `value` (the default) are numbers or expressions, one per value (`[…]` for two or
  three). An angle with no limits goes from -180 to 180. A distance needs both limits, except on a path, which runs
  from 0 to its length.
- **Followers:** `"follow": "lid"` gives a joint another joint's values, times `ratio` (default 1), plus `offset`. Use
  it for the second hinge of a pair, or for gears.
- **Gears:** `"mesh": { "with": "drive", "module": "pinion.module", "teeth": ["pinion.teeth", "wheel.teeth"] }` on a
  revolute makes its gear follow the gear on the joint `with` names, at the ratio of their teeth and in phase: a tooth
  of one sits in a gap of the other at every angle. On a prismatic it is a rack under a pinion (mm a turn);
  `"ring": true` makes it a ring gear round its pinion. `shift` ([the driver's, this one's]), `pressureAngle` and
  `backlash` are as `@rulecad/gears` takes them.

  `addendum` ([the driver's, this one's], in modules; 1 where left out) is how far each gear's teeth stand out past its
  pitch circle. A shifted pair can lose the room under its tips, and `mesh.tipClearance` then advises the addendum that
  gives it back: draw each gear with its figure (`addendum` in what the object gives `v.gears.spur`) and give the mesh
  the same pair, best from the parts' own variables (`"addendum": ["pinion.addendum", "wheel.addendum"]`). A rack takes
  one too; a worm or a bevel does not.

  Each gear is drawn as `v.gears` draws it (axis up its z, first tooth on +x; a rack along its x, teeth up +y) and its
  joint is anchored at its centre, along its axis.

  The check gives the ratio, the contact ratio where the axes are and the centre distance (`mesh.centre`: closer than
  the gears need eats their backlash, and past it they jam; further adds backlash), the room under the tips
  (`mesh.tipClearance`, which shifted pairs lose), each placed between the two axes, and measures the pair from its
  drawn teeth (`mesh.backlash`, `mesh.interference`, kept in `.cache/gears/`); `--sweep` turns the train and looks for
  teeth that touch.

  The centre distance is said across the axes, so the check also finds each gear's teeth in its drawn parts (the
  points on its tip circle, a rack's on its tip line) and says how much of the two faces meet along the driver's axis
  (`mesh.face`, "faces overlap X of Y mm", Y the narrower face): 80 % or more passes, 50 to 80 % warns, under 50 %
  fails, as a gear anchored at the wrong height or on the wrong step of a compound gear would.

  This overlap rule covers spur, internal and rack meshes; worms and bevels are placed by their own checks. Both
  gears' axes sit on one part, or on parts held still; planets on a carrier are a `planetary`.
- **Worms and bevels:** `"worm": true` (or `{ "diameter", "hand", "flanks", "overhang" }`) in a mesh makes the driving
  joint a worm and this one its wheel, `teeth` [starts, the wheel's], the axes crossed at right angles; the check says
  the ratio, whether it locks, and the centre distance.

  A worm is drawn to print standing, the flank of its thread that faces down laid back, so the check also says which
  flank drives and its contact ratio (`worm.flanks`): give the mesh the `"flanks"` (`"standard"` for the full thread)
  and `"overhang"` the object gives `v.gears.worm`, where it gives any. `"bevel": true` makes the two bevel gears,
  their axes meeting at the shaft angle; the cones must share their apex (`mesh.bevel`).

  Both follow in phase, so `--sweep` turns them clean.
- **Planetary gearboxes:** `"planetary": [{ "sun": "sun", "carrier": "carrier", "ring": "ring", "planets": ["p0",
  "p1", "p2"], "drive": "carrier", "module": 1, "teeth": ["sun.teeth", "p0.teeth", "ring.teeth"] }]` names the items.
  One of the sun, carrier and ring is held (no joint, or a fixed one); the one `drive` names turns on its revolute,
  and the third, and each planet on its revolute on the carrier, follow it, in phase.

  The check says the ratio, each planet's centre distance and contact ratio, and fails a planet that can't mesh with
  the sun and the ring where it is (`planetary.phase`: planets go every 360° / n, and (S + R) / n is whole).
  `planetary()` in `@rulecad/gears` finds teeth for a ratio.
- **What holds each part:** in an assembly that moves, every part but the first turns or slides on a joint, or is
  fastened to the first: by a `fasten` where screws do it, or by a fit with `"fastens": true` where pins, a press or a
  clip do (named in the fit's note): `{ "a": "ring", "b": "case", "fastens": true, "note": "Two push pins" }`.

  A part only placed somewhere is said (`assembly.loose`): a ring gear resting on its case would turn with its
  planets. A fit that fastens does not move a part: one fastened only to a part a joint moves (a table to a carriage),
  but placed where it stands, stays there in every pose and its mass is not carried, so it is said by name
  (`assembly.fastened`). Place it on the moving part by an anchor or an address (`"at": "g1-carriage-1.top"`).
- **Onto a shaft:** `{ "a": "arm", "b": "crank", "engage": "arm.thick" }` checks that a part slid onto a shaft, a pin
  or a peg goes that far onto it along the joint between them (`fit.engage`), not just against its end: an arm resting
  on a shaft's end touches it face to face, as a seated one does, and nothing overlaps either way, so only this tells
  them apart. It looks within `radius` (10 mm) of the joint's axis.
- **Loops:** each item has one joint to its parent. Where parts join in a ring (two links between the same two
  parts), let joints place every part, then name the meeting that closes the ring in `loops`. The check measures it
  in every pose: `"loops": [{ "a": "link_l.top", "b": "mount_l.axis", "label": "Left pivot lines up" }]`. Its anchors
  must meet within 0.01 mm (or `tolerance`), with their axes lined up.
- **Poses:** `"poses"` names sets of values. `"pose"` names the one that previews, links and the display show (by
  default, the first). `cad check` checks every pose. What is the same in every pose is reported once; the rest is
  reported under the pose's name. `--pose open` checks, previews, shows or links one pose. A fit that only makes
  sense in some poses names them: `"poses": ["folded"]`.
- **Sweeps:** `cad check <project>/<assembly> --sweep` moves each joint that doesn't follow another through its
  range (`--steps 24`, from the pose, the other joints held still). It names where parts collide or a loop comes
  apart: "sweep lid, -180 to 0° in 24 steps: -180 to -165°: lid.body hits hinge.pin". `--sweep lid` sweeps one joint.
- **Links:** an assembly's link carries its joints. The page shows a slider for each joint, a button for each pose,
  and a quick look for parts pushed into each other when you let a slider go. The quick look can miss parts that cross
  without a corner going in, so `--sweep` is the real check.
