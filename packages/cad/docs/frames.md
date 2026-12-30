# Frames: beams and joins

Part of [the `cad` reference](../README.md): frames of aluminium beams, the joins between them and screws into their
slots.

<!-- contents -->
**Contents**

- [Beams](#beams)
- [Fastening into a slot](#fastening-into-a-slot)
<!-- /contents -->

## Beams

A frame is beams and the joins between them, every beam a profile from a rule set and every join declared, so its
drilling, screws and stiffness follow. [The frames guide](https://jonibach.github.io/rulecad/docs/building-frames/)
walks one from a spec sheet to a checked box; this section is the reference. In commands:

| Command | What it does |
|---|---|
| `cad rules draft profile <name>`, `cad rules check <name>`, `cad rules draw <name>` | A profile from its spec sheet, checked and drawn ([Models from elsewhere](../README.md#models-from-elsewhere)) |
| `cad measure <beam.stl> --profile <name>` (or a DXF) | A profile from the maker's model or a DXF of its section |
| `cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0` | A beam placed by its ends |
| `cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120` | Two beams joined (Joins, below) |
| `cad new <project>/<assembly> --assembly --frame box --inside 300,300,350 --profile 2020-misumi-hfs5` | A generated frame, expanded and checked as it is made ([A frame from a size](frame-sizing.md#a-frame-from-a-size)) |
| `cad set`, `cad move`, `cad remove` | A frame's fields, a beam moved by its ends, a beam taken out (refused, naming them, while joins use it) ([Projects and assemblies, by command](../README.md#projects-and-assemblies-by-command)) |
| `cad frame <project>/<assembly>` | A generated frame's beams and joins (`--expand` writes them out; `--size` chooses the lightest profiles) |
| `cad check <project>/<assembly>` | The joins, screws and nuts, then the frame solved: `frame.deflection`, `frame.stress`, `frame.buckling`, `frame.rack`, `frame.tip`, `frame.frequency`, `frame.square`, `frame.heat`, `beam.printable`; `--sweep` slides each guide through its travel |
| `cad list`, `cad beams` (`--jigs`), `cad order`, `cad plates`, `cad kit` | The cut list and what to buy, a sheet per beam and the jigs, the build from bars to a square frame, the printed parts on plates, and all of it in one folder ([Building it](frame-building.md)) |
| `cad measured <project>/<assembly> frame.square.<bay>=<mm>` | A squared bay's diagonal difference, measured; the joint rig's and the beam coupon's figures the same way |

Guides (rails, V-wheels, rods, a printed slider, a lead screw) put motion on a beam: [Guides](guides.md).

An item can be a beam, a length of an aluminium extrusion, a tube or a bar from `@rulecad/frames`:

```json
{ "id": "x1", "beam": { "profile": "2020-misumi-hfs5", "length": 300 }, "from": [0, 0, 0], "to": [300, 0, 0], "roll": 0 }
```

- `"profile"` names the profile (`2020-misumi-hfs5`, `profile-4040-item-8`, or a set in this workspace's `rules/`).
  `"length"` is mm from end `a` to end `b`, a number or an expression (`"x1.length"`). Placed by its ends, the length
  may be left out: it is the distance from `from` to `to`, and a length that disagrees with them is refused with both.
  `"material"` names a material set in place of the profile's alloy.

  `"printed": true` makes it a printed part (`@rulecad/frames` printed beams): drawn solid, weighed on `cad list` by
  the plastic its walls and infill lay, laid on a plate as it prints by `cad plates`, off the cut list.
  `"printed": { "pose": "standing", "walls": 4, "infill": 0.6, "end": "nut" }` says how it prints; a tapped end
  becomes a heat-set insert (or a captive nut).

  The printable profiles (`2020-printed` and its sizes) print lying down; another profile prints standing up, and its
  findings say so where it cannot lie down. Standing up, a metal profile's tapped end takes its screw in its bore's
  place (an insert, or with `"end": "nut"` a captive nut: MISUMI's 2020 takes an M3 nut), and a printed beam in its
  place is drawn with its ends' fixings cut in, so a screw into its end is followed into them. The nut leaves a line of
  your printer's round its corners, so a wider line can mean a smaller nut: `beam.end` names it.

  A foot under it names that thread (`"fitting": { "kind": "foot", "profile": "2020-misumi-hfs5", "thread": "M3" }`);
  a screw of another thread into a printed end fails `fasten.end` and names the thread to use. [EXAMPLES](../EXAMPLES.md) chapter 17
  prints a whole case so.
- Placed by its ends, end `a` is at `from` and end `b` at `to`; at roll 0 its top faces up (+z), or +y when it stands
  upright, and `"roll"` turns it about its own axis, in degrees. Or place it with `at` and `rotate` as any item, in its
  own frame: end `a` at the origin, the beam up +z, its top +y. The face names and a picture are in the
  `@rulecad/frames` README ("Face names in an assembly").
- A beam is bought: drawn faint, never on a plate, on `cad list` by profile and length
  (`2 × profile-2020-misumi-hfs5 x 300 mm  a beam  150 g each`, weighed by the maker's mass per metre where the sheet
  gives one), and in the overlap check by its envelope, a plain box less any V tracks along it. `cad check` says each
  beam's mass beside the sheet's, and warns of a length longer than the profile is sold in. Its numbers are values:
  `x1.length`, `x1.width`, `x1.height`, `x1.mass`.
- `"ops"` lists the operations on it, each placed by an address on the beam and dimensioned from end `a`: `cut`,
  `mitre`, `tap`, `access`, `drill`, `counterbore`, `pocket`, `notch` and `deburr`.
  `{ "op": "tap", "at": "a", "thread": "M5" }` taps end a's bore;
  `{ "op": "access", "at": "top@-10", "thread": "M5" }` drills a hole for an M5 screw's key 10 mm from end b;
  `{ "op": "mitre", "at": "b", "angle": 45, "about": "top" }` mitres end b, the length then measured on the long side.

  Numbers may be expressions. Each is cut into the beam's solid (a mitre into its envelope too), and `cad check`
  reports its findings as `beam.op` (a hole into a slot's lips or across a tapped thread, a tap deeper than the bore,
  a hole too near an end, two holes from different faces that meet inside the beam) and thread engagement in the
  alloy. Two holes that are meant to cross each say `"cross": true`. What each takes is in the `@rulecad/frames` README
  ("Operations").
- `cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0 [--roll 90]` adds one.

Every beam has addresses, taken wherever an anchor is: an item's `at`, a joint's `parent` or `child`, a `loop`, a
fit's `a` or `b`, a fit's `access`, and a load's `at`.

| Address | Where |
|---|---|
| `x1.a`, `x1.b` | The middle of each end, its z out of the end |
| `x1.a.1`, `x1.b.2` | A bore in an end |
| `x1.top`, `x1.top.2` | A face's first and second place (a slot, or the face where it is closed), at the middle of the beam |
| `x1.top@120`, `x1.top@-20`, `x1.top@50%` | 120 mm from end `a`, 20 mm from end `b`, half way along |
| `x1.top.2@120` | The second slot of a face that has more than one |

A face's anchor has its z out of the face and its x along the beam toward `b`. An item placed at an address
(`{ "id": "plate", "object": "plate", "at": "x1.top@50%" }`) puts its own origin there, its z out of the face and its
x along the beam, turned by its `rotate` in that frame; it moves with the beam. A distance past either end is refused
with the beam's length: `"top@320" is past the end of profile-2020-misumi-hfs5 x 300: it is 300 mm long`. In a fit, an
address stands for the faces near it, as `item@anchor` does (`"within"`, 10 mm by default).

**Joins.** `"joins"` says how beams are held to each other. Each names an end of one beam (`a`), a place on another
(`b`: a face with a distance where a's end meets it, or an end for a splice, a mitre or a corner) and its kind:

```json
"joins": [{ "kind": "blind", "a": "y1.a", "b": "x1.back@120" }]
```

- A join puts its operations on both beams before they are built, so they are on the cut list and the sheets: a
  `blind` join taps the end of `a` (`tap M5 x 18.5 at a`) and drills an access hole across `b` from the opposite
  face (`access Ø5.3 at front.1@120`), sized for the key of the join's own head (an M5 button head's 3 mm key), and
  an `end-tap` join drills a clearance hole right across `b` instead. A beam's own operation at the same place, written
  either way (`front@120` or `front.1@120`), is the same hole, not a second one.
- Its screws join `"fasten"`, so they are followed, checked and counted as any fasten's are (`1 × M5x12 button` on
  `cad list`). A blind join's button head sits inside b's slot under its lips; an end-tap's cap head sits on the lips
  of the slot across b. `fasten.seat` holds the head to the slot (wider than the opening, and inside the slot, no
  wider than the cavity and no taller than the room under the lips), `fasten.end` takes the thread tapped in a's end
  bore, and `fasten.access` follows the key through the access hole. `"screw"` names another screw (`"M5x12 button"`).
- A `mitre` join (`"b": "y1.a"`, an end) cuts both ends at the angle that halves the corner, about the face the corner
  lies in, each beam's length on the outside of the corner, worked out from where the two beams are (both placed by
  their ends). Its corner key or plate comes later.
- Printed fittings are sized from the project's plastic (`material` in project.json): `pla` and `petg` by name.
  Another plastic is read from its own rule set (`rules/abs.json`), which must give `strength`, `modulus` and
  `density`; where there is none, the build is refused by name.
- A `bracket`, `gusset` or `splice` join with `"fitting": "printed"` adds its printed fitting from `@rulecad/frames`
  (its README, Printed fittings) as an item of its own (`y1-x1-bracket`), placed from where the two beams are (both
  placed by their ends), and a `fasten` for each leg or arm into its beam's slot, with the slot nut the fitting was
  drawn for.

  So the screws are chosen, checked and counted like any fasten's (`2 × M5x12 cap` and their slot nuts), the fitting's
  grams are on `cad list` under Printed, and `join.stiffness` takes the fitting's own bending stiffness by finite
  elements in place of the estimate (its twist stays an estimate). `cad check` says the fitting's own findings of it:
  `fitting.margin` at its named load, `fitting.screw` (the length sold it was thickened for), `fitting.stiffness`,
  `fitting.mass` and the rest (@rulecad/frames' README lists them).
  - A bracket goes on the side of a with more of b, its base leg on b's face and its upright on a's face that looks
    along b; refused by name where its leg would run past b's end there.
  - A gusset lies on a face of each beam that looks the same way, in one plane: an L at a corner, a T where b runs
    on both sides of a; refused where its arm has no room. Which face follows from the beams' directions; `"face"`
    names the other one of b's two faces square to a (the L turned over), so it can miss a third beam at the corner.
    `"shape"` (`"L"` or `"T"`) asks for one: an L where a T would fit (a generated gantry's top side beams, where a
    T's bar would stand in the moving beam's path), and a T is refused by name where b lacks room on one side or the
    plate is turned over.
  - A splice plate lies across two ends on a face they share.
  - `"brace": true` braces a bracket; `"load"` (N) is the design load it is sized to about twice the margin at
    (default 100); `"nut"` chooses the slot nuts' kind.
- An item may also be a printed fitting by itself: `{ "id": "br", "fitting": { "kind": "bracket", "profile":
  "2020-misumi-hfs5" }, "at": "x1.top@130", "rotate": [90, 0, 0] }`. It is a printed part, joined and cut by Manifold
  where the workspace has it; its anchors `b1`, `a1` (and `b2`, ... on a plate) lie on its screws' axes for a fasten's
  `at`. The overlap check measures its body without its tongues, which stand in the slots.
- The printed parts for panels, doors, beams' ends and services are fitting items too (@rulecad/frames' README, Panels
  and doors, Ends and feet, Services), each with the model's own options (`"sheet": 3`, `"length": 200`). Their
  `"kind"` is `panel-clip`, `panel-corner`, `slot-cover`, `panel-edge`, `gasket-strip`, `hinge`, `handle`, `latch`,
  `magnet-catch`, `end-cap`, `foot`, `levelling-foot`, `castor-plate`, `stacking-foot`, `nut-carrier` or `rail-jig`
  (`"rail": "rail-mgn12"`).

  A `nut-carrier` is a printed block that slides in a slot holding a hex nut or a heat-set insert (`"face"`,
  `"thread"`, `"holds"`, `"load"`), or a strip of them (`"count"`, and `"pitch"` in mm from one to the next); the nuts
  it holds go on the list.

  A hinge is two items, `"part": "frame"` and `"part": "door"`, and a levelling foot's pad is `"part": "pad"`.

  A castor plate's castor is an item too: the same fitting at the same address with `"part": "castor"`, the castor's top
  plate, a bought part, never printed. The plate's anchors `c1` to `c4` are its bolts', for a fasten that checks and counts them
  (`{ "screw": "M6 cap", "through": ["foot1"], "into": "castor1", "at": ["foot1.c1", "foot1.c2", "foot1.c3",
  "foot1.c4"], "nut": true, "washer": true }`; `washer` where `fitting.seat` asks for one). With no such fasten the bolts
  are only listed, as the plate's own hardware.

  An end part goes at the end's address (`"at": "x1.a"`); its anchor `b1` is its screw's, and its `ops` say the tap the
  end needs. In a mechanism, hold it as anything else is held: a foot by a `fasten` of its screw into the beam
  (`{ "screw": "M5 cap", "through": ["foot1"], "into": "p1", "at": ["foot1.b1"] }`, the beam's end tapped as its `ops`
  say), and an end cap by a fit that fastens, its pegs standing in the beam (`"overlap": "allowed"`).

  The overlap check measures an end cap without its pegs, which stand in the beam, and an in-slot panel edge or a slot
  cover by what stands above the face alone: the rest lies in the slot by design. A panel item ([Panels and doors](frame-building.md)) holds its sheet
  with clips; a panel corner or an in-slot edge is placed by hand as an item.
- A `bracket`, `gusset`, `splice`, `hidden` or `anchor` join with a bought fitting's set by name
  (`"fitting": "fitting-motedis-bracket-20-b6"`, @rulecad/frames' README, Bought fittings) adds that fitting as an
  item placed where the printed one would go: a reference drawn from its set, listed under Bought with its price.

  Its screws join `"fasten"` into the set's nuts (`2 × M4x8 cap`, `2 × slot-nut-6-motedis-m4-hammer`), so the fasten
  checks hold them as any fasten's; an inner connector's grub screws are part of it, and an anchor connector adds the
  hole its guide needs, drilled across a (on the cut list). `join.stiffness` takes the set's own figures and says what
  they rest on (an estimate in the set, until the joint rig measures it).

  A set made for another profile size or slot family fails `fitting.fit` and places nothing; a set of the wrong kind
  for the join is refused by name. `"fitting": "bought"` alone names the sets there are.
- The other kinds (`cube`, `pivot`, `printed`, and a mitre's key) are checked where they meet and carry their
  stiffness; their fittings come in later releases, and each says so (`join.fitting`).
- A frame's bought fitting is an item too: `{ "id": "cap", "bought": "fitting-motedis-end-cap-20-b6", "at": "x1.b" }`
  (an end cap, a levelling foot, a hinge). At a beam's address it caps the end for `join.end`, and `fitting.fit`
  checks it against that beam's profile: a foot whose stem is not the end bore's thread fails.
- `cad list` prints each bought line's price where its set gives one, and a cost line: the bought items' total (and
  the sets with no price), and the printed parts' plastic at the material's price a kilogram (`pla` and `petg` carry
  one). Fixings and bars are not priced. Swap `"fitting": "printed"` for a bought set and list again to compare.
- `cad check` adds three findings for each join:
  - `join.geometry`: the end meets the face square and flush, where `b` says, on the slot's centre line where the kind
    needs a slot. A beam 2 mm off the face fails with `a gap of 2 mm`, and one 5 mm along names the address it does
    meet at.
  - `join.end`: every beam end is joined or capped (an item placed at the end, such as a foot, caps it).
  - `join.stiffness`: the spring each join puts at a's end when the frame is solved, from `@rulecad/frames`'
    `JOIN_STIFFNESS`. Every figure is an estimate until the joint rig measures it, and the finding says which,
    measured with its date or an estimate.
- `join.drop` predicts the drop of a beam held by one join and nothing else, with a `mass` load on it (on the beam or
  on an item at one of its addresses). A beam that something else also holds gets none: another join, a support or a
  foot on it, or a fasten, a fit or a joint between it (or an item it carries) and a part it does not carry.

  Where the frame is solved on supports it is given (`"frame": { "supports" }`, or its feet), the drop is the frame's
  own: the load alone, with the join's spring, the same figure `frame.deflection` gives for that load alone, and the
  drop with the join held rigid, so the beam the join hangs from bends and turns in it too. Every other join whose
  spring comes from the same rule (another blind join, say) moves with it in that solve, as a figure written back
  moves them all.

  Where it is not (no supports said), the beam the join hangs from is taken as held along its length, as the joint
  rig's base beam is clamped to the bench, and only where it lies along the bench (its whole length at the assembly's
  lowest): the drop is then the beam's own bending, F L³ / 3 E I, and the join turning on its spring k, F L² / k, and
  the finding says it takes the base beam as held. On any other frame with no supports said the drop is not predicted,
  and the finding says to give them.

  It is a prediction `cad measured` takes as `<beam>.drop=<mm>`: it finds the join's spring that gives the drop read
  from the same model, solving the frame again at each step of a bisection over the spring (at most 80 solves), or
  from the rig's closed form, k = F L² / (drop less F L³ / 3 E I), and writes it as measured to the rule the spring
  came from.

  That is the kind's figure in the workspace's `rules/joins.json` (part `joins`, made from `@rulecad/frames`'
  estimates the first time: `blind_bending`, `end_tap_twist` and the rest, for a 20 mm profile), a printed fitting's
  share of its own stiffness by finite elements (`bracket_printed_share`), or a bought fitting's `bending_stiffness`.
  Its sentence becomes what was measured, and where (the joint rig, or the frame by name), and the drop goes in its
  source.

  A drop no more than the beam gives with the join rigid is refused, as is one more than the join could give a million
  times softer, and a refusal of any value writes nothing, not even the joins set's first copy. A spring is the same
  in every frame: measure it on the joint rig where you can, as a frame's own drop rests on everything else the
  frame's solve assumes too.

  The joint rig in `examples/bench/projects/benchmarks` (MEASURE.md, rows 34 to 37) is built for it, and also measures
  a slot nut's hold along its slot, written to the nut's own set as `hold_along`.
- `cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120 [--screw "M5 button"] [--fitting printed]`
  adds one.

## Fastening into a slot

**Fastening into a slot.** A `fasten` whose `into` is a slot on a beam ends in a slot nut under the slot's lips:

```json
"fasten": [{ "screw": "M4 button", "through": ["plate"], "into": "x1.top", "holes": "plate.body", "nut": "drop-in" }]
```

- `into` is a face with a slot (`x1.top`), one slot of a face with several (`x1.top.2`), or a place on it
  (`x1.top@120`, which places the fasten's screws as a group: the middle of their spread along the slot is held to it,
  within the play their holes give, so two screws at 110 and 130 mm pass `x1.top@120`).

  The nut is the one made for that slot's nut family and the thread (`nutFor` of `@rulecad/frames`): `"nut"` chooses
  its kind (`slide-in`, `drop-in`, `roll-in`, `hammer`, `square`, `t-bolt`), and left out, the strongest made for the
  slot. It is placed under the lips as a reference part and counted by its rule set's name on `cad list`
  (`2 × slot-nut-6-misumi-m4-drop-in`).
- `fasten.slot`: each screw lies over a slot's centre line, within the play its hole in the part gives it (half the
  hole less the thread), square to the face, along the beam. A plate drawn for slots 30 mm apart on a face whose slots
  are 20 mm apart fails with the distance, `5 mm off the centre line of x1's top.1 slot`.
- `fasten.length` chooses the shortest sold screw that puts a hexagon nut's height of thread in the slot nut
  (`<thread>.nut_height`, ISO 4032) and stops `FASTEN.floor` (0.3 mm, a working figure) short of the slot's floor.
  The stack is the part, a washer, and the slot's lip. With 3 mm of plate on a 2020 slot an M4 screw has 1.3 mm to
  land in, so `M4x8` fits it and nothing sold fits a 4 mm plate; the finding names the lengths either side.
- `frame.nut`: a slide-in or square nut goes in only from an open end of its slot (every fasten's, a guide's too, in
  every pose). A slot is closed by a join that butts on its end, and the stretch a nut is in by a blind join's head in
  that slot too. Every closure on a way counts, not only the nearest: a head between the nuts and an end closed
  further along closes that way as much as the end, and the finding names each, with an item placed at that end
  (`foot1 off until then`).

  Where joins close both ways, the check fails and names the nut of that thread that goes in through the opening
  (`give "nut": "drop-in"`). Each nut takes its length of the slot, half either side of its screw (the nut set's
  `length`): two nuts whose lengths overlap, or a nut that runs under the head of a blind join in that slot (the head
  taken at its width), fail by name with how far, and a nut that runs past the beam's end fails as `fasten.slot`.
- `frame.preload`: nuts with a way in that a join closes and no way that stays open (the other end capped by an item
  placed there, such as a foot) go in before that join is made. The finding names the beam, the slot, the end, the
  nuts and the join, and `cad order` and the build page list them as the step before the one that makes it
  (`5. Load 2 × slot-nut-6-misumi-m4-slide-in into y1's top slot through its end a, for plate2, before the blind join
  of y1.a to p1.top@170 closes it`).
- `frame.square`: each bay of the frame (four beams round a rectangle in one plane, each neighbouring pair joined to
  each other or both joined to one beam there, as the top and bottom rings of a corner-post box meet through its
  posts: one finder, `baysOf` in `@rulecad/frames/check`, for this, the frame's solve, `frame.rack`, `cad order` and
  the build page), with its two diagonals, inside corner to inside corner, and the difference between them to accept,
  stacked from its parts as an arm's error budget stacks its joints (`squareness` in `@rulecad/frames`).

  Each beam of the bay whose end butts another beam of the bay, or the post its corner meets through, sets the opening
  along it by its cut length: cut t long or short, it moves one diagonal against the other by t × span / d (span the
  opening along that beam, d the diagonal). Each join of the bay's beams lets the end of `a` sit off by its play s
  along `b` (`JOIN_PLAY`, an estimate for every kind): s × span / d, span the opening along `b` (a join to a post
  slips along the post, out of a ring's plane, so it adds nothing to the ring's).

  The difference to accept is their sum, the worst case, with their root-sum-square beside it, and the finding lists
  each term. The cut tolerance is the assembly's `"frame": { "cut": { "tolerance": 1 } }` where given (this workshop's
  saw, also taken by the cut list), else the profile's `cut_tolerance`, else 0.5 mm. A 260 × 200 mm opening of MISUMI
  2020 (d = 328.02 mm) with its two rails butting the posts and four blind joins: 2 × 0.5 × 260 / d + 4 × 0.1 × 200 /
  d = 1.04 mm, 0.57 mm root-sum-square; at ±1 mm it widens by 2 × 0.5 × 260 / d = 0.79 mm, to 1.83.

  Each bay is a prediction: once squared and tightened, measure both diagonals and give their difference to
  `cad measured <project>/<assembly> frame.square.<beams>=<mm>` (the name is in the finding,
  `frame.square.p1-p2-x1-x3`). The ledger keeps it against the prediction, and the finding then says the difference
  measured: within what the cuts and joins allow passes, more warns that the bay leans. The build page's bays carry
  the same figures.
- `frame.heat`, where the assembly gives `"frame": { "heat": { "air": 45, "built": 20, "heaters": [{ "name": "bed",
  "at": [150, 150, 60], "temperature": 60, "reach": 40 }] } }`: the frame grows from the air it was built in (`built`,
  20 °C where left out) to the air it runs in by its material's expansion, ΔL = α L ΔT, for each beam and for the span
  of its beams each way, the span at the largest of its beams' figures (α from the alloy's or plastic's set,
  `expansion`, which every set of the kit's metals and plastics gives; else 23.4e-6 /K for 6063, a community figure).

  A frame of one material grows alike every way, so it stays square; one of several says how far its beams grow apart
  over the longest. Each printed fitting, and each printed beam, is held to its plastic's `softening` (the heat
  deflection temperature its set gives, ISO 75 at 0.45 MPa) at the air's temperature, or a heater's where its drawn
  parts come within the heater's `reach` of its middle: over it fails, within 10 °C of it warns (`FRAME_HEAT.margin`,
  an estimate), and the rest pass in one finding naming the nearest.

  Bad input is refused by name (`frame.heat.heaters 1: reach is how far ...`).
- A blind or end-tap join's head on a slot's lips: `fasten.seat` gives what the lips take, the head's circle less the
  strip of the opening across it (A = π D² / 4 - 2 (c √(R² - c²) + R² asin(c / R)), R half the head, c half the
  opening), at the beam alloy's strength, and the torque for that force (T = K d F, the nut factor an estimate), or
  the screw tightened fully where that is less.

  An M5 button head on a MISUMI 6 mm slot: 17.9 mm² of al6n01-t5 at 205 MPa takes 3677 N, 3.68 N m, and it is
  tightened to half that, 1.83 N m at most (`fixings.load_margin`: a torque's clamp scatters by a quarter to a third).
  The lips' bending is not counted: an estimate, until the joint rig (issue 264) measures one.
