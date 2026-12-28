# Frames: guides for motion

Part of [the `cad` reference](../README.md): rails, V-wheels, printed sliders, rods, lead screws and belts on a beam.

<!-- contents -->
**Contents**

- [Guides](#guides)
<!-- /contents -->

## Guides

**Guides.** `"guides"` puts linear motion on a beam: a miniature rail screwed down on a slotted face and its carriages
(@rulecad/frames' README, Guides):

```json
"guides": [{ "kind": "rail", "rail": "rail-mgn12", "carriage": "MGN12H", "on": "x1.top", "from": 50, "length": 300 }]
```

- The rail is a bought item named by the guide's `id` (`g1`, `g2`, ... by default), placed at `from` mm along the
  face from the beam's end a. Its screws are a fasten into the slot, one in each hole at the rail's pitch, so
  `fasten.length` chooses them, the slot nuts are placed with them (`"nut"` chooses their kind), and `cad list`
  counts both: an MGN12 cut to 300 mm takes twelve M3 cap screws 25 mm apart and twelve M3 slot nuts.
- Where no slot nut is sold for the rail's thread (an MGN7's M2 in a 2020's 6 mm slot), `"nut": "printed"` puts a
  printed carrier strip in the slot under the rail instead: a `nut-carrier` fitting item `<id>-nuts`, one hex nut
  under each hole, slid in from the beam's end.

  The rail's screws go into its nuts as a fasten, and `cad list` counts the strip with its grams and each nut once. An
  MGN7 cut to 200 mm on a 2020 takes a 189 mm strip of 9.3 g of PLA, thirteen M2x8 cap screws and thirteen M2 hex
  nuts; each nut holds about 905 N straight out of the slot (an estimate until tested).

  Where no carrier fits the slot either, `guide.fit` fails and says why.
- Each carriage (`"carriages"`, 1 by default) is a bought item `<id>-carriage-1`, ... on its own sliding joint
  `<id>-1`, ... along the beam, from 0 to its travel: its share of the rail less its length with its seals. The
  poses `<id>-a` and `<id>-b` put every carriage at the start and the end of its share; `cad check --sweep` slides
  each through its travel. A carriage's anchors are `top` and `t1` to `t4` (its tapped holes, from its top), for a
  table fixed on it.
- `cad check` says, for each guide:
  - `guide.holes`: the holes, their pitch and the end distance (`guide.end` where an end is past half the pitch)
  - `guide.travel`
  - `guide.fit`: the rail on the face, a slot nut for its screws, its ends on the beam and clear of a beam joined
    across its face
  - `guide.budget`: what it adds to an error budget. It is said after the frame is solved, its beam sag the frame's
    own figure under the rail (the one `frame.deflection` gives), and the rail's estimate only where the frame is not
    solved
  - `guide.jig`: a printed jig that centres the rail while it is screwed down, as a `rail-jig` fitting item
- Each carriage's loads are held to its ratings at every pose (`joint.moment`): the weight of all it carries and the
  masses of `"loads"` hung on it, as a force and a moment about its middle on the rail's top, in its own frame.
  Each load over its rating (C0, MR, MP, MY), summed, is how much of the carriage it uses: past 1 it fails and names
  the rating, under 2 times over it warns. How they combine is an estimate, said as one.
- A task whose chain runs through a carriage's joint counts the rail's terms in its error budget (`task.accuracy`):
  its running parallelism and its carriage's play from its rule set (`spec`), the beam's straightness over the rail
  from the profile's, and the beam's sag.

  Where the frame is solved (the assembly has joins or a `"frame"`), the sag is the frame's own figure along the
  guide's travel, worst over the poses (`frame.deflection`), tagged as the frame's figures are (`estimate` while any
  join's spring is, `measured`, or `derived` with no joins); else it is the rail's own estimate, the beam pinned at
  its ends under its own and its carriages' weight.

  The beam's twist is a term too: the profile's `twist_per_metre` over the guide's length turns the carriage about the
  beam's axis, which moves the tool by that angle times the tool's distance from the axis (3.33° a metre over 500 mm
  with the tool 23 mm from the axis: 1.665° × π / 180 × 23 = 0.668 mm). Wheels and sliders, which run on the beam
  itself, take its straightness and twist the same way; rods and screws span between holders at their ends and take
  neither.

  A slide is solved at the middle of its travel as well as at its ends, where a carriage between two supports bends
  its beam most.
- Refused by name: a kind not built yet (a belt), a face that is not a beam's slotted face, `on` with a distance (that
  is `from`), a rail past the beam's end, a carriage its set has not got, and a rail too short for its carriages.

A carriage on V-wheels runs on a V-slot beam's own tracks, and a printed slider in or over a slot:

```json
"guides": [{ "kind": "wheels", "wheel": "v-wheel-solid", "wheels": 4, "on": "x1.top", "from": 50, "length": 400 },
           { "kind": "slider", "mode": "over", "size": 40, "on": "x2.top.1", "from": 100, "length": 200 }]
```

- For wheels, `on` is the face the plate lies over; its wheels run in the V tracks of the two faces either side, and
  `from` and `length` are the stretch of the beam it rolls along. The plate is a printed fitting (`wheel-plate`)
  `<id>-carriage-1` on the sliding joint `<id>-1`, from 0 to the stretch less its length over its wheels; the wheels
  are bought items `<id>-wheel-1`, ... held to the plate at its anchors `w1`, `w2`, ..., the ones on the second side
  on eccentric spacers.

  `cad list` counts the wheels, the plate's grams, and its screws, lock nuts, washers and spacers. The plate's anchor
  `top` takes what it carries.
- Where each wheel seats comes from the slot's track and the wheel's rim (`guide.fit`, with the axle's distance from
  the face). On a face with no V track (a plain T-slot) the guide is refused, saying why and what guides there
  instead.

  `guide.seat` compares the seat with the maker's own plate and warns when the eccentrics, on one side only, cannot
  take up the whole difference, `guide.preload` gives the eccentrics' range, and `guide.rating` each wheel's ratings,
  which rest on its plastic's contact pressure (an estimate).
- Each plate's loads are shared among its wheels at every pose (`joint.moment`), each wheel's radial and axial load
  over its ratings: past 1 it fails and names the most loaded wheel. The sharing is an estimate, said as one.
- A slider is a printed fitting (`slider`) on its sliding joint along the slot `on` names, over it (a shoe and a key,
  the default) or in it (`"mode": "in"`, a block under the lips, put in from the beam's end); `size` is its own
  length. Its clearance a side is the printer's fit, and `guide.friction` says its friction and wear rest on working
  figures until they are measured.
- The overlap check measures a beam by its envelope less its V tracks. A wheel is checked whole: its rim in the track
  is clear, and a rim out of the track, or a part or beam across the track's line (an end cap, a crossing beam), is
  found. A slider's key, which stands in the slot's opening, is left out of the check. `guide.fit` checks the rim's
  seat in the track.

Two smooth rods carry a printed carriage on linear bearings, and a lead screw drives it from a motor; an endstop homes
it. Each is placed by an address: the rods' holders at the ends of the stretch on the face, the motor plate before
it, the switch's mount where its address says:

```json
"guides": [{ "kind": "rods", "on": "x1.top", "from": 60, "length": 101, "endstop": { "at": "x1.front@82" } },
           { "kind": "screw", "guide": "g1", "screw": "t8-screw", "motor": { "model": "28byj48", "microsteps": 1 } }]
```

- A rods guide puts printed holders (`rod-holder`) at `<beam>.<face>@from` and `@from + length` (`<id>-holder-a` and
  `-b`), saddles screwed into the slots of the faces either side, one fasten a leg. The rods (`rod`, default `rod-8`)
  are bought items cut to the stretch, at holder a's anchors `r1` and `r2`; the carriage (`rod-carriage`,
  `<id>-carriage-1`) slides on the joint `<id>-1` with its bearings (`bearing`, default `lm8uu`) at its anchors `lm1`
  and `lm2`.

  Its travel is the stretch less the two holders, a millimetre's gap at each and the carriage with the nut's flange.
  `spacing` and `height` set the rods' place; their defaults leave room for what goes between and under. `"nut"`
  chooses the kind of slot nut the holders', the motor plate's and the endstop mount's screws go into: on a beam whose
  ends are both joined, a slide-in nut is shut in (`frame.nut` fails), so give `"nut": "drop-in"`. The carriage's
  anchor `top` takes what it carries.
- A screw guide names the rods guide it drives (`guide`). It adds a printed motor plate (`motor-plate`, `<id>-plate`)
  before holder a, the motor (`<id>-motor`, a motor item: give its `model` and any of `microsteps`, `duty`, `speed`,
  `current`, `driver`) at the plate's anchor `motor`, the coupler and the screw at its anchor `coupler`, a ball
  bearing for the screw in each holder (`support`, default `bearing-608`, or null) and the lead nut on the carriage's
  anchor `nut`.

  The motor drives the carriage's joint with `leadscrew` from the screw's set (its lead, diameter, pitch diameter and
  flank) and `friction` (default the set's, an estimate), so `motor.torque`, `motor.speed` and `motor.holds` read the
  drive's ratio as they do any lead screw. A lead screw's efficiency is the t8-screw set's formula, tan(a) / tan(a +
  atan(f / cos 15°)) at its pitch diameter: a T8 at friction 0.15 passes 66%, 52% and 36% at leads of 8, 4 and 2 mm.

  A hand-written `leadscrew` may give `pitch_diameter`, `flank` and `friction`; what it leaves out is `MOTOR_CHECK`'s
  (a T8's 1 mm under the diameter, 15° and 0.15), and the findings name it. `guide.drive` and `guide.coupler` (how far
  the shaft reaches into the coupler) say what was placed. A screw on a rail or wheels is refused: a rail's carriage
  is driven by a belt.
- An endstop's printed mount (`endstop-mount`) goes at a side face's address (`endstop.at`), the switch (`switch`,
  default `endstop-10t85`) on it; a flag on the carriage's far end meets its lever. Where that happens is the joint's
  lower end and its `home` (`guide.endstop`). A switch the flag cannot reach, or a mount over a holder's leg, is
  refused, naming the address where it trips at the travel's start.
- Each carriage's loads are shared between its bearings at every pose (`joint.moment`) against their static rating;
  a moment on one bush is taken as a couple along it, an estimate, said as one.
- Each rod's sag under the carriage, at the middle of the stretch, at the worst pose (`rods.span`), fails past 0.1 mm:
  the rods a beam the whole stretch long, their ends free to tilt in the holders (Roark's formula, an estimate). Give
  the rods guide `"sag"` (the most allowed, mm) for another limit, and `"fixity": "clamped"` where the holders hold the
  rods square (a quarter of the sag).
- A screw guide's screw is held to Euler's buckling load on its root diameter against the thrust its motor pushes at
  its holding torque, a stall or a crash into an end (`screw.buckling`), and to its first critical speed against the
  fastest its motor turns, the motor's `speed` where given (`screw.whip`): a failure past either, a warning past 80%
  of it.

  Its ends are pinned with a bearing in each holder, fixed at the motor and free at the other end without
  (`"support": null`), and the screw's whole length is taken. A screw set of your own goes in the workspace's
  `rules/`, with `"part": "leadscrew"` and its `root_diameter` (a T8 of lead 2: the kit's `t8-screw` with its lead 2
  and one start).

A timing belt drives a rail's one carriage: a pulley on a motor at the beam's end a, a toothed idler past the rail's
end, both belt ends in a printed clamp on the carriage. The belt guide names the rail guide and the motor, and places
the rest by addresses (`examples/bench` `axes/x-belt` is one, written by the edit commands):

```json
"guides": [{ "kind": "rail", "rail": "rail-mgn12", "carriage": "MGN12H", "on": "x1.top", "from": 30, "length": 300 },
           { "kind": "belt", "guide": "g1", "motor": { "model": "nema17", "microsteps": 16, "current": 1.2 }, "accel": 3000 }]
```

- It adds:
  - a printed motor plate (`belt-plate`, `<id>-plate`) at `<beam>.<face>@0`, its tab screwed into the face's slot and
    the motor (`<id>-motor`) hanging under it past the beam's end;
  - the pulley (`pulley`, default `pulley-gt2-20`; `<id>-pulley`) on the motor's shaft;
  - a printed clamp (`belt-clamp`, `<id>-clamp`) at the carriage's `top`, screwed into the carriage's own tapped holes;
  - and the idler (`idler`, default `idler-gt2-toothed-20`; `<id>-idler`) on a printed block (`belt-idler`,
    `<id>-idler-block`) past the rail's end, which is the tensioner: its two screws go into slot nuts in the beam's
    slot, so loosened it slides along it.

  `idlerAt` places the block (default room short of the beam's end b), `across` moves the idler's axle off the belt's
  square line, `tension` sets each span (default 25 N, an estimate), `cut` says the length the belt is cut to,
  `height` raises the belt's middle over the face (the pulley further up its shaft), `belt` its set (default
  `gt2-belt-6`).

  The rail starts after the plate's tab and ends before the block, or the guide is refused naming where to put it.
- The motor drives the carriage's joint with `belt` from the sets (the pulley's teeth, the belt's pitch, stiffness and
  width), so `motor.torque`, `motor.speed` and the step's term in the error budget read 20 × 2 = 40 mm a turn. Its
  load is what the belt pushes: everything the carriage carries (the mass the motor checks count, a mass declared at
  the tool and the task's payload counted once, the larger) at `accel` (the guide's, else the task's, else 1000
  mm/s²), a load on the joint that `motor.holds` leaves out (it is not there at rest).

  The push goes either way along the travel, so on an upright or sloping axis it adds to the weight: 1.04 kg on an
  upright 2020 at 5000 mm/s² needs 10.18 + 5.19 = 15.37 N. Its shaft turns square to the travel (`motor.axis`).
- `belt.length` gives the path by the belt's pitch line, the length to cut it (whole teeth that stretch to the path at
  the tension) and to buy, rounded up to whole metres (`cad list` shows `gt2-belt-6 x 1000 mm`). `belt.tension` holds
  each span, with the push and the weight along the travel, between the belt's least static tension and its rated
  tension.

  The motor holds the pulley, so the carriage hangs between the pulley's span a and the idler's span b, each as stiff
  as one over its length, and a push F changes span a by F b / (a + b) and span b by F a / (a + b): half each only
  with the two spans equal. The check walks the travel for where the spans differ most (on the kit's layouts, the
  travel's start, near the motor, where span a is short and takes most of the push), and says where the carriage is
  then, which span it is, both lengths and its share; `values.at` is that place, mm along the beam.

  On the bench's X axis span a takes 92% of the push there. `belt.rub` fails a run that rubs the beam, the rail, the
  carriage, the clamp or anything else on the carriage (by its box) anywhere through the travel, naming the run, the
  part and where; for a part on the carriage it gives the `height` that clears it by 1 mm. Its pass says how far the
  return run passes over the carriage's top (3.4 mm for an MGN12H on a 2020), the room a part on the carriage's free
  holes has under it.

  `belt.line` fails an idler off the pulley's line past 0.25° (an estimate). `belt.tensioner` says where the block
  must slide along its slot to tension the belt as cut, and fails when the slot has no room left there, saying how
  much shorter or longer to cut it. `belt.stretch` gives the belt's stretch under the push, the term `belt stretch` in
  a task's error budget.
- The belt is drawn where the carriage starts its travel and left out of the overlap check: its runs move with the
  carriage, so `belt.rub` holds them through the whole travel. The plate, the clamp and the block each report their
  grams, their margin and how they print, and pass printcheck as drawn.
