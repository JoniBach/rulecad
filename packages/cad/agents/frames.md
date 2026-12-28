# Frames: beams, joins, panels and the build

Notes for AI agents on frames of aluminium extrusion (or printed beams), from `npx cad agents frames`. They add to
AGENTS.md. EXAMPLES chapters 16 and 17 build a frame and a small case of printed beams; the frames guide
(docs/guides/building-frames.md, on the docs site) walks a profile from its sheet to a checked box. Rails, wheels,
lead screws and belts on a frame are in the machines note (`npx cad agents machines`).

## Starting a frame
- **A frame for a size starts from a generator**: `"frame": { "kind": "box", "inside": [w, d, h], "profile",
  "join": "blind" }` (also portal, table, gantry, shelf) expands into beams, joins, feet and caps before anything is
  checked. Ask by `inside` for what it must enclose, `outside` for what it must fit in (its feet and end caps with
  it); never work the lengths out by hand. A join the kit cannot build yet (cube; bracket, gusset, hidden or anchor
  with no fitting) is refused unless it says `"estimate": true`. Make it with
  `npx cad new <project>/<assembly> --assembly --frame box --inside 300,300,350 --profile … --join blind`, which says
  what it expands into before it writes. Read `frame.generated` for what it made, and
  `npx cad frame <project>/<assembly> --expand` to write it out when it needs changes a generator cannot make, then
  change the beams and joins with `cad set`, `cad move`, `cad add` and `cad remove` as a hand-drawn frame's.
- A new frame project can start from `npm create rulecad my-frame -- --machine frame --size 300x300x350 --profile
  2020-misumi-hfs5`.
- For a beam the kit has no profile for, write its profile from the maker's spec sheet or measure its model: the
  measure note says how (`npx cad agents measure`). `npx cad rules find <word>` lists the rule sets (yours and the
  kit's) with that word in their name, part or description: `npx cad rules find 2020 --part profile`.

## Beams and joins
- **A frame is beams and joins, never loose boxes.** Each beam is a `"beam"` item of a profile from a rule set (the
  kit's or one in `rules/`, never sizes typed into an object), placed by its ends; each meeting of two beams is a
  declared join, and its drilling, tapping, screws and nuts follow from it: never draw a join's holes or type its
  screws. Every join's stiffness and play is an estimate until the joint rig measures it, so every frame figure that
  rests on one (sag, sway, frequency, the diagonals to accept) is reported as resting on an estimate.
- **Beams are held to each other by a join**, not a fasten: `{ "kind": "blind", "a": "y1.a", "b": "x1.back@120" }`
  (`npx cad add join …`), `b` the place on the other beam where a's end meets it. A blind or end-tap join taps a's end,
  drills b and adds its screw to the fasten checks and the list. A bracket, gusset or splice join with `"fitting":
  "printed"` adds its printed fitting, sized from `"load"` (N, default 100) by finite elements, and its screws into both
  beams' slots: report the fitting's grams, margin and stiffness from `cad check` with that load, and say the stiffness
  leaves out the slot nuts. A bought fitting is a rule set named in `"fitting"` (`fitting-motedis-bracket-20-b6`;
  bracket, gusset, splice, hidden and anchor joins): its screws and nuts are its set's, its price goes on `cad list`,
  and its stiffness is its set's estimate, so report it as one. Choose printed or bought from what `cad list` costs
  and what each stiffness rests on, and say both. A `fitting.fit` failure means the set is made for another profile
  or slot: choose another set, never edit the set to pass. The other kinds are checked where they meet and say their
  fitting comes later (`join.fitting`).
- Move the beam to fix `join.geometry`, never the address, unless the address is what was wrong; `join.stiffness`
  says whether it rests on an estimate or on the joint rig's measurement (and its date): report it as it says. A
  `join.drop` is a prediction for a beam held by one join and nothing else, from the frame's solve on the supports it
  is given (or, on the joint rig, its base beam held along its length), to measure and write back with `cad measured`,
  never a figure to tune.

## What the frame check says
- `frame.deflection` gives each sag twice, on the joins' springs and with the joins rigid: report the first with what
  it rests on (`refs.restsOn`), never the rigid one alone. Say where the frame stands with `"frame": { "supports" }` or
  fitted feet, not by moving beams. A `frame.solve` warning that its supports are guessed means neither is given.
- `frame.rack` gives the racking stiffness each way and the gain each change (gussets, a brace, a panel) solves to:
  report the stiffness, the gain and the change it advises, and say the push and the joins' springs are estimates.
- `frame.tip` fails a frame standing free on its feet that its load, or that push at its top, tips over: report the
  push that tips it (`values.tips`) and the feet it lifts (`refs.lifts`), then widen its base or carry the load nearer
  the middle or lower. Say it is bolted down with `"frame": { "supports" }` only where it really is; never lower the
  push to make it pass. Where only a brief push tips it (a belt's push or a motor's reaction while it accelerates,
  `refs.brief`), it warns: report the push and what holds the frame once it is over (`values.lastingHold`,
  `values.lastingTips`), and say it may rock on its feet.
- A load on a joint is taken the way that makes each figure worst: the sag, the stress, the buckling, the tipping, a
  foot's load. `refs.joints` names each such joint. Turning the joint's axis round is no fix.
- `frame.frequency` gives the lowest mode against what the machine excites: report it with its pose, and look at
  `<assembly>.frame-mode.svg` from `cad beams` to see what moves.
- **Sizing.** To choose profiles, give `"frame": { "size": { "profiles": [...] } }` and read `frame.size` (or
  `npx cad frame <project>/<assembly> --size`): report each group's profile with the limit that set it (or the join a
  lighter profile could not make) and its margin, never pick a profile by hand where the sizing can; give `"rack"` to
  hold racking too. Whenever you report a sizing, pass on `frame.size.unchecked` too: the members its stress limit
  could not check, which the sizing chose without it. Write it with `--size --write`, which checks the design it would
  write and writes nothing that fails (it names the checks: fix what they say, or leave out the profile that breaks
  them), then check again.
- `frame.heat` (given `"frame": { "heat": { "air": 45 } }`) says how much the frame grows and holds each printed
  fitting and printed beam to its plastic's softening point: move a failing part from the heat or print it in a
  plastic that softens higher (a beam can be metal), never raise the softening figure.

## Printed beams
- `beam.printable` (given `"frame": { "printed": "petg" }`) says which beams could be printed and the margin each
  misses by: report the margin and what governs it, say it rests on estimates (the printed section, creep) until the
  beam coupon is measured, and name the joins it says need changing. A `beam.coupon` sag or break is a prediction to
  measure on the bench and write back with `cad measured`, never a figure to tune; `beam.creep` fails a printed beam
  held too hard for months: a deeper section or aluminium.
- A beam that needs slots in more than its top face prints standing up from the metal's profile
  (`"printed": { "pose": "standing", "end": "nut" }`): its tapped end takes the thread `beam.end` names, and a foot
  under it takes that `"thread"`. Report each printed beam's pose, grams and the sag `frame.deflection` gives, after
  creep too where it says so (an estimate).

## On the frame
- **A part screwed onto a beam is a `fasten` into a slot**: `"into": "x1.top"` (or `x1.top.2`, or `x1.top@120`, the
  middle of its screws), the part's holes drawn with `v.fixings` at the slot's spacing, `"nut"` the slot nut's kind.
  `fasten.slot` fails a hole off a slot's centre line, with the distance: move the hole. It fails a nut that runs past
  the beam's end, and `frame.nut` two nuts that crowd one stretch of slot: move the part along the beam. `frame.nut`
  fails slide-in nuts in a slot that joins close at both ends: use the kind it names (`"nut": "drop-in"`).
  `frame.preload` lists nuts to load before a join; tell the user, and `cad order` shows them on the step.
- **A bay closed by a sheet is a `panel` item**: `{ "id": "front", "panel": { "sheet": "acrylic", "thickness": 3,
  "bay": ["x1", "z2", "x2", "z1"], "out": [0, -1, 0], "nut": "roll-in" } }`. It is cut to the bay with its clips at a
  pitch, each fastened into its slot; report its size and grams from `cad check` (`panel.size`) and the clips from
  `cad list`. `"door": { "hinge": "z1" }` makes it a door on two printed hinges, turning on a joint: run
  `cad check --sweep` and report what it finds. A turn-button latch shown shut blocks the door in its first degree,
  which is right.
- **A board or supply on a frame is a bought item with `"mount"`**: `{ "id": "psu", "bought": "supply-24v",
  "variant": "LRS-50-24", "mount": { "on": "rail.top@-90" } }`. Its holes come from its rule set (`mount_holes`, x then
  y for each); add them from the maker's drawing, with their source, before mounting a device whose set has none. A
  wire along a beam is a run in its `via`, `{ "along": "rail.front", "from": 300, "to": 60 }`: report its length and
  its clips from `wire.length` and `wire.run`.

## Cutting, building and handing on
- **Beams are cut and drilled by hand from their sheets and jigs**: `npx cad beams <project>/<assembly>` writes a
  cut-and-drill sheet per mark, and `--jigs` writes the jigs as a plate in `exports/` (a drill guide per distinct
  hole across a beam, a tap guide per tapped end, a cut-length stop per length, a squaring corner of the hand each
  square join takes), each marked with the marks it is for. Report each jig's grams and margin and that it prints
  clean; a hole too far from both ends for one print is a `jig.drill` warning: say to mark it from the sheet. A
  `jig.tap` or `jig.square` warning is a tapped end or a join with no jig that fits: tap it by eye, or square it with
  an engineer's square.
- **A frame's build is `cad order`**: from bars to a square frame in numbered steps (cut, drill and tap, sides built
  flat and squared, nuts to load, joins with their torque, the diagonals, then the rest). Give the user its steps and
  its diagonals (`frame.square`: each and the difference to accept, stacked from the cut tolerances and the joins'
  play; `"frame": { "cut": { "tolerance": 1 } }` where the user's saw holds less than the profile's figure). Once
  squared, the difference they measure goes back with `cad measured <ref> frame.square.<beams>=<mm>`. If it is refused
  for a slot's nuts, change the nut to the kind it names; never reorder the joins to get round it. Where a side is
  built on the frame, not flat, the build says why; pass that on. Its load and "Slide ... screw into ... head first"
  steps give each nut and head a way into its slot: pass them on as written. `cad check` counts the same steps.
- **To hand a build to someone, write its kit**: `npx cad kit <project>/<assembly>` writes
  `exports/<project>/<assembly>-kit/` (the build page as README.md, buy.csv, each plate's 3MF and the jigs', each
  mark's sheet; `--pictures` adds the steps' pictures). It refuses a design whose check fails: fix the failures, never
  hand on a kit of one. `npx cad plates` lays out every printed part by material, with a frame's jigs beside them.
