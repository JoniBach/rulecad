# Frames: the frame solved

Part of [the `cad` reference](../README.md): what `cad check` works out for a frame of beams: sag, stress, buckling,
racking, tipping, vibration.

<!-- contents -->
**Contents**

- [The frames inside an assembly](#the-frames-inside-an-assembly)
<!-- /contents -->

**The frame solved.** `cad check` solves an assembly that has joins (or a `"frame"`) as a frame of beam elements
(`@rulecad/fea/frame`) and reports these findings:

- `frame.solve` says what the model holds: the beams, the nodes (each beam is cut where a join, a mounted item, a
  load, a named point or a support meets it), where it is held, the poses solved, and each join's spring with what it
  rests on. A join puts the end of `a` on a node at `b`'s axis through a rigid link (the end stands half `b`'s width
  off that axis) and its spring (`join.stiffness`) at that end.

  It is held where `"frame": { "supports": { "z1.a": "pinned", "z2.a": "fixed" } }` says (an empty `"supports": {}` is
  refused by name: it names nowhere the frame is held); else at the beam ends a foot, levelling foot, castor plate or
  stacking foot (printed or bought) is fitted to (one placed by a point, not an address, at the beam end nearest it
  within 50 mm, `frame.reach`); else at its lowest beam ends. Feet and lowest ends are pinned: held from moving and
  free to turn, as a foot stands on a floor.

  Where lowest ends pinned would leave the frame free to move (two posts and a rail leaning over out of their plane, a
  beam on the floor rolling with a post on it), a beam lying with both ends lowest rests on its face (held from
  twisting about its length) and a beam standing on its lowest end stands on its end face (fixed).

  That guess is a support nobody gave, which holds the frame where pinned feet would leave it free (the portal tipping
  over out of its plane, below), so `frame.solve` warns: it names the freedoms pinned feet would leave (`refs.free`)
  and the ends held in their place (`refs.guessed`), says that every sag, rack, buckling and frequency figure rests on
  them, and asks for feet or `"frame": { "supports" }`. `frame.rack`, `frame.buckling` and `frame.frequency` each say
  they rest on the guess (`refs.guessed`).

  Lowest ends guessed and left pinned (a frame they hold) are a guess too: `frame.solve` warns that nothing says where
  the frame stands, names the ends (`refs.guessed`) and asks for feet or supports. Beams no support holds through
  joins are left out by name, and so is what is mounted only on them, as not weighed (`refs.off`).

  A beam that rides a moving joint (a gantry's cross beam on its carriages) is a load on the frame, named as riding
  (`refs.riding`), not part of it; lying across two parallel beams at one level (a gantry's beam on its two side
  beams), its weight is shared between them by the lever rule, though its joint is on one, and `refs.riding` gives
  each share.

  Where part of the frame can move with nothing resisting it (a frame in one plane on pinned feet sways out of that
  plane; a beam pinned at both ends spins on its own axis) and its loads do not move it that way, it is held there for
  the sag and the stresses, and `frame.solve` says how it moves there (`refs.how`: "the frame tips over along y" where
  its top moves across and its feet stay, "x1 spins on its own axis" where a beam only turns) with the freedoms that
  show it (`refs.held`); `frame.rack` then warns that a push that way finds it free.

  The modes and buckling count it free: `frame.frequency` gives a lowest mode of 0 Hz and warns, and where the frame's
  squeezed beams lean it that way (a portal on pinned feet), `frame.buckling` fails it as tipping over before anything
  buckles, at a factor of 0 (`refs.tipped`). Loads that would move it that way leave the frame unsolved, with the
  freedoms named.
- The loads: each beam's own weight (its sheet's mass per metre), each item mounted on a beam (its mass at its centre,
  as a force and a moment at the node where its chain of mounts meets the beam; a riding beam's sheet weight at its
  middle the same way) and each `mass` in `"loads"`. A mass on a moving joint mounted on a beam, such as a carriage on
  a guide, is solved at each end of its travel and at its quarters between (`frame.sweep`, 4 steps), at every named
  pose and as drawn; the worst is named.

  A carriage's worst place for the sag at a point off a span's middle lies between the point and the middle, which the
  ends alone miss. Two or more such joints are also swept together (`frame.together`, 32 poses at most): every
  combination of their places where that fits, else of their ends and middles, else all at one share of their travel
  at once, so a carriage at the middle of a beam that itself stands at the middle of its travel is found.
  `frame.solve` says which way they were combined (`refs.together`).

  Each `"loads"` entry on a joint (a force on a slide, a torque on a hinge) and a belt guide's push at its carriage's
  acceleration is carried through the joint, held by its motor, into the beam the joint's chain is mounted on: a
  slide's force along its axis through the joint's place, as a force and its moment at that node, a hinge's torque as
  a moment. `frame.solve` names them (`refs.onJoints`).

  Nothing says which way such a load acts, and which way its joint's axis is written says nothing of it. So each figure
  (a sag, a stress, a buckling factor, a foot's load) takes every such load the way that makes that figure worst,
  several acting at one time. The finding names those joints ("with the loads on a and b each the way that sags it
  most", `refs.joints`) and the pose (`refs.pose`). Turning a joint's axis round changes no figure.

  Each load is solved once by itself in each pose and the parts are added up, so no mix of the loads is missed. What
  acts one way only is never turned: a weight, or a motor's push on its stop and its reaction, a pair in a case of its
  own. Of one motor's reactions on several joints only the largest is taken, as they share its torque.

  A belt's share of its carriage's own weight along the travel is that weight, already on the frame, and is not
  counted again. A motor that drives a joint mounted on the frame, the motor itself mounted on a still beam, adds two
  more:
  - Stalled against a hard stop at each end of the travel, it pushes (or turns) with its holding torque through
    its gearing: a lead screw's 2 pi T efficiency over its lead, a belt's 2 T over its pulley's pitch diameter. The
    stop at the joint's place and the motor's mount take that push equal and opposite, along the joint's line, so
    only the frame between them is loaded (cases `<joint> at <end>, <motor> stalled against its stop`,
    `refs.stalls`). A NEMA 17's 0.59 N m through an 8 mm lead screw at 57% pushes 266 N.
  - Turning a hinge, the torque it turns the arm with (its most at its working speed, through its gearing) is held
    at its own mount, either way, as a joint load there.
  A motor that rides on what it drives, or is on no beam, is named as not weighed on the frame.
- `frame.deflection`: the sag at each load's point, at each place in `"frame": { "points": ["x2.top@50%"] }` and along
  every guide's travel, with the joins' springs and with the joins rigid, and the load's own share. The first rests on
  the joins' springs, estimates until the joint rig measures them, and the finding says so (`refs.restsOn`: `estimate`
  while any join's spring is one, even where the springs change no figure; `measured` when every join's is; `beams`
  with no joins); the rigid figure is the least the sag can be.

  The limit is a rail's own parallelism under a guide, else `"frame": { "limit": 0.2 }`, else the task's accuracy,
  else the beam's span over 360. Over it fails. Every beam is held to its own span over 360 too (or `frame.limit`
  where given; never the task's accuracy), by its worst sag anywhere along its length (each element's stations, not
  only its ends and joins), loaded or not: each beam over it fails, and where none is, the beam nearest its limit is
  said as the one pass.

  That sag is the beam's own bending, measured from the line through where it is held (its supports, and its joins to
  beams that reach a support without passing through it), so a short beam hanging from the middle of a long rail is
  not failed for the rail's sag; a beam held at one end only keeps its tip's whole drop, whatever hangs from it. A 3 m
  rail of MISUMI 2020 held at its ends sags about 9.96 mm on its own weight (Roark, table 8.1: 5 w L⁴ / 384 E I),
  against 8.33 mm, and fails.

  A sag is given in mm to three places, or to three figures under 0.1 mm (0.00123 mm, 0.000352 mm).

  Where a beam of the frame is drawn printed, each sag is given after creep too: the frame solved again with the joins'
  springs, each printed beam bending as if at half its modulus (`PRINTED_DEFAULTS.creep_modulus`, an estimate), under
  the loads that last: the weights, and a load `"loads"` says on a joint (which gives no time, so it is taken to be
  held).

  A belt's push or a motor's reaction while it accelerates, and a motor stalled against its stop, last a moment and
  creep nothing, so they are left out, and the finding says so (`frame.solve` marks them `brief` in `refs.onJoints`).

  The worse of the two is held to the limit, and the finding says so, 'after creep (estimate)' (`values.creep`,
  `refs.creep`). A printed 2020 cantilever 150 mm long with 4 kg at its middle sags 0.273 mm at first, within its
  0.417 mm, and about 0.546 mm after creep: it fails.
- `frame.stress`: the largest stress in each beam (axial and bending, from the section moduli) against its alloy's
  strength, and the bending moment at each join against what its printed fitting takes (its design load at its
  screw's distance from the corner, times its margin by finite elements). Under 2 times warns, under 1 fails. A join
  with no strength in the kit (blind, end-tap, a bought fitting) has its largest moment said.
- `frame.buckling`: each beam in compression against Euler's load with both ends pinned, and the whole frame's first
  buckling factor with the joins' springs (each beam cut in four). The first rests on the beam's ends being held from
  moving sideways (a braced bay, fixed feet); a post of a frame free to sway on pinned feet buckles sooner, and the
  second, the whole frame's factor, is the figure that takes that in (`frame.euler`).

  The whole frame's factor is no sum of the loads' parts, so with loads on joints it is searched for: up to 8 mixes are
  each solved, and past that a mix is ruled out only where a bound shows it cannot buckle the frame sooner than one
  already solved. After 150 solves the search stops, and the finding then gives the least factor any mix left could
  have (`values.least`). Under the margin, that warns.

  A load that would tip the frame over with no weight on it (one up on a frame that hangs) gives no such bound: then
  up to 256 mixes, those of eight loads, are each solved. Past that the finding gives the worst found, says that the
  others could not be bounded, and is for information.
- `frame.rack`: each way across the frame (named by the world axis it is nearest), a side push at its top, shared
  among the top corners of its bays, and the sway it causes, with the joins' springs and rigid, as a stiffness in
  N/mm. The push is `"frame": { "rack": { "load": 100 } }` in N, else 20 N (`frame.push`, an estimate: a hand
  steadying it).

  The limit is `"rack": { "limit" }` in mm, else the task's accuracy, else the height over 400. Then each change is
  solved, in the best open bay that way alone and in every open bay that way: gussets at the bay's corners (the gusset
  join's bending added to each corner join's spring in the bay's plane), one diagonal brace (a bar of the bay's
  lightest beam's section, pinned at both corners), and a 3 mm acrylic panel.

  Each gives its stiffness and how many times the open frame's it is. Over the limit it warns, naming the cheapest
  change that brings it under, in the order gussets, brace, panel, one bay before every bay (`frame.order`), and names
  it in `refs.advise` (null where the frame stands within its limit).

  Where bracing every bay that way makes it ten times stiffer or more, the text calls the open stiffness low: the open
  bays hold the push by their joins' bending alone. A bay is four beams round a rectangle in one plane, each
  neighbouring pair joined to each other or both joined to one beam at one place (the top of a corner-post box, whose
  rails join the posts); its corners are the nodes where their axes cross.
- `frame.tip`: whether a frame standing free tips over. A foot stands on a floor, which pushes it up and never pulls
  it down, but the solve holds each foot both ways, so no sag or sway says a frame would fall. This check takes what
  the feet give the frame summed, forces and moments (a fixed foot's moment is the floor pulling one side of it down
  too), which is its weight and what it carries whatever the joins' springs, and takes moments about each edge of the
  outline round its feet seen from above, each foot at its beam end's axis (a pad standing wider only holds it more).

  Under its weight alone, in any pose, loads that last and turn it over an edge fail it. Each edge is failed once, on
  the case that turns it the furthest: the finding names the feet it lifts and how much more its loads turn it than its
  weight holds it, in N·mm (`values.beyond`). A brief push warns instead, as below.

  Then each way `frame.rack` pushes it, both senses, the least push at the top that tips it: under `frame.rack`'s push
  (`"rack": { "load" }`, else `frame.push`, 20 N) it fails (or warns, where it takes a brief push too), naming the feet
  it tips over (`refs.on`), the feet that lift (`refs.lifts`), the push's turn and the weight's hold in N·mm
  (`values.overturning`, `values.restoring`), the push's height above the feet (`values.arm`) and the push that tips it
  (`values.tips`); else it passes with the same figures.

  A load on a joint may act either way: one `"loads"` says, a belt's push, a motor's reaction. So over each edge every
  such load is taken the way that tips the frame, whichever way the joint's axis is written, and several are taken to
  act at one time. The finding names the joints whose loads turn it (`refs.joints`: "with the loads on a and b each the
  way that tips it") and the pose (`refs.case`).

  What acts one way only is never turned round: every weight, a payload's among them. Nor is a pair that cancels inside
  the frame. A motor stalled against its stop pushes on the stop and back on its own mount, equal and opposite, and
  turns the frame over nothing, so its case is read on its weights. A belt's two pulls cancel in the same way, and its
  load is the push of what it speeds up. One motor that turns several hinges gives its most torque to one of them or
  shares it, so its reactions are not added up: the largest is taken.

  A push that lasts a moment may only rock a frame on its feet, so `frame.tip` tells it from the loads that last. The
  brief pushes are the ones `frame.solve` marks `brief` in `refs.onJoints`: a belt's push, and a motor's reaction,
  while it accelerates. Over each edge, a pose with one is read twice: without its brief pushes, and with them.

  Where the loads that last tip it, it fails, on the figures without the brief pushes, and names the case with "its
  brief pushes left out". The loads that last are the weights and a load `"loads"` says on a joint, which gives no time
  and cannot be marked brief in an assembly, so it is taken to last.

  Where only a brief push tips it, `frame.tip` warns and does not fail. The warning names each brief push that turns
  it over those feet (`refs.brief`: the joint, the value, its unit and its note). With no push at the top, it says how
  much more the loads then turn it than its weight holds it (`values.beyond`) and what holds it down once the push is
  over (`values.lastingHold`, in N·mm).

  Under `frame.rack`'s push, the warning gives the push that tips it while the brief push acts (`values.tips`, and how
  many times `frame.rack`'s push that is) and the one that tips it under the loads that last (`values.lastingTips`).
  Over feet that a brief push tips it over with no push at the top, in any pose, that is the warning, and this push is
  read without the brief pushes. So it is where a brief push lifts the whole frame: that tips it over other feet, and is
  warned of there. A pass whose figures are read with a brief push acting names it in `refs.brief` too.

  `frame.rack` gives both pushes beside its sway wherever a brief push brings the figure down: `values.tips` while it
  acts (0 where it tips the frame by itself) and `values.lastingTips` under the loads that last. Where no brief push
  does, it gives `values.tips` alone.

  `values.weight` is what presses on the feet in N. Where the loads pull up with more than the frame weighs, nothing
  does: it is 0, and the finding says how much more they pull (`values.lift`). The check does not know how long a brief
  push lasts or how far the frame would lift: check that the frame settles back, or widen its base, add weight low
  down, push less hard or bolt it down. A wider base does not help a frame that is pulled up off its feet.

  A 2020 box 200 x 200 x 940 weighs 24.8 N and tips at 24.8 x 90 / 930 = 2.4 N. `frame.rack` gives that push beside
  its sway (`values.tips`). A frame held where `"frame": { "supports" }` says is taken as bolted or clamped down, both
  ways, and is not checked: `frame.tip` says so (info); give it feet to have it checked standing free. Feet in one
  line (a portal) tip over the ends of the line; across it only their pads would hold it, which the model does not
  have, and `frame.tip` says so (info).
- Each foot under the frame (printed or bought) is judged at the load the frame puts on it: the largest downward
  reaction at the support it stands on, over the load cases, each alone and with `frame.rack`'s push at the top each
  way and both senses (the push `frame.tip` tips it with), with the joins' springs or rigid, the larger. Each load on
  a joint is taken the way that presses on that foot most (`refs.joints`).

  Its `fitting.margin` names the support, the case and the push that governs (`refs.support`, `refs.case`,
  `refs.push`) and its built `load` and `margin` follow it. A foot placed by a point stands on the support nearest it
  within 50 mm (`refs.matched`, how far off); farther, it holds nothing up and says so, judged at the default load.

  A printed foot is judged by its own model; a bought levelling foot against its rule set's `allowable_load` (`fail`
  over it), and where the set gives none it warns that the foot is not judged. Where the push tips the frame over, the
  solve still holds the lifting feet down, so the figure on the others is the least they carry as it falls. Frame
  sizing does not weigh the feet: its `frame.size` text says so.
- A panel (not a door) on a bay of the frame is a shear web in the model: one diagonal bar across the bay, free to
  bend at both corners (a ball at one, pinned at the other, so it carries no twist and nothing in it spins free when
  the modes split it into pieces), as stiff along it as the sheet in shear in series with its clips' grip.

  The clips' grip (`frame.clip`, 200 N/mm a clip) is an estimate, and `frame.solve` says so; the panel's weight goes
  to its bay's four corners. A panel whose beams make no bay is no web, and its weight is spread along those of its
  beams in the frame, an equal share on each (`refs.laid`).
- `frame.frequency`: the lowest three modes in each pose, the worst named, with each beam's own mass and every carried
  item's and load's mass at the node it is carried at (its rotary inertia about that node is left out), with the
  joins' springs and rigid.

  Against what the machine excites: each stepper's full-step rate at its working speed (a mode within 20% of it,
  `frame.band`, rings while the motor runs at that speed: a warning), and the task's moves (a move ramping to the
  task's speed at its accel, else at the acceleration its motors are planned at (`task.time`), else 500 mm/s², shakes
  the frame at about one over the ramp's time; the lowest mode under twice that warns, under it fails).

  A warning says how many times the stiffness would lift the mode clear, or as many times less mass. With no stepper
  and no task it is information. This is `assembly.frequency`'s question asked of the frame: that finding estimates a
  machine's arm from its tool's stiffness, this one solves the frame it stands on.
- A printed beam in the frame (`"printed"` on its beam item, in the plastic its `"material"` names) is solved with the
  figures printing gives it, and its stress is held to its plastic's strength for its pose: along its layers lying
  down, across them standing up (PETG HF: 34 and 23 MPa). `beam.creep` holds its stress, which a frame carries for
  months, to 0.15 of that strength (`PRINTED_DEFAULTS.creep` of `@rulecad/frames`, an estimate).
- `beam.printable`, given `"frame": { "printed": "petg" }` (or `{ "material", "walls", "infill", "pose" }`): each beam
  is tried printed in that plastic, as the kit's printable profile of its size (`profile-2020-printed` for a 20 mm
  square beam; another section stays as it is, by name), lying down (spliced where it is longer than the bed, its
  strength then half the whole beam's, `PRINTED_DEFAULTS.splice_share`) and standing up where it fits the printer's
  height.

  The frame is solved again with that beam printed and every other as it is, and the beam is held to six margins, each
  1 where it just holds:
  1. every sag the frame checks (each load's point, each named point, each guide) and the beam along its length,
     against the same limits as `frame.deflection`;
  2. its stress against its strength, with twice the margin;
  3. the whole frame's buckling with it printed, solved as `frame.buckling`'s second finding is (each beam cut in four),
     with twice the margin. Every case is judged and the least margin is given. It is judged for every beam, also one
     that no case squeezes: that beam can be what keeps the others upright;
  4. its stress against the creep limit;
  5. every sag again with the beam's modulus at half (`PRINTED_DEFAULTS.creep_modulus`, an estimate), under the
     loads that last (no belt's or motor's brief push): its sag as it creeps;
  6. and where the task's moves shake the frame, its lowest mode at twice their rate.

  Euler's load for the beam alone, with both ends pinned, is given in words only: a post fixed at its foot and free at
  its top buckles at a quarter of it, and the whole frame's solve takes that in. A frame that tips over has a factor of
  0, so none of its beams holds printed.

  Two kinds of frame are not shown to hold, and no beam of them is passed unless no case squeezes anything with it
  printed (pure tension cannot buckle). In one the buckling cannot be solved: the finding says why. In the other only
  the loads hold the frame one way, as it hangs from its pins: the factor given is then the most it can be. Both the
  beam's finding and the frame's say where to hold it.

  A beam kept back so has `refs.notShown: 'buckling'`. Its `values.margin` is then the least of the margins that are
  found, and can be over 1; where it is, `refs.governs` is `buckling`, as that is what keeps the beam back.

  Where the frame as drawn already tips over, or buckles under twice its load,
  no beam is passed either, and the findings say that the frame is what to mend first.

  Loads on joints are tried in every mix of the ways they can act, up to 256 mixes a pose. Past that (nine such loads or
  more) they are tried all one way and all the other only. No beam is then passed: the finding is for information, and
  says that another mix may be worse (`refs.mixesLeftOut`).

  The least is the beam's margin. Where the frame as drawn already misses a sag (`frame.deflection` fails there in the
  beams' own material), that is no fault of printing: there the printed beam is held to the drawn frame's own sag and
  2% more, so it misses only where printing it makes that sag worse, and the frame's finding names each such point
  (`refs.missed`), saying where `frame.deflection` fails too and where it does not look: it checks the load points,
  named points and guides, not each beam along its length.

  A beam that holds says so (pass), with its pose and grams; one that does not says it needs its own material and the
  margin it misses by, `1 / margin`, and on what (info: a design choice, not a fault). A beam drawn printed is tried
  as it is drawn, in its own plastic, and stays printed: one that misses says so, and that a deeper section, a shorter
  span or a metal beam would hold.

  A 2020 post 400 mm tall fixed at its foot with 30 kg on its top, tried in PLA, buckles at about 303 N against its
  295 N, 0.51 of the twice wanted: it misses. It also names the joins that would need changing: a blind, end-tap or
  anchor join screws into the beam's end, where a printed beam has an insert, and a join on a face other than the top
  lands where a printed beam is closed; a bracket or a gusset on its top slot takes either.

  Then the beams that hold alone are printed together and solved once more, any that miss together put back the worst
  first, and one finding lists those that can be printed (`refs.printable`) and those that stay (`refs.metal`). Every
  figure rests on the printed section's walls and infill, its plastic's figures and the creep shares (estimates until
  the beam coupon is measured) and on the joins' springs as they are, which were made for metal beams; the findings
  say so (`refs.restsOn: 'estimate'`).

  A 250 mm 2020 case of twelve beams with 2 kg on a top beam can be printed in PETG whole (its least margin 1.35, its
  top beam's sag as it creeps); a 400 mm 2020 gantry beam fixed at both ends with 2 kg at its middle and 0.1 mm
  allowed misses by 9.8 times ("beam.printable: every beam of a case-sized frame").
- `beam.coupon`: a printed beam held only by two of `"frame": { "supports" }` (no join on it) with a mass on it is the
  beam coupon. Its sag under each mass, F L³ / 48 E I between two bars, and the mass it breaks at (where its stress
  reaches its strength) are predictions `cad measured` takes as `<beam>.sag=<mm>` and `<beam>.break=<kg>`.

  The sag gives the modulus a printed beam bends at (the solve is linear in it: the modulus taken times the sag
  predicted over the sag measured), the break its strength (its own weight's stress plus the stress a kilogram causes
  times the mass), each written as measured to the workspace's copy of the plastic's set: `beam_modulus` and
  `beam_strength` for one printed lying down, `beam_modulus_z` and `beam_strength_z` standing up.

  A printed beam then takes them before the plastic's own figures, and its creep limit follows the strength.
  `"resting"` in `frame.supports` holds a beam from moving and from twisting about its own length, free to bend, as a
  beam lying across a round bar is. The bench's `beam-test` assembly (MEASURE.md, rows 38 and 39) is the coupon.
- `cad beams` also writes `exports/<project>/<assembly>.frame-sag.svg`, the check view: the frame as drawn in grey and
  the shape it takes in red, from the front and from the side, scaled and saying by how much; and
  `<assembly>.frame-mode.svg`, the lowest mode animated, the frame swinging through the mode's shape and back, its
  largest movement drawn as a tenth of the frame's size, in the two views that hold that movement (it starts at one
  extreme, so a viewer that shows no animation shows the mode at its largest).

  Both are pictures of the solve, never part of the model.

| Figure | Formula | Source |
|---|---|---|
| Sag limit with nothing tighter | span / 360 | International Building Code, Table 1604.3, floor members under live load (as reproduced in 780 CMR 1604.3) |
| Beam stress | \|N\| / A + \|My\| / Wy + \|Mz\| / Wz | Beam theory; the section moduli from the profile's rule set |
| A beam in compression | P = π² E I / L² (both ends pinned) | Euler's column; Roark's Formulas for Stress and Strain, 7th ed., table 15.1, case 1a |
| A printed fitting's moment | design load × its distance from the corner × its margin | The fitting's own finite-element margin at its design load, scaled linearly |
| The solve | Timoshenko beam elements, end springs condensed out | `@rulecad/fea/frame` (its README lists its sources) |
| Sway limit with nothing tighter | height / 400 | ASCE/SEI 7-22, Commentary to Appendix C, CC.2.2: drift limits in common use are 1/600 to 1/400 of the height |
| Racking stiffness | push / mean sway of the top corners | Definition; each change solved in the model, not estimated |
| A panel's bar along its diagonal d (bay a by h, sheet t) | G t d² / (a h), in series with d² n k_c / (4 (a + h)²) for n clips of k_c each | Shear of a plate, γ = τ / G; the clips by their strain energy under a shear flow F / a round the edges |
| A sheet's G | E / 2(1 + ν): acrylic 3300 MPa, ν 0.37 | Evonik PLEXIGLAS GS technical information (polycarbonate and aluminium: typical figures, marked community) |
| A move's frequency | 1 / t, t = speed / accel | A working figure (`frame.ramp`); the lowest mode wanted at twice it |
| A stepper's full-step rate | rpm / 60 × 360 / step angle | The motor's step angle and its working speed (`workingSpeed`) |
| A beam fixed at both ends, mass M at its middle (the check of the modal solve) | f = (1/2π) √(192 E I / (L³ (M + 0.375 m))) | Blevins, Formulas for Natural Frequency and Mode Shape (1979), table 8-8 |
| A beam fixed at both ends, load P at its middle (the check of a guide's sag in the error budget) | P L³ / (192 E I) | Roark's Formulas for Stress and Strain, table 8.1, case 1d |
| A bay's diagonal difference to accept (frame.square) | Σ t × span / d over the beams that set the opening, plus Σ s × span / d over its joins; root-sum-square beside it | The derivative of d = √(w² + h²) with a side, ∂d/∂w = w / d; stacked as an arm's error budget stacks its joints |
| A join's play s (frame.square) | 0.1 to 0.3 mm by kind; end-tap 0.25 mm | `JOIN_PLAY` in `@rulecad/frames`, estimates; end-tap is half ISO 273's medium clearance for M5 (5.5 mm) |
| A beam's twist at the tool | twist per metre × length × π / 180 × the tool's distance from the beam's axis | The profile's `twist_per_metre` (MISUMI's JIS special grade figure for its 2020 HFS5) |
| A frame's growth (frame.heat) | α L ΔT, α each beam's material's `expansion` | The material's set: Hydro's EN AW-6063, 6060 and 6005A sheets (23.5, 23.4, 23.3e-6 /K), item's (23.6), EN 1993-1-1 for S275 (12), the figures quoted from ASM's pages for 6061, 7075, 304 and Ti-6Al-4V (community); the plastics' are estimates (no maker's sheet gives one: PLA 68, PETG 60, ABS and ASA 90, TPU 150, PAHT-CF 23e-6 /K). Where a set gives none, 23.4e-6 /K, 6063's (FRAME_HEAT.expansion, community) |
| A printed beam's creep limit | 0.15 × its strength for its pose | Waseem et al. (2020), Polymers 12, 2962: printed PLA held at 0.3 of its strength broke in 1.2 to 2.3 hours; half that share an estimate |
| A printed beam's sag as it creeps | the frame solved with its modulus × 0.5 | An estimate (`PRINTED_DEFAULTS.creep_modulus`), until a sustained load on the beam coupon measures it |
| The beam coupon's sag, between two bars L apart | F L³ / (48 E I) | Roark's Formulas for Stress and Strain, table 8.1, case 1e (simply supported, load at the middle) |
| The beam coupon's modulus and strength | E × sag predicted / sag measured; stress of its own weight + stress per kg × kg at break | The solve is linear in E and in the load |
| A printed fitting's or beam's softening | the plastic's heat deflection temperature, ISO 75 at 0.45 MPa, warned within 10 °C | The plastic's set (`pla.softening` 57 °C, `petg.softening` 69 °C, Bambu's data sheets; `abs.softening` 100 °C, Polymaker's PolyLite ABS sheet); the 10 °C an estimate |

A worked check: a 2020 shelf frame, legs 400 mm, a 600 mm front beam joined blind to the legs 390 mm up, 5 kg at its
middle, sags 0.215 mm by hand with the joins rigid (a beam whose ends turn with the corners the legs and the side
beams' twist hold) and 0.310 mm with the blind joins' estimated 1.5 N·m/mrad springs; the solve gives the same to three
figures (`packages/cad/test/frame-checks.test.mjs`, "frame checks: a shelf frame").

Two more: a 2020 gantry beam, 600 mm, fixed at both ends, with 2.01 kg carried at its middle, rings first at 74.2 Hz;
the formula above gives 74.2 Hz (192 E I / L³ = 461.5 N/mm, M + 0.375 m = 2.1225 kg). An open 2020 cube, 420 mm
square and 400 mm tall, two rings of four beams joined blind to its legs, racks at about 63 N/mm under a push at its
top; one diagonal brace makes it about 2.6 times stiffer (the bay across from it still racks, and the rings twist),
a brace in both bays that way about 240 times ("frame checks: an open cube racks").

## The frames inside an assembly

An assembly used as an item of another can be a frame of its own. `cad check` of the whole judges each such frame, at any
depth, by all the checks it gets by itself, and a frame inside that fails fails the whole.

- Each finding says the way to the frame: `inner: x3 at x3.top@50% sags 3.675 mm`, or `cell.inner: ...` two deep. Its
  `refs` have `frame` (that way) and `assembly` (the frame's own file), and name beams, joins and items as that file does.
  Its `at` is where that is in the whole.
- Frames alike (one file, no values set from outside) are judged once: `left and right: ...`, with both in `refs.frames`.
  One whose values the whole sets is judged with those values.
- What the whole says of every part already (its cut list, what is printed, overlaps) is not said again.
- `frame.inside` says what the frame was judged at: **its own loads, and held where its own file holds it**. What the
  whole rests on it, pulls on it with or holds it by is not in that. Give what it carries in the `loads` of its own file.

  A frame with no feet and no `supports` is taken as held at its lowest ends, which is a guess, and `frame.inside` says
  so. Where the whole holds it another way, name the places in its own `"frame": { "supports" }`.
- `frame.inside` warns where a frame could not be judged, with the reason and the `cad check` to run, and where it stands
  another way up than in its own file (more than 1°, in any pose of the whole), as its weight then pulls another way.
