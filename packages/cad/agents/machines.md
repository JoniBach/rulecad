# Machines: tasks, motors, guides and gaits

Notes for AI agents on machines (an assembly that moves a tool or a load with motors), from
`npx cad agents machines`. They add to AGENTS.md. EXAMPLES chapters 10 to 14 drive the focus slider with a motor,
build a robot joint, a SCARA arm that draws from its task (chapter 12, start to finish), lift it, and make a leg; the
machines guide (docs/guides/machines.md, on the docs site) goes with them. A frame under the machine is in the frames
note (`npx cad agents frames`), gears in the gears note.

## A machine from its task
A machine is an assembly with a `task` at the top: the tool, the sheet or volume it works in, how fast and how
accurately.
- **Task first.** Write the `task` before any part: what the tool must reach, at what speed, to what accuracy. The
  checks (`task.reach`, `task.speed`, `task.accuracy`) report margins against it, in every pose and across the sheet.
  A task on a guide counts the beam's sag (the frame's own figure where the frame is solved), straightness and twist
  in `task.accuracy`: report the biggest term as it is named.
- **Reach before shape.** Find the link lengths from the far and near corners of the work, keeping away from full
  stretch (the speed check finds that) and from the fold (the hole near the base). Write down why; the parts come
  after.
- **Bench before trusting a budget.** The error budget stacks what each joint adds. A gearbox's play and twist are
  guesses until bench tests 14, 15 and 17 have measured them: give them as rules of `"kind": "estimate"`, read the
  sentence that says what the figure rests on, and use `npx cad measured` to replace them. A passing budget on
  estimates is a target, not a prediction. Report it that way.
- Start a machine from a template rather than from an empty assembly: `npm create rulecad my-arm -- --machine arm
  --sheet a5 --accuracy 0.3`, or `--machine leg`.

## Motors and what is bought
- **Never set a driver's current from memory.** Give the motor item a `driver` and a `current`, and take the
  trimmer's voltage from what `cad check` says for that board and its sense resistors; read the resistors on your own
  board first. State why the current is what it is: the torque it needs, the driver's rating without a heat sink, the
  motor's heat.
- **Everything bought is an item.** Motors, drivers, bearings, switches, the supply: `bought` items and `wires` make
  the shopping list (`cad list`), the wiring sheet (`cad wires`) and the firmware's settings (`cad machine`) from one
  assembly. Ask the person what they already have, and mark those items `"have": true`: `cad list` and the kit then
  list them as in hand, apart from what is to buy. Design for the parts they have before asking them to buy others.
- **The supply sets the speed.** A stepper's torque at speed is worked out at the volts of the assembly's bought
  supply (24 V where it has none): give the supply they will really use, and report `motor.torque` at that voltage.
- Before moving anything: `cad plot` the drawing and watch the preview. It refuses a stroke that leaves the sheet.

## Guides: linear motion on a beam
- **Linear motion on a beam is a guide**: `"guides": [{ "kind": "rail", "rail": "rail-mgn12", "carriage": "MGN12H",
  "on": "x1.top", "from": 50, "length": 300 }]`, written by `npx cad add guide <project>/<assembly> --kind rail
  rail=rail-mgn12 carriage=MGN12H on=x1.top from=50 length=300`. Never draw a rail or carriage yourself, nor type its
  screws: the guide places the rail, its screws into the slot at its pitch and each carriage on a sliding joint with
  its true travel. Fix a table on a carriage with a fixed joint at `g1-carriage-1.top`. Run `cad check --sweep`, and
  report `guide.fit`, the travel and each carriage's `joint.moment` margin; a fail there means a longer carriage
  (`MGN12H`), a larger rail or the load nearer the carriage, never a changed rating.
- On a V-slot beam the same guide can be wheels: `{ "kind": "wheels", "wheel": "v-wheel-solid", "on": "x1.top",
  "from": 50, "length": 400 }` (the plate over that face, its wheels in the tracks either side). A plain T-slot is
  refused for wheels: use a rail or a `slider` there. Report the wheels' `guide.fit` seat, the travel and the plate's
  `joint.moment` margin, and say the wheels' ratings are estimates.
- Two smooth rods and a lead screw are two guides: `{ "kind": "rods", "on": "x1.top", "from": 60, "length": 101,
  "endstop": { "at": "x1.front@82" } }` and `{ "kind": "screw", "guide": "g1", "motor": { "model": "28byj48" } }`.
  Never draw the holders, motor plate, coupler or carriage yourself: the guides place them by addresses and give the
  motor its lead screw. Report the travel, `motor.torque`'s margin, `guide.coupler`, the bearings' `joint.moment`, the
  endstop's home, and each printed part's grams and margin; if the endstop is refused, use the address it names.
  Report the rods' sag (`rods.span`) and the screw's `screw.buckling` and `screw.whip` with their figures: a failure
  means a shorter stretch or screw, thicker rods, a rail or a longer lead, never a looser `"sag"` or `"fixity"`
  without saying why.
- A belt drives a rail's carriage: `{ "kind": "belt", "guide": "g1", "motor": { "model": "nema17" }, "accel": 3000 }`
  (`npx cad add guide <project>/<assembly> --kind belt guide=g1 motor.model=nema17 accel=3000`). Never draw the
  pulley, idler, belt, plate or clamp yourself: the guide places them by addresses. Report `belt.length` (cut and
  buy), `belt.tension`, `motor.torque`'s margin and the travel a turn, `belt.tensioner`'s room, and each printed
  part's grams and margin; say the tension and the belt's thickness are estimates. A `belt.rub` or `belt.line` fail
  means the idler or the part it names moves, never the belt's figures; where the part is on the carriage, raise the
  belt with the `"height"` it names instead or move the part; a `belt.tensioner` fail means cutting the belt to the
  length it names.

## Gaits
- **A gait is the same idea for a body.** Give an assembly a `gait` (`legs`, `pattern`, `stride`, `lift`, `period`,
  `height`, `mass`): the body at the world origin, the hips at z = 0, the feet as anchors. One leg on a stand is a
  gait of one leg (`"pattern": { "duty": 0.6, "phase": [0] }`). Anchor a round foot at its centre, so the contact
  rolls with the shin and the height stays true. Report a gait's numbers as they are: quasi-static, the torque from
  the weight alone, no dynamics.
- **Say what the machine weighs.** A robot built from these parts is heavier than the first sizing said it was: list
  `cad list`'s grams and set the gait's `mass` to that, and report the torque margin at the real mass.
