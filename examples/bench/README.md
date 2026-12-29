# The benches

The kit's own workshop: twelve projects of designs to be printed and load-tested, measured or built, each showing one
part of rulecad at work. The first, the `bench` project, is what gave the folder its name: test blocks for rulecad's
topology optimisation, five levers (2D, flat) and four wall brackets (3D), to be loaded on one rig, with the rules they
share in `rules/bench.json`. The table below lists every project.

<!-- trust: written by node scripts/trust-note.mjs from the rule sets and the bench ledgers; do not edit by hand -->
**Nothing here has been printed and load-tested yet.** Every figure below is a prediction until a ledger holds readings:

- The lever and bracket benches ([`results.json`](results.json)): 9 specimens predicted, 0 measured.
- The flexure samplers ([`projects/flexures/results.json`](projects/flexures/results.json)): 23 specimens predicted, 0 measured.
- The benchmark prints ([`projects/benchmarks/MEASURE.md`](projects/benchmarks/MEASURE.md)): 2 of 47 measurements have a result.
<!-- /trust -->

## Running it

This folder is a workspace of its own: copy it anywhere and install the kit into it first. `npm install` reads
`package.json` here and installs the `cad` command (`@rulecad/cad`) and the packages the designs and scripts import.
Inside a checkout of rulecad, the root's `npm install` has done this already: don't run it again here.

```sh
npm install
npx cad status                    # every project and its designs (and any its project.json doesn't list)
npx cad check gears/tensioner     # build each part, check how it prints and how it goes together
```

## The projects

Each project is a folder in `projects/`. "Works on paper" means its checks pass as the files stand; none of the
projects has been printed and measured yet (the note above). Times are a first `cad check`, with nothing kept from an
earlier run, on a laptop; an object's own check is usually quicker than its assembly's.

| Project | What it shows | Key command | Status | Check takes |
|---|---|---|---|---|
| `arm` | A SCARA arm sized from its task (an A5 sheet, a pen, 0.3 mm at 50 mm/s), on a compound planetary gearbox; then lifting, with a gripper and a Z axis. [EXAMPLES chapters 12 and 13](../../packages/cad/EXAMPLES.md), [STREAMER.md](projects/arm/STREAMER.md) | `npx cad check arm/arm` | Works on paper: checks pass, with warnings of estimates still to measure; the firmware runs on a simulated board. Not built yet | about 40 s |
| `axes` | A belt X axis on a 2020 beam, every line of it written by commands ([below](#a-belt-x-axis-on-a-2020)) | `npx cad check axes/x-belt` | Works on paper: passes with no warning. Not built yet | about 5 s |
| `bench` | The lever and bracket benches: does the optimiser make a stiffer part, and how close are its predictions ([below](#the-lever-bench)) | `npx cad check bench/lever-bench` | Works on paper: checks pass (the lightened plate is warned as likely to break, on purpose). Not printed yet | about 45 s; each optimised bracket's own check 4 to 9 minutes, its optimisation first |
| `benchmarks` | The measurements a robot joint rests on: small prints, one test each ([MEASURE.md](projects/benchmarks/MEASURE.md)) | `npx cad check benchmarks/fit-bar` | Works on paper, but for two: the holds coupon fails one check on purpose, and the print-in-place shoulder fails its support check. 2 of 47 measurements have a result | about 5 s |
| `enclosures` | A pot whose lid snaps on, sized from the pull it must hold, and a box with a USB-C port checked against a plug | `npx cad check enclosures/snap-pot-closed` | Works on paper: checks pass. Not printed yet | about 5 s |
| `fittings` | A kit of printed fittings for 2020 beams, sized from their loads ([below](#a-kit-of-fittings-for-2020)) | `npx cad check fittings/kit-2020` | Works on paper: checks pass. Not printed yet | about 10 s |
| `flexures` | Samplers of printed flexures with predicted stiffness and travel, to measure; a folding tray, a lattice, a kirigami panel, a tube ([README](projects/flexures/README.md)) | `npx cad check flexures/sampler` | Works on paper: checks pass, with warnings about first layers and estimates still to measure. Not measured yet | about 5 s |
| `gears` | A gear sampler that sets the kit's backlash and smallest module, and a strap tensioner ([below](#the-gear-sampler)) | `node projects/gears/report.mjs` | Works on paper: checks pass; the tensioner's pawl seat is set by eye. Not printed yet | about 20 s |
| `launcher` | A disc launcher whose spring, sear, trigger and feeder are printed flexures ([README](projects/launcher/README.md)) | `npx cad check launcher/launcher` | In progress: the in-line action fails the newer checks. Failed prints: the flat action printed poorly and the pinned-cartridge pistol failed | about 10 s; `launcher/inline` takes minutes |
| `leg` | A leg from the arm's parts on a stand that reads its stance on a scale, and four of them as a quadruped. [EXAMPLES chapter 14](../../packages/cad/EXAMPLES.md), [STREAMER.md](projects/leg/STREAMER.md) | `npx cad check leg/stand` | Works on paper: checks pass, with warnings of estimates still to measure. Not built yet | about 2 minutes; the quadruped about half an hour |
| `mechanisms` | Mechanisms printed flat in one piece and checked through their whole cycle: a key with a click, a wave spring, a push-push latch ([README](projects/mechanisms/README.md)) | `npx cad check mechanisms/key` | In progress: the key works on paper with three warnings (one an estimate still to measure), the wave spring fails the newer checks, the latch does not hold yet | about 20 s |
| `showcase` | What topology optimisation does with empty space: skeletal parts, their optimisations shipped in `results/` | `npx cad check showcase/tree` | Works on paper: checks pass from the shipped results. `guitar` is not listed: its optimisation needs more than 8 GB; its gables are drawn a little steeper than 45° to work round a boolean's tilt (limit 4 in [LIMITS.md](../LIMITS.md)) | about 20 s |

## The lever bench

A test block for rulecad's topology optimisation (`cad optimise`, @rulecad/topopt), built to be measured. Five
specimens weigh the same, fit the same envelope and are held and loaded the same way. The only difference between them
is where the material is. Print them, hang weights on them and read a dial gauge. The results show whether the
optimiser makes a stiffer part, and how close its predictions are for printed parts.

### The specimens

Each is a cantilever lever, 6 mm thick and printed flat, inside a 140 × 40 mm envelope (`rules/bench.json`). It is
held by two M5 bolts in line at one end and loaded through an M4 bolt 120 mm from the first, in its own plane (the
specimen stands on edge in the rig). Each fills half the envelope: 16,800 mm³, about 21 g of PLA. `cad check` holds
every specimen's volume to within 1% of that.

| | Object | What it is | Predicted stiffness, straight down |
|---|---|---|---|
| A | `bench/lever-bar` | A plain bar of the same length and mass. Its prediction is the simplest and surest (it's close to beam theory), so it also measures your printed material's stiffness. | 27.1 N/mm |
| B | `bench/lever-plate` | The whole envelope with a row of four windows: the usual hand-made lightening. | 3.58 N/mm |
| C | `bench/lever` | The stiffest layout the optimiser finds for the straight-down load (`problems/lever.json`). | 96.3 N/mm |
| D | `bench/lever:both` | Optimised for a second load too, 45° from straight down. | 95.6 N/mm (184 N/mm at 45°) |
| E | `bench/lever:milled` | C's problem, with its profile milled through a 6 mm plate by a 4 mm end mill (`mill` from +z with a `tool` of 2 mm radius): no window narrower than the tool, every inside corner rounded to its radius. | 95.2 N/mm (176 N/mm at 45°) |

E is for a shop with a router or a mill rather than a printer (it prints as well as the others). Its tool's radius
is a third of the plate's thickness, the inside corner the Protolabs Network machining guide gives for a pocket that
deep (the kit's `mill-3axis` rule set). Milling costs it 1.1% straight down against C (95.2 against 96.3 N/mm). `cad optimise
bench/lever:milled` says what is left for the tool: the design has no member narrower than a 4 mm end mill, and the
bolt holes (16 cells on the 1 mm grid) are, so drill the holes.

The predictions are from `cad check` (the analysis in @rulecad/fea, with Bambu Lab PLA Basic's data sheet modulus,
2580 MPa in its edition V3.0), verified: each specimen is analysed on cells smaller than the optimiser's (0.5 mm for the
levers, 0.8 mm for the brackets) and again on cells a quarter bigger, and its stiffness has settled to within 5% (one
exception, below). Each specimen's report is in `.preview/bench/` after `cad check`: peak stress and where, safety factor, and
the largest movement. They change when the material rule changes.

The lightened plate (B) is the one to watch: under the analysis's full 20 N its peak stress is 38.2 MPa at the corner
of a window, over PLA's 31 MPa across its layers (0.812 times its strength), so `cad check bench/lever-plate` warns
that it is predicted to break. It is left as it is on purpose: it is the hand-made layout the others are measured
against, at the same mass, and it is tested far below that load (stop at about 0.3 kg, below). Load it gently: at
about 2 kg it may crack, which is a result in itself. `cad optimise bench/lever` draws the optimised layout in
`.preview/bench/`.

### The rig

- `bench/rig`: a wall on a base. G-clamp the base to a bench so the wall's end is at the bench's edge; the specimen
  bolts flat against the wall's front with two M5 × 20 socket screws, their nuts in the pockets behind, and reaches
  out past the edge.
- `bench/gauge-arm`: bolts on top of the wall (two M5 × 35, their nuts slid into the wall's side slots) and holds a
  dial indicator's 8 mm stem over the load bolt, pinched by an M4 × 40. The gap from the arm to the bolt's head is
  `bench.gauge_gap` (20 mm): change it to suit your indicator. A digital calliper's depth rod, resting on the arm,
  works too, with less resolution.
- `bench/hanger`: hangs on the load bolt (an M4 × 16: head, hanger, specimen, nut), with an eye for a strap or S-hook.
  Weights can be gym plates, or bottles of water weighed on a kitchen scale.

`bench/lever-bench` is the whole rig assembled with a specimen, for checking that it all fits: `cad check bench/lever-bench`.

### Printing

Print every specimen the same way, and write down how in `results.json`:

- flat on the bed, 0.2 mm layers;
- 100% infill, or enough walls to be solid, so the slicer's infill doesn't change the result;
- the same printer, filament and spool for all five;
- three prints of each;
- left for a day before testing.

Print the rig parts solid too: the rig must be far stiffer than any specimen.

### Testing

1. Bolt the specimen to the wall, hang the empty hanger, and set the dial indicator's plunger on the load bolt's head
   with a little preload. Zero it.
2. Add weights in steps, reading the gauge at each. Keep every specimen in its straight-line range: stop before it
   moves 1 mm (the lightened plate gets there with about 0.3 kg; the others take 2 kg or more).
3. Take the weights off and check that the gauge returns to zero. If it doesn't, the specimen has crept or slipped:
   tighten the bolts and repeat.
4. Repeat three times on each print.

A specimen's stiffness is the slope of load (N: kg × 9.81) against movement (mm), fitted through the readings.

### Recording results

`results.json` holds the predictions, the print settings and every reading. Fill in each reading as
`[load_kg, gauge_mm]`. Then:

- **Your material:** from the plain bar's measured stiffness, your printed material's modulus is the data sheet's
  times measured over predicted. Record it as `"kind": "measured"` in `rules/pla.json` (the copy of the kit's set a build makes), then run `cad check` again
  for new predictions.
- **The tool:** with the modulus calibrated, compare measured and predicted for B to E. The gap shows how far the
  analysis can be trusted for printed parts.

The bench passes when the optimised specimens are clearly stiffer than both A and B (by more than the spread between
repeats), and the calibrated predictions are within 30% of the measurements.

## The bracket bench

A 3D test block on the same rig: a wall bracket, bolted to the wall's face by the same two M5 bolts and reaching
straight out from it 80 mm to a load bolt, where the hanger hangs. Four brackets of equal mass (27,520 mm³, about
35 g of PLA) fill the same envelope (40 × 40 × 86 mm) and are held and loaded the same way:

| | Object | What it is | Predicted stiffness, straight down |
|---|---|---|---|
| A | `bench/bracket-web` | A back plate and a plain upright web to the load boss: the usual hand-made bracket. | 95.2 N/mm |
| B | `bench/bracket` | The stiffest bracket the optimiser finds (`problems/bracket.json`), ignoring how it prints. | 141 N/mm |
| C | `bench/bracket:printable` | The same, keeping only what prints without supports standing on its back plate. | 141 N/mm |
| D | `bench/bracket:side` | The same, keeping only what prints without supports lying on its side (the problem's y up). | 127 N/mm |

The differences between B, C and D are what printing without supports costs in stiffness. A, B and C print standing
on their back plate, as they're drawn; D is drawn lying on its side, and its analysis turns it back (`rotate` and
`move`) so it's loaded as the others are. Their bolt holes and the load boss are teardrops, pointed up the way each
prints. `bench/bracket:side-free` is B laid on its side: not for printing, but to show what it would need supporting.

What the predictions say:

- **Optimised against plain:** B and C are predicted 1.5 times stiffer than the plain web of the same mass straight
  down (141 against 95.2 N/mm), and over twice as stiff at 45° (53–61 against 24.4 N/mm).
- **Printable against free:** standing on its back plate, the free optimum is already nearly self-supporting.
  Keeping it printable costs nothing straight down and about 14% at 45° (52.6 against 60.9 N/mm). The visible
  difference is the hole through its side: arched in B, rising to a 45° point in C.
- **On its side:** here the filter earns its keep. Laid on its side, B has 1,035 mm² of overhangs past 45° and needs
  supports; D has none. D costs about 10% straight down and 33% at 45° (127 and 41 against 141 and 60.9 N/mm): with
  y up, every hole's roof must rise at 45°, so D is closer to a solid web than an open truss.
- **Overhangs:** C and D have none past 45°. Smoothing the cubes into a surface leaves small faces either side of 45°,
  so a printable result's faces past it are tipped back to it: under 0.1% of its volume moves. B, unfiltered, has
  about 100 mm² standing up (220 mm² of layers past 45° once sliced, which its check warns of); most printers
  bridge those, or print it with supports.
- **How settled:** D at 45° changes 5.6% between 1 mm and 0.8 mm cells, so its check flags it not settled; read its
  41 N/mm as within about 6%. The optimised brackets' peak stresses at the part's surface (B 5.2 MPa, C 6.3, D 8.9,
  the worst of the two loads each, from `cad check`: 3.9 to 6.8 times under PLA's 35 MPa across its layers) are beside
  the bolt holes, where the analysis holds the part rigidly: the real bolts and washers spread that load.
- **What A's check warns of:** `cad check bench/bracket-web` gives three warnings. Sliced at 0.2 mm, 25 mm² of its
  layers lie out past 45°: standing on its back plate it is not quite free of supports (a slicer bridges that much,
  or add supports there). 6.31% of it is in members under 4 cells (3.2 mm) thick, its thin upright web, so its
  stiffness is rough there, and its peak stress (6.4 MPa) is in a member 7 cells through, where stress reads low:
  the check asks for it on cells half the size before its stress is taken as more than a guide.
- **Earlier predictions:** on the optimiser's 2.5 mm cubes, solid only where a cube's centre was inside, a 6 mm plate
  came out 5 mm thick, and the brackets were predicted 15–35% too flexible (A 72.8, B 119 N/mm straight down). The
  check on finer cells caught it; analyses now fill each cube by the share the part takes up.

`bench/reach-arm` takes the gauge arm's place on the wall's top and reaches out over the bracket's load bolt. The
bracket reaches out from the wall's face, so clamp the rig with the wall's face at the bench's edge: the hanger then
hangs clear of the bench.
`bench/bracket-bench` is the rig assembled with a bracket.

Test them as the levers: preload, zero, load in steps (stop before 1 mm), unload, three repeats on three prints.

## The gear sampler

`projects/gears`: what backlash and module print well on this printer, so `@rulecad/gears` can start from measured
numbers rather than estimates (its `DEFAULTS` say which are estimates).

- **`gears/sampler`**, the frame (180 × 179 mm, a ladder of bars, not a plate): a pair of 3 mm pins on a bar for each
  of three modules (0.8, 1, 1.5; if 1.5 runs, 2 will) at each of three backlashes (0.1, 0.2, 0.3 mm), each pair at its
  centre distance with its label (`M1 B0.2`) on a tab, the bars joined by rails. The front row has a rail for a loose
  module 1 rack and a lip on a floor for a loose 40-tooth ring, each with a pin for its pinion. The ladder saves
  material but its check warns against it: its first layer's outline is 9.6 times a plain shape's of the same area,
  and on a part 180 mm across those edges are where a first layer lifts and curls. Print it with a brim, or on a
  well-cleaned plate, until it is redrawn on a solid, smaller footprint.
- **`gears/sampler-gears`**, the gears (191 × 146 mm): 17 teeth each, a row a module, a pair at each backlash. One, two
  or three dots on the top face say the backlash (0.1, 0.2, 0.3). Then the rack's and the ring's pinions (module 1, two
  dots), and the loose rack and ring.
- **`gears/sampler-mounted`**: the plate with every gear on its pin, each pair meshed, the rack on its rail and the ring
  in its lip, each driven by its pinion. `npx cad check gears/sampler-mounted --sweep` turns every pair and finds each
  measures the play it was drawn with. 59 g of PLA in all, where the first plate was 227 g. It is written by `node projects/gears/make-sampler.mjs` from
  `sampler-layout.mjs`, which the plate reads too, so the pins and the gears on them can't disagree.

Print both in PLA at the X1C's defaults (0.2 mm layers), gears face down as exported. Press each pair onto the pins its
label names, dots up.

For each pair, record:

1. **Turns freely?** Turn one gear a whole turn by hand: smooth, tight in places, or binding.
2. **Play:** hold one gear still and rock the other: none you can feel, a little, or a knock.
3. **Teeth:** for module 0.8 especially, whether the teeth printed whole, with their tips and roots, or as blobs.
4. **The rack and the ring:** whether the rack slides its whole travel along the rail, and the ring turns all the way
   round in its lip, as their pinions turn, without catching.

The smallest backlash that turns freely at each module becomes the kit's default (with the plate named as its
source, `kind: measured`); the smallest module whose teeth printed whole becomes its floor.

```sh
npx cad check gears/sampler
npx cad export gears/sampler
npx cad export gears/sampler-gears
```

## The strap tensioner

`gears/tensioner`: a crank through two herringbone stages (17 to 34, then 17 to 51: six turns of the crank for one of
the spool) to a spool held by a ratchet and a leaf pawl, on a skeleton frame (a spine, a boss round each shaft, two feet). The gears turn on three 6 mm pins printed
standing on it; the pawl stands on a post on the frame, outside every gear's reach. The ratchet is on the spool's shaft, so the gears carry the
winding and never the held load. Herringbone teeth push nothing along their shafts, so the gears stay put without
collars. `npx cad check gears/tensioner --sweep` turns the crank through a whole turn with both stages in phase.

Predicted, for a 100 N pull on a 10 mm spool (1 N·m at the spool), each part sized to about twice what that needs.
`node projects/gears/report.mjs` works the table out from the built parts' own values and prints its rows as they
are here (a test holds this table to them):

| What | Predicted | From |
|---|---|---|
| Force on the 40 mm crank | 4.6 N (95% a stage) | the ratio |
| Teeth, worst stage (the second's pinion, module 1.25, 6 mm wide) | 13.9 MPa by Lewis, 2.5× under PLA's 35 MPa; 20.6 MPa by finite elements (1.7×) | `strength`, `toothStress` |
| The pawl's click over each tooth | 5.1 N to lift it, 3.2 N at the rim | `ratchetModel` |
| The pawl's strain at a tooth's height | 0.69%, under the 0.97% a PLA flexure may see | `ratchetModel` |
| The pawl holding | 50 N end-on; it buckles at 97 N free-ended (1.9×) | Euler |
| The pawl's post | 2 MPa at its foot under that 50 N | bending, 12 × 16 mm |
| Material | 88 g of PLA: frame 23.7, spool shaft 41.4, middle shaft 12.9, crank 3.1 and arm 5.8, pawl 1.1 | `cad check gears/tensioner` |

The pawl is 35 mm long, to reach from a post outside the spool gear to the ratchet, and nine lines thick, so that
length still holds: at three lines, as first drawn, holding 100 N would have folded it at 11 N.

Every part prints without supports: the crank's arm is its own part, printed flat and slipped onto a flat on the
crank shaft; the second pinion's teeth run straight down onto the gear under them; the ratchet sits on a spacer as wide
as itself; the spool's top flange slants in at 45°; the frame prints base down, its pins and post standing. Not yet right: the pawl's seat on
the ratchet is set by eye (the check allows it into the teeth, where it would bend); checking it as a flexure through the ratchet's turn is
for the flexures package's lamina tools, next (limit 5 in [LIMITS.md](../LIMITS.md)).

To measure: the pull it holds before the pawl gives (buckles or slips), the force on the crank at 50 and 100 N, and
whether the clicks are crisp.

## A kit of fittings for 2020

`fittings/kit-2020` is a set of printed fittings for one profile, MISUMI's 2020 (HFS5), standing alone: no beams, only
what you print to keep beside the bars. Each is drawn from the profile's own rules and sized from its load.

| Items | Fitting | What holds it, to buy |
|---|---|---|
| `bracket-1` .. `bracket-4` | A corner bracket (`bracket`), sized for 100 N at its screw, on drop-in nuts | Two M4x10 cap screws and two M4 drop-in slot nuts each, as its `fitting.screw` finding says |
| `foot-1` .. `foot-4` | A levelling foot (`levelling-foot`): a body and a pad on a printed M12 thread; the pad is printed beside its body | One M5x16 cap screw each, into the beam's end, tapped M5 |
| `cap-1` .. `cap-4` | An end cap (`end-cap`), its pegs pressed into the end | Nothing |
| `clip-1` .. `clip-8` | A clip for a 3 mm panel (`panel-clip`) | One M5x10 button screw and an M5 slot nut each, as its `fitting.screw` finding says |
| `carrier-1` .. `carrier-8` | A printed carrier for an M3 nut (`nut-carrier`), sliding in the slot like a slide-in nut; each holds about 520 N (an estimate: the plastic over the nut shears first) | One M3 hex nut each, on the list |

`npx cad check fittings/kit-2020` checks each one; `npx cad plates fittings/kit-2020` lays them out on one bed (95 g of
PLA, about 100 minutes); `npx cad kit fittings/kit-2020` writes the folder to hand on: the plate's 3MF, the list and a
page saying what each is. The screws for the brackets, feet and clips depend on what they join, so a frame's own kit
lists them with its joins; the carriers' nuts are listed here, since the carriers hold them.

## A belt X axis on a 2020

`axes/x-belt` is one linear axis: a 400 mm MISUMI 2020 (HFS5), an MGN12H rail 300 mm long on its top face from 30 mm,
and the rail's carriage driven by a GT2 belt from a NEMA 17. Every line of its assembly was written by a command:

```
npx cad new axes --material PLA --printer x1c
npx cad new axes/x-belt --assembly --title "A belt X axis on a 2020"
npx cad add item axes/x-belt id=x1 beam.profile=2020-misumi-hfs5 'from=[0,0,0]' 'to=[400,0,0]'
npx cad add guide axes/x-belt --kind rail rail=rail-mgn12 carriage=MGN12H on=x1.top from=30 length=300
npx cad add guide axes/x-belt --kind belt guide=g1 motor.model=nema17 motor.microsteps=16 motor.current=1.2 accel=3000
npx cad add load axes/x-belt mass=0.5 at=g1-carriage-1.top
```

The belt guide places the rest by addresses: the motor under a printed plate past the beam's end a (17.4 g), the
pulley on its shaft, a printed clamp for both belt ends on the carriage (4.5 g, two M3x8 into the carriage's own
threads), and the idler on a printed block past the rail's end (18.6 g), which is the tensioner: its two M5 screws go
into slot nuts in the beam's slot, so loosened it slides along the slot. `npx cad check axes/x-belt` passes with no
warning. What it reports, and what each figure rests on:

| Finding | Figure | Rests on |
|---|---|---|
| `guide.drive`, `motor.speed` | 20 teeth × 2 mm = 40 mm a turn; 400 mm/s at the motor's 600 rpm | the pulley's set (Gates's sprocket table) |
| `motor.torque` | 37.4 N at the belt against 1.68 N to push 558 g at 3000 mm/s², 22.3 times over | the NEMA 17's set, the belt's 0.95 (an estimate) |
| `belt.length` | a path of 810.3 mm; cut 808 mm (404 teeth), buy 1 m | the pitch circles; open belt sold by the metre (an estimate) |
| `belt.tension` | each span at 25 N, from 23.46 to 26.54 N while it pushes: at the travel's start span a, the pulley's side, is 60.05 mm against 701.15 mm and takes 92% of the push | 25 N is an estimate; Gates's 9.3 N least and 173 N rated |
| `belt.rub` | the runs clear the carriage by 3.4 mm through the travel: a part screwed to the carriage's free holes stays under that, or `height` raises the belt | the belt's 1.38 mm thickness (an estimate) |
| `belt.tensioner` | the block 0.55 mm toward the rail to tension the belt, 21.45 mm of slot left | the belt's stiffness (Gates) |
| `belt.stretch` | 1.68 N stretches 184.5 mm of belt 0.018 mm | the belt's stiffness (Gates) |

Set the driver's current from `cad check` once a driver is named: at 1.2 A the motor's case stays under PLA's softening
point (`motor.heat`).

## The arm's and the leg's gearbox

The drawing arm (`projects/arm`) and the leg (`projects/leg`) turn every joint on the same compound planetary gearbox.
Its parts are kept once, in `gearbox/objects/`, and its sizes and motor in `rules/gearbox.json`; a script copies the
parts into both projects and into the machines `npm create rulecad` makes. `gearbox/README.md` says how to change it.
