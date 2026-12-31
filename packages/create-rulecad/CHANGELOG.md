# Changelog: create-rulecad

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a hole's diameter, a seat's depth, a part's outline). Each release lists every printed size that moved in what
it makes, with its reason. A **fasten** is an entry in an assembly's `"fasten"` list: one screwed joint, naming the
screw by thread and head, the parts it passes through and the part it ends in.

## 0.12.1: follows @rulecad/cad 0.25.0

### Changed

- Takes @rulecad/cad 0.25.0.

## 0.12.0: a new workspace lists manifold-3d 4; the tallest box frame of 3030 offered is 290 mm, as its printed brackets are a little less stiff; the machine sender's dry run always ends with its summary line

### Changed

- A new workspace's package.json asks for manifold-3d `^4.0.0`, which `@rulecad/shapes` and `@rulecad/flexures` now need.
  It asked for `^3.5.4`. No printed size moves.

Upgrading: a workspace made before is as it was. When you take the kit's new versions there, install manifold-3d in the
same command: `npm install @rulecad/cad@latest manifold-3d@4`.

- `npm create rulecad -- --machine frame --profile 3030-misumi-hfs6` offers heights to 290 mm, where it offered 300. Its
  corner brackets are printed in PLA, and the maker's newer data sheet gives PLA 4% less stiffness, so the largest box,
  800 x 800 x 300 mm, would sway 0.88 mm under a hand's push against the 0.86 it may. At 290 mm it sways 0.83 against 0.84.
  The two 2020 profiles are offered as before (#1101).

No printed size moves.

Upgrading: nothing to do. For a taller box, make one at 290 mm, change its `"inside"` by hand and add the gussets or the
brace that `cad check` names.

### Fixed

- `node send.mjs <file> --dry-run`, read by another program (`| less`, `| tail`, a script), could lose its last lines,
  the summary first: the sender left before the pipe had taken them. It now ends once they are written. The arm's and
  the leg's sender are the same file. A workspace made earlier keeps its own copy: replace `process.exit(0)` in the
  dry-run part of `send.mjs` with an `else` round what follows it, or copy the file from a new workspace.

### Printed sizes that moved

- None.

## 0.11.2: the drawing arm's check asks for its pen clamp's hole to be tried in PETG

### Changed

- `--machine arm`: `cad check arm/holder` now warns that the hole for the pen's clamp screw was sized in another plastic
  (`hole.material`). The holder prints in PETG, and the kit has measured an M3 pilot in PLA only. Try an M3 in a print of
  your own in PETG, and write what you find with `npx cad measured arm/arm x1c.pilot_m3_petg=<mm>`: the hole is then
  drawn to it. No printed size moves until you do.

## 0.11.1: the notes list every package a design may import

### Changed

- A new workspace's `AGENTS.md` lists the packages a sandboxed design may import as cad now allows them: fea, topopt,
  robots, printcheck, fit, variables, keyboard-layout and versions beside the seven there were. No printed size moves.

## 0.11.0: the agent guide in a new workspace describes cad check's tally; AGENTS.md says which cad commands answer --json; the workspace's README names the guide after the tutorial; homepage on the docs site; the machines' ring gears print with a rounder rim; a new workspace's README suggests a name of your own; the arm's and the leg's shared figures are in their rule sets; a written stability policy; when the firmware is tested, said truly

### Changed

- `AGENTS.md`, which a new workspace is given, now says that `cad check` ends with a tally of its findings and takes
  `--fails` (#526).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The workspace's AGENTS.md tells an agent that `--json` gives data on every cad command but `import-kle`, `clone`,
  `rules draw`, `animate` and `help`, which refuse it, and where the cad README says what each gives.

Upgrading: nothing to do; `npx cad agents` writes the new AGENTS.md into a workspace. No printed size moves.

- The workspace's README sends a maker on from the tutorial to the guide "Your own part": round corners, chamfers,
  screw holes from `v.fixings` and a fit of your own (#439).

Upgrading: nothing to change; a workspace made before keeps its README as it was.

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/create-rulecad/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- In the arm and the leg that `--machine arm` (or `leg`) makes, the figures that more than one part is drawn from (the
  gears' teeth and module, the posts, the columns, the bolt circle, the forearm's yoke, the switch posts) are kept once,
  in `rules/gearbox.json` and `rules/arm.json`, each with its kind and source, and the parts read them. Before, each
  part typed its own copy, so a change to one had to be made in every part by hand. A part changes size with one edit
  to the rule.

- The notes for AI agents a new workspace starts with (`AGENTS.md`) say that a figure two designs share goes in a rule
  set, and that `cad check` counts the bare numbers left.

Upgrading: a workspace already made is left as it is. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Printed sizes that moved

No file of the machines changed. Four of their parts hold a ring gear, and `@rulecad/gears` now draws a ring's rim to the
print tolerance, as many points as keep its flats within 0.01 mm of its circle, where it had 96 whatever its size (#881).
So these parts of `--machine arm` and `--machine leg` print with a rounder rim, in a workspace made afresh and in one
that takes that `@rulecad/gears` (volumes in mm3):

| Machine | Part | What moved | Volume | Reason |
|---|---|---|---|---|
| arm, leg | housing | The 62 mm rim of its fixed ring, 8 mm high: 124 flats where it had 96, their middles 0.010 mm inside the circle where they were 0.017 mm | 24912.36 to 24919.25 | A ring's rim keeps within the print tolerance of its circle |
| arm, leg | output | The 66 mm rim of its ring, 8 mm high: 128 flats where it had 96, their middles 0.010 mm inside the circle where they were 0.018 mm | 22872.28 to 22880.83 | As the housing |
| arm | upper | The 62 mm rim of the elbow's ring, as the housing's | 100096.44 to 100103.21 | As the housing |
| leg | thigh | The 62 mm rim of the knee's ring, as the housing's | 77415.36 to 77422.37 | As the housing |

Nothing else in them moves: each part's size, its teeth, its bores, its screws' holes and the faces that mate are where
they were, and every other part of both machines builds to the same file. The move is finer than a print shows, so a
part printed before fits one printed after.

### Fixed

- A new workspace's README suggests `npx cad new home/my-part` for your first design. It suggested `home/hook`, which is
  the name of the design the tutorial makes, so following the tutorial afterwards wrote over your own (#883).

Upgrading: nothing to change in a workspace you have; no printed size moves and no finding changes.

- The arm's and the leg's `STREAMER.md` say when the streamer is compiled and run on the simulated boards: on every pull
  request and every push to main. They said on every push to the kit, but a branch pushed without a pull request is not
  tested (#594).

Upgrading: nothing to change; no printed size moves and no finding changes.

## 0.10.0: AGENTS.md says the shape of cad's --json answers; The template's agent notes point at the page of finding codes; A new workspace's AGENTS.md is the short core; The machines' README says to check one part first; The guide and the arm's holder use printable(model, printer)

### Changed

- The workspace's AGENTS.md tells an agent the shape of `cad ... --json` answers (`format`, `command`, `subject`,
  `kind`, `findings`, or a refusal's `error`), where its schema is, and that a finding's `at` is a point and `box` the
  space it covers.

Upgrading: nothing to do; `npx cad agents` writes the new AGENTS.md into a workspace. No printed size moves.

- The template's `AGENTS.md` (a copy of `@rulecad/cad`'s) now says that what each finding code means, and what to do
  about it, is on the kit's page of finding codes. Nothing else changes: no printed size moves.

- The template's `AGENTS.md` (a copy of `@rulecad/cad`'s) is now a 79-line core, from 366 lines: what only some
  designs need (frames, machines, circuit boards, cases, gears and more) is a topic note that `npx cad agents <topic>`
  adds, and `npx cad check` names the one a design needs. The template's README says so, and that a circuit board's
  autorouter is installed on its own: a board that needs it stops with the `npm install` line to run. No printed size
  moves.

- A `--machine arm` or `--machine leg` workspace's README, and this package's README, say to check one part first
  (`npx cad check arm/base`, `leg/thigh`), which takes seconds, and that the first check of the whole machine takes a
  minute or more, says what it is doing as it goes, and is kept so later checks take seconds.

Upgrading: nothing to do. No printed size moves.

- AGENTS.md says every library's `printable` takes a model and the printer (#490), names shapes' `countersinkCut`
  and `nutPocketCut` and a board's `v.pcb.mountHole`; the arm machine's holder checks its leaves with
  `v.flexures.printable({ ..., material, model }, printer)`.

Upgrading: nothing to do. No printed size moves.

## 0.9.1: follows @rulecad/cad 0.19.0

### Changed

- Takes @rulecad/cad 0.19.0.

## 0.9.0: The workspace's AGENTS.md says cad help <command> lists each command's options; The arm and the leg share one gearbox and one rule set for it, and read the 6800 bearing from the kit's set; the template's AGENTS.md lists the four levels a finding can have; The arm and the leg name their stepper motor once, and stay the same as the bench's; The new workspace's AGENTS.md says the autorouter is installed on its own; new workspaces get cad 0.18

### Changed

- A new workspace now asks for `@rulecad/cad` 0.18 (`^0.18.0`), which refuses an option a command does not take, reads
  a part's whole material name in its screw check, no longer hangs at its end on Node 24, and gives board findings with
  codes; with it come @rulecad/printcheck 0.8, which reports a half-millimetre ledge it passed before, @rulecad/variables
  0.8, which no longer takes a modulus in GPa or kPa as MPa, and @rulecad/pcb 0.13, which installs without tscircuit
  and leaves the autorouter to be installed on its own. Upgrading: a workspace made before keeps the cad it asked for;
  raise `@rulecad/cad` in its `package.json` to `^0.18.0` and run `npm install`. A design that passed may then be
  refused or warned about where cad's changelog says. No printed size moves.

- The AGENTS.md a new workspace gets says that `npx cad help <command>` lists the options each command takes, and
  that an option a command does not take is refused by name, as cad now does (issue #497).

Upgrading: nothing to do; `npx cad agents` brings an existing workspace's AGENTS.md up to date. Nothing printed or
made moves.

- The planetary gearbox at every joint of the arm and the leg (the housing, sun, planets, carrier, output, spindle,
  bridge and clips) is now the same files in both machines, and its sizes and its motor are one new rule set,
  `rules/gearbox.json`: the plate, the gear faces, the gaps, the flange, the spindle's disc, the bridge, the thickness
  of the link it turns (`link`, the upper arm or the thigh), the forearm's or shin's `boss`, the stack's heights
  (`output_top`, `bridge_low`, `next_flange`, each from the motor's mounting face), the stepper `motor` (17HS4401) and
  its body length `motor_body` (40 mm, before the arm's `motor17`). `rules/arm.json` and `rules/leg.json` keep only
  their machine's own figures; the arm's heights above the bench read the gearbox's (`face + gearbox.bridge_low`), so
  every part and assembly of the arm lists `gearbox` in its `uses` beside `arm`.
- The bridge and the spindle read the 6800 bearing's bore, outside diameter and width from the kit's `bearing-6800`
  rule set through their `uses` (`bearing_6800.bore`). The hand copies in the machines' rule sets (`bearing_bore`,
  `bearing_outer`, `bearing_width`) are gone, with their note that a rule set holding words could not be read through
  `uses`: it can, and its words are read as text. The first `cad check` copies the set into the workspace's `rules/`,
  as it does every kit set a design reads. The arm's `switch_pitch` (the endstop's screw spacing) stays in
  `rules/arm.json`, an estimate to measure on your switch, its source note corrected the same way.
- The template machines are written from the kit's own examples (`examples/bench`) when the package is packed, so
  a change to the gearbox is made once, in the repository's `examples/bench/gearbox/`, and reaches the arm, the leg and
  both templates.

Nothing printed moves: every part of a new arm or leg has the same volume and size as before (each part exported and
measured, before and after). Upgrading: an existing workspace keeps its own copies and needs nothing. To take up the
shared gearbox there, copy `rules/gearbox.json` and the eight gearbox parts from a new workspace's machine, and the
`rules/arm.json` (or `leg.json`) and the files that read it, or make a new workspace and move your own changes into it.

- The AGENTS.md that a new project is given now says a finding's level is `pass`, `info` (a note to read, such as a
  weight or a figure used because none was given: not a fault), `warn` or `fail`, and that `warn` and `fail` are the ones
  to report. It is the same text as the cad package's AGENTS.md.

Upgrading: nothing to do in an existing project; copy the new AGENTS.md over yours if you want the wording. No printed size moves.

- A new workspace's AGENTS.md (a copy of cad's) now says, under Circuit boards, that the autorouter is installed on its
  own beside @rulecad/pcb (from pcb 0.12), and that a board that needs it, built without it, gives the `npm install`
  line to run. Nothing else changes.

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

## 0.8.0: The new workspace's AGENTS.md says what the edit commands check; The new workspace's AGENTS.md says to check every opening by fitting what passes through it; the starter designs name the printer as printer, so they follow whichever printer the workspace names; The new workspace's README links the tutorial and the worked examples; new workspaces get cad 0.17

### Changed

- A new workspace now asks for `@rulecad/cad` 0.17 (`^0.17.0`), whose edit commands refuse what `cad check` would
  refuse, whose rules command lists and searches the rule sets, and whose designs can name their printer as `printer`;
  with it come @rulecad/variables 0.7, which refuses an expression naming something that is not there, and
  @rulecad/topopt 0.7, which refuses bad input by name. Upgrading: a workspace made before keeps the cad it asked for;
  raise `@rulecad/cad` in its `package.json` to `^0.17.0` and run `npm install`. A design that passed may then be
  refused or warned about where cad's changelog says. No printed size moves.

- A new workspace's AGENTS.md (a copy of cad's) now says the edit commands refuse what the next `cad check` would
  refuse (a name, a number it cannot read, what the build's first steps refuse) and that the checks of the built parts
  are still `cad check`'s; that a pose takes `id=` for its name; that `cad remove <project>/<object> <variable>` takes a
  variable out; and that `cad new <project>/<assembly> --assembly` puts the printer in `uses`. Nothing else changes.

- A new workspace's AGENTS.md (a copy of cad's) now says, under Fits, to check a case's openings by fitting what
  passes through them, a cable's plug drawn with `v.shapes.plug(v['usb-c'], …)`. Nothing else changes.

- The soap tray, the box, the lid and the lidded box read `printer.line`, `printer.layer`, `printer.hole_comp` and
  `printer.fit` (`"uses": ["printer"]`) in place of `x1c.`: change `"printer"` in `cad.config.json` (the kit has `x1c`,
  `p1s`, `mk4` and `ender3-v3`) and they are drawn and checked for that printer. The README says how, and that
  `npx cad rules draft printer <name>` writes a set for any other printer; AGENTS.md writes `printer.` too.

Upgrading: a workspace made before keeps its designs as they are. On the X1C, the new starter designs print the same
sizes as before.

- The README of a new workspace now links cad's tutorial (TUTORIAL.md) and its worked examples (EXAMPLES.md), which
  start in the workspace it describes, and says where the same pages are once `npm install` has run. Nothing else
  changes.

## 0.7.2: new workspaces get cad 0.16

### Changed

- A new workspace now asks for `@rulecad/cad` 0.16 (`^0.16.0`), with @rulecad/flexures 0.12 and @rulecad/pcb 0.11,
  whose checks refuse a flexure model given a size left out, check the frame of a firing design with every blow, and
  check the copper ring round every plated hole. Upgrading: a workspace made before keeps the cad it asked for; raise
  `@rulecad/cad` in its `package.json` to `^0.16.0` and run `npm install`. A design that passed may then be refused or
  fail where cad's changelog says. No printed size moves.

## 0.7.1: follows @rulecad/cad 0.15.0

### Changed

- A new workspace now asks for `@rulecad/cad` 0.15 (`^0.15.0`), which fixes the last open security issue of the
  sandbox a design runs in (#792: a design file put directly in a project's folder, not in its `objects` folder, could
  read every other project of the workspace; it is now refused before it runs). Upgrading: a workspace made before
  keeps the cad it asked for; raise `@rulecad/cad` in its `package.json` to `^0.15.0` and run `npm install`. A design
  file kept outside a project's `objects` folder then has to be moved there, as cad's changelog says. No printed size
  moves.

## 0.7.0: The new workspace's AGENTS.md says what to do when an analysed part is predicted to break; The drawing arm checks clean at every sheet it offers, and its torques and bend follow its links; The new workspace's AGENTS.md shows a panel with its slot nuts; the package no longer ships the arm's test drawing, which every workspace writes for itself; The arm's and leg's streamer stops homing at a dead switch, and the sender ends a job on a lost board or Ctrl-C; new workspaces get cad 0.14

### Changed

- A new workspace now asks for `@rulecad/cad` 0.14 (`^0.14.0`), so it has this release's checks and its security
  fixes to the sandbox a design runs in, listed in cad's changelog. Upgrading: a workspace made before keeps the cad it
  asked for; raise `@rulecad/cad` in its `package.json` to `^0.14.0` and run `npm install`. A design that passed may
  then warn or fail where cad's changelog says. No printed size moves.

- A new workspace's `AGENTS.md` (the cad package's, copied in) now says that `cad check`'s warning that an analysed
  part is predicted to break (`fea.strength`, a safety factor under 1) is to be reported and put right, with a
  stronger part or a smaller load and then a `min_safety`, never by lowering the load to pass. Upgrading: nothing to
  do; an existing workspace keeps its own copy. No printed size moves.

- A new workspace's `AGENTS.md` (the cad package's, copied in) shows a panel with `"nut": "roll-in"`, a slot nut that
  goes in through the slot's opening, as a closed bay needs. Upgrading: nothing to do; an existing workspace keeps its
  own copy. No printed size moves.

- Homing stops at the joint's travel. An unplugged or broken end switch reads as open, so a home used to drive its
  joint into its end for a full minute (the arm's `out` joint 355 degrees on 241 of travel). The sender now gives each
  home the most steps it may take, the joint's travel from the machine description and 10%, and the streamer stops
  there with `error: endstop not found after <n> steps`. A home also waits for a pen move's or a wait's time to pass,
  as `d` does, and a `!` stops a home under way.
- The sender waits for the streamer's `streamer ready` before it sends the job (a board that did not restart as the
  port opened, as on a second job, must answer `?` instead), and for each answer only as long as the board can need (the time of what can be ahead of that line on the board, a quarter more, and 2 s). A board that falls
  silent (`no reply from the board`), restarts mid-job (`the board restarted at line <n>: its position is lost, home
  again`) or loses its port, an error answer, and Ctrl-C each end the job: the sender sends `!` (stop) and `d` (drivers
  off), waits for them to be written, and exits with an error naming the line. A `!` now goes ahead of a line the
  streamer is holding for room in its queue.

Upgrading: flash the new streamer (`firmware/arm` or `firmware/leg`) and copy the new `send.mjs` and `STREAMER.md` into
an existing workspace's machine project. A streamer flashed before still homes with the new sender, with its 60 s limit
alone. A job on a slow serial link may now stop where it used to wait: the bench test times your board's link. No
printed size moves.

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

- The package carried `machines/arm/projects/arm/drawings/test.svg`, a leftover from testing: `--machine arm` has
  always written that drawing afresh, sized to the sheet chosen, over the copy. The copy is gone and the folder is made
  when the drawing is written. Upgrading: nothing to do; a new `--machine arm` workspace has the same test drawing as
  before. No printed size moves.

## 0.6.2: The template's agent guide says how to read a peak stress beside a support or load; new workspaces get cad 0.13; The workspace's notes for agents say to report a rod guide's sag and a lead screw's buckling and whip

### Changed

- `AGENTS.md` in a new workspace tells an assistant to report the peak stress away from the supports and loads as
  well when `cad check` says the peak sits beside one, and that a `fea.coarse-stress` warning means checking on
  smaller cells.

For someone upgrading: nothing to do; a workspace made before keeps its own copy.

- A new workspace now asks for `@rulecad/cad` 0.13 (`^0.13.0`), so it has this release's checks: a screw guide's
  buckling and whip, a rods guide's sag, feet judged with the frame's side push, raw numbers in the files a design
  imports, and the rest listed in cad's changelog.

For someone upgrading: a workspace made before keeps the cad it asked for; raise `@rulecad/cad` in its
`package.json` to `^0.13.0` and run `npm install` to get the new checks. A design that passed may then warn or fail
where cad's changelog says. No printed size moves.

- AGENTS.md, copied into a new workspace, now asks an agent to report `rods.span`, `screw.buckling` and `screw.whip`
  (new in cad check) for a rods guide and its screw, and says what a failure there calls for. Nothing else changes.

## 0.6.1: The leg's shin has a groove where it turns over the knee clips' screw heads; new workspaces get cad 0.12

### Fixed

- The shin in `npm create rulecad -- --machine leg` passed 0.2 mm over the knee's three clips, but each clip's M3 cap
  screw head stands 3 mm above its clip, so a knee bent past a post would drive the shin's bar into that head. The
  stand's own walk never bends the knee that far; the bench's quadruped, which shares the shin, does, and its gait check
  failed on it. The shin now has a ring groove 3.5 mm deep and 7 mm wide in the face of its bar, at the posts' 37 mm
  radius, so the bar clears every head by 0.7 mm at any knee angle.

For someone upgrading: a printed size moves. Print the shin again only if your knee bends past a clip's post; the
stand's checks and its walk are unchanged. A workspace made before keeps its own shin.

### Changed

- A new workspace gets `@rulecad/cad` `^0.12.0`, this release's cad, with its three security fixes (cad never writes
  into `exports/` or `.preview/` through a link, never writes the design files it makes through a link, and no longer
  trusts kept results in a `.cache` folder that came with the workspace); it was `^0.11.0`.

Upgrading: workspaces made before keep the cad they have: to take up the new one, set `"@rulecad/cad": "^0.12.0"` in
the workspace's package.json and run `npm install`. No printed size moves.

## 0.6.0: The arm and leg machines say "overlap": "allowed" where their parts may overlap; New workspaces build with Manifold; npm create rulecad reads every option as given, refuses what it can't use, and leaves no half-made folder; the streamer notes give the 17HS4401's homing torque from its maker's current

### Changed

- The `--machine arm` and `--machine leg` workspaces' assemblies give `"overlap": "allowed"` in place of a large
  negative `min` (-1, -2, -20, -30, -1000) on the fits whose parts may overlap by any amount (rods through their
  bushings and ties, switch flags on their levers, drivers plugged in), as `@rulecad/cad` now asks.

For someone upgrading: nothing to do in a new workspace; in one made before, `cad check` names each fit to change.
No printed size moves.

- A new workspace lists `manifold-3d` in its package.json and sets `"engine": "manifold"` in its cad.config.json, so
  its designs' booleans run in Manifold (faster, and watertight where JSCAD's unions can leave seams that read as
  overlaps). The first `npm install` is larger. Where `manifold-3d` is missing, cad builds with JSCAD and says how to
  install it.
- So a workspace made with `--machine arm` or `--machine leg`, most of whose objects ask for Manifold by name, has
  the engine they need: before, its first `npx cad check` stopped with "the manifold engine needs manifold-3d".
- AGENTS.md says how the engine is chosen, and that an overlap finding naming Manifold is settled by doing what it
  says (installing it, or building the part with it), not by widening a bore.

For someone upgrading: an existing workspace is unchanged; to use Manifold there, `npm install manifold-3d` and add
`"engine": "manifold"` to cad.config.json. A design built in Manifold can differ a little from its JSCAD mesh (fewer
seams); no printed size moves.

- An option npm kept for itself (one given before `--`, so npm 7 and later never pass it on) now stops with one line
  saying to put `--` before the options, as `npm create rulecad my-arm -- --machine arm`. Before, such a command made
  the plain soap-tray workspace with no warning.
- A misspelt option (`--machien`) or a second folder name is refused by name; `--machine=arm` is read as
  `--machine arm`.
- `--accuracy` must be a finite number above 0 (`Infinity` was taken and wrote an arm the checks could not read).
- `--robot` takes at most 4.2 kg, the quadruped the leg's stand is checked for; a heavier robot is refused.
- Every value is checked, and every question asked, before anything is written: a refused `--sheet`, `--accuracy`,
  `--robot` or `--share` leaves no folder behind, so the corrected command runs again in the same folder.
- A folder holding only `.git`, `.DS_Store`, `Thumbs.db` or `.gitkeep` (a cloned empty repository) is taken as empty;
  a path to a file is refused as a file, not with an error trace.
- A machine workspace's `npm run check` checks the machine (`arm/arm`, `leg/stand`, `frame/box`), not the soap tray.
- The folder's name replaces `NAME` only in the README's heading; made in the current folder, the next steps print no
  empty `cd` line.

For someone upgrading: an existing workspace is unchanged. A script that ran `npm create rulecad` with its options
before `--` now stops instead of making the soap tray: put `--` before the options. No printed size moves.

### Fixed

- The arm and leg machines' STREAMER.md work a 17HS4401's push against a homing stop from its maker's 1.7 A (MotionKing's
  catalogue), where they used a seller's 1.5 A: about 0.12 N m at the stand's 0.5 A and 2.1 N m on the printed joint,
  four times what the trot asks of a hip. Nothing else in a new workspace changes.

For someone upgrading: a note in the copied workspace's documents changes. No printed size moves.

- A new workspace gets `@rulecad/cad` `^0.11.0`, this release's cad, with its two security fixes (cad never runs a
  program found in the workspace when it starts git, and never follows a link under `.versions`); it was `^0.10.0`.

Upgrading: workspaces made before keep the cad they have: to take up the new one, set `"@rulecad/cad": "^0.11.0"` in
the workspace's package.json and run `npm install`. No printed size moves.

### Already published

- The new workspace's AGENTS.md text on a generated frame's outside and the joins that need an estimate (Hardening
  2.43) went out in 0.5.0, but its note was filed late, after that release was made, so it is listed under 0.5.0 below.
  Workspaces made with 0.5.0 have it; nothing changes in this release.

## 0.5.0: a new workspace says how to get the kit's coupons and send measurements back; AGENTS.md says how to take the kit's corrected rules; the new workspace's AGENTS.md lists every package a design may import; new workspaces get cad 0.10; AGENTS.md says a generated frame's outside counts its feet and end caps, and which joins need an estimate

### Added

- The template's README and AGENTS.md say how to measure your printer: `npx cad coupons` adds the kit's coupons in
  `projects/coupons` with their `MEASURE.md`, `npx cad measured x1c.pilot_m3=<figure>` writes a result back with no
  assembly, and `npx cad measured --export` gives what was measured as a change to send to the kit. A new workspace
  carries no coupons until that command is run; nothing it builds changes.

### Changed

- The template's AGENTS.md tells an agent to run `npx cad rules update <set>` when `cad rules check` notes
  `rules.changed` or `rules.new`, and to say which figures moved. Nothing a new workspace builds changes.
- A new workspace gets `@rulecad/cad` `^0.10.0`, this release's cad, with its security fix to the sandbox (it was
  `^0.9.0`).

- The workspace's AGENTS.md says that a generated frame asked for by `outside` fits that space with its feet and end
  caps, and that a cube join, or a bracket, gusset, hidden or anchor join with no fitting, is refused unless it says
  `"estimate": true` (as `@rulecad/frames` now does).

For someone upgrading: only new workspaces get the new text. No printed size moves.

### Fixed

- The AGENTS.md a new workspace starts with left `@rulecad/frames` out of the packages a design may import; it now
  lists the sandbox's own list, as cad's AGENTS.md does.

Upgrading: workspaces made before keep the cad they have: to take up the new one, set `"@rulecad/cad": "^0.10.0"` in
the workspace's package.json and run `npm install`. No printed size moves.

## 0.4.0: the template's notes for agents say frame sizing checks what it writes; --machine frame offers only boxes that stand; needs Node 22.13 or later, the version the kit is tested on

### Changed

- The template's AGENTS.md (a copy of cad's) now says that `cad frame --size --write` checks the design it would write and writes nothing that fails, naming the checks: fix what they say, or leave out the profile that breaks them. Only the notes change: new workspaces are made as before. No printed size changes.

- `--machine frame` refuses, by name, a box that would tip over under a 20 N push at its top (cad's new
  `frame.tip`): its height may be at most twice its narrower side less 120 mm in 2020 (both profiles) and less 50 mm
  in 3030. A 2020 box 50 x 50 x 600 was offered and tipped at about 1 N; a 3030 box 100 x 100 x 300 at 13.5 N. The
  least 2020 box that stands is 85 x 85 x 50. Sizes inside the new bound are made as before.
- The box's 5 kg load is now shared over the top: 2.5 kg on the middle of the front beam (x3) and 2.5 kg on the back
  beam (x4), in place of all 5 kg on the front beam, over the front feet, where the default 300 x 300 x 350 box tipped
  forward at 8 N. The front beam's sag under its load halves; no printed size moves.
- The README's table of sizes says what limits each end, as measured, the tipping bound among them.

- A new workspace gets `@rulecad/cad` `^0.9.0`, this release's cad (it was `^0.8.0`). Workspaces made before keep
  the cad they have: to take up the new one, set `"@rulecad/cad": "^0.9.0"` in the workspace's package.json and run
  `npm install`.

- create-rulecad now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.3.29: new workspaces get cad 0.8; the template's notes for agents say board designs run in the sandbox; the drivers stay on until the last move has run

### Changed

- A new workspace now depends on `@rulecad/cad` `^0.8.0`, the release with this round's security fixes (before 1.0 a caret covers one minor version only, so `^0.7.0` would have kept new workspaces on cad 0.7). To move an existing workspace, set `"@rulecad/cad": "^0.8.0"` in its package.json and run `npm install`. No printed size changes.
- The template's AGENTS.md (a copy of cad's) now says that a board design runs in the design sandbox like any other, reaching the board engine only through `v.pcb`, and that a workspace with boards asks for no trust. Only the notes change: new workspaces are made as before. No printed size changes.

### Fixed

- The arm and leg templates' streamer (`firmware/arm/arm.ino`, `firmware/leg/leg.ino`) and sender (`send.mjs`) keep the
  motor drivers on until the last move has run. The streamer answers a move as soon as it is queued, and the sender used
  to send `d` (drivers off) straight after the last answer, which the streamer obeyed at once: the last moves ran with
  the motors slack, so a short job never moved, the arm lost the end of its last stroke and the leg dropped instead of
  coming back to its pose. Now the streamer's `d` waits, like `h`, until everything queued has run, and the sender asks
  the board where it is (`?`) until nothing is queued and nothing moves before it sends `d`.
- Upgrading: copy the new `send.mjs` and firmware into your project and reflash every board already loaded with the
  streamer. A board left on the old firmware is kept safe by the new sender alone. A job's last answer now comes when
  the machine has stopped, so `send.mjs` finishes a few seconds later than before. No printed size moves.

## 0.3.28: the agents' guide follows cad 0.7.87

### Changed

- The template's AGENTS.md follows cad 0.7.87's: `robust: true` on an optimisation problem. No printed size changes.

## 0.3.27: the leg's streamer and sender, eight axes on a Mega (#199)
- The sender refuses a step file whose axes are not the machine's, by name and in order, so a file written for one machine never drives another's motors.
- STREAMER.md: set each driver breakout's switches to 1/8 (M0 and M1 on, M2 off) before streaming; they come set to 1/32.
### Added

- `--machine leg` makes the leg with the streamer (`projects/leg/firmware/leg/leg.ino`), its sender (`send.mjs`) and
  their write-up (`STREAMER.md`), the arm's own programs.

### Changed

- The streamer (both machines) is built for an Uno under a CNC Shield V3 (three axes) or a Mega 2560 (eight), the
  board it is compiled for picking its pins. It greets with `streamer ready, <n> axes` (it said `arm ready`). Each
  axis's figures are worked out at a block's start and only the moving axes are stepped: on a simulated Uno the
  slowest three-axis ceiling rose from 12428 to 14082 steps/s.
- `send.mjs` writes its lines for the machine description's controller (`controller.board`), refuses a file with more
  axes than that board's streamer, and refuses to send to a streamer that says it was built for the other board.
- `leg.robot_mass`'s rule names the Mega and its drivers; its value is unchanged. No printed size moved.

## 0.3.26: the agents' guide follows cad 0.7.78
### Changed

- The template's AGENTS.md follows cad's: report a sized group's limit or the join a lighter profile could not make,
  give `"rack"` to hold racking in the sizing, and a `frame.solve` warning that a frame's supports are guessed means
  it has neither feet nor `"frame": { "supports" }`.

## 0.3.25: the arm's sender says what a gait file is (#199)
### Changed

- The arm's `send.mjs` names a gait's cycles, time and start pose in its dry run's summary, and before it sends one it
  says the leg must stand in that pose. `STREAMER.md` explains how a leg's stand runs on the same streamer.

## 0.3.23: the leg on a 17HS4401 knee and 12 V

### Changed

- `--machine leg` makes the stand on a 17HS4401 at hip and knee, the 12 V bench supply limited to 1.5 A and
  `"have": true` on the motors, drivers, shield and supply, as the worked leg in @rulecad/cad's EXAMPLES chapter 14.
  Its stand steps under `leg.stand_load`, the larger of the robot's share and what rides the rods (`leg.riding`,
  1.01 kg), and the message says which: a 2 kg robot's 1 kg share is under it, a 3 kg robot's 1.5 kg is over.

### Printed sizes

- The thigh: the knee motor's four M3 holes on a 31 mm square (the 17HS4401's), was 26 mm (the NEMA 14's).

## 0.3.22: the arm streams in time (#181)

### Changed

- `--machine arm`'s streamer, `projects/arm/firmware/arm/arm.ino`, refuses a block faster than its `MAX_RATE` (8000
  steps/s) with `error: rate`, steps every axis due on a tick in one write to the Uno's port D, and divides once a step
  instead of twice. It reads a line a character at a time between steps (parsing a whole line at its end held the steps
  520 to 600 µs), a block that follows another keeps its time, and past 5000 steps/s it works out the speed every other
  step. On a simulated Uno its loop now keeps up with 12428 steps/s on three axes at once while slowing down, its
  slowest path (1.55 times MAX_RATE), and 21237 steps/s at a block's cruise, up from 9417. A malformed line is answered
  `error: line`. The simulation in CI measures the loop speeding up and slowing down as well as at the cruise, streams
  the shortest blocks the sender passes, and fails if any ceiling is under MAX_RATE or a stream falls 1% behind.
  Its STEP pulse is 3.06 µs high (it was 6.3 µs), over the DRV8825's 1.9 µs minimum.
- `projects/arm/send.mjs` refuses a block shorter than its line and answer take on the serial line plus 5.1 ms for the
  USB link (`leastBlockTime`: 8.66 ms for a 36-character line), naming the line, and checks the whole file before it
  opens the port. The arm's task gives `"blockTime": 0.011`, so `cad plot` plans no move shorter.
- `projects/arm/send.mjs --dry-run` prints each line it would send with the answer the streamer would give (`--quiet`
  for the summary only), and with `--machine` holds each axis's share of a block's rate to that axis's `maxRate`. It
  takes the protocol's `?` and `!` lines too: `?` answers `q` with the positions summed from the blocks before it.
- `projects/arm/STREAMER.md` writes up the serial protocol, the timing and how the sketch is checked. No printed size
  moved.

## 0.3.21: the arm on a 17HS4401 elbow and 12 V

### Changed

- `--machine arm` makes the arm with a 17HS4401 at the elbow as at the shoulder, on a 12 V supply (an LRS-50-12), so
  one motor and one driver setting cover both joints. Printed sizes moved in `upper`: the elbow motor's four M3 holes
  and their counterbores from the NEMA 14's 26 mm square to the 17HS4401's 31 mm square. `arm.shoulder_torque` goes
  from 0.2 to 0.22 N m for the heavier elbow motor.
- The template's `AGENTS.md` tells an agent to mark what the person has `"have": true` and to give the supply they
  will use, since a stepper's torque at speed follows its volts.

## 0.3.20: the edit commands and belt guides in the agent notes (Frames 4)

### Changed

- The template's `AGENTS.md`, copied from `@rulecad/cad`, tells an agent to make and change projects and assemblies
  with `cad new`, `cad set`, `cad add`, `cad move` and `cad remove` rather than writing their JSON by hand, and how to
  put a belt drive on a beam.

## 0.3.19: pins, magnets and printed bolts in the agent notes (Fixings 4)

### Changed

- The template's `AGENTS.md`, copied from `@rulecad/cad`, tells an agent to name pins and magnets in a fit's
  `fastener` (`{ "pin": "snap pin 4x6", "count": 2 }`, `{ "magnet": "disc magnet 8x3", "count": 2 }`) with their holes
  drawn by `v.fixings`, a printed bolt as a fasten's screw with the word printed, and that snap pins live in
  `v.fixings` now.

### Printed sizes that moved

None: the template's designs are unchanged.

## 0.3.18: a frame to start from (Frames 3)

### Added

- `--machine frame --size 300x300x350 --profile 2020-misumi-hfs5`: a box frame generated from its inside size, with
  a load on its top, that checks clean on a fresh install in each profile offered (2020-misumi-hfs5 and
  2020-openbuilds joined blind on printed levelling feet, 3030-misumi-hfs6 on printed brackets and feet); `cad kit
  frame/box` writes the folder to build it from. Each profile takes the sizes its box checks clean in (2020: width
  and depth 50 to 1400 mm, height 50 to 600 mm; 3030: 100 to 800 mm, height 100 to 300 mm); a size outside them, or
  a profile it cannot make, is refused before anything is written, and so is a frame's flag on another machine.
  So is a size inside them whose beams' cut lengths (the width's, the depth's and the uprights') lie under 1 mm
  apart and not one length, which two cuts at ±0.5 mm cannot hold apart (358 x 300 x 300 in 2020: 358 mm beams beside
  358.5 mm uprights); cad check warned `frame.cut` there. The 3030 box's feet tap M8 in each upright's middle bore
  alone, where the kit's beam sheets said all five.
- The template's AGENTS.md follows cad's: the kit, plates by material, and the frame template.

## 0.3.17: frames in the agents' notes (Frames 2)

### Changed

- The template's AGENTS.md follows cad's: joins between beams, screws into a slot, fittings, guides, jigs and a
  frame's build.

## 0.3.16: screws through fixings in every template (Fixings 3)

### What reads fixings now

- **The starter workspace** (`npm create rulecad my-project`) gains a second example in `projects/home`: a box with
  its lid screwed on. `box.js` and `lid.js` draw the screws' holes with `v.fixings`, named by the thread (`'M3'`):
  a pilot in each corner post and a clearance hole in the lid, sized from the thread's rule set and the printer's.
  `assemblies/lidded-box.json` holds them together with a fasten. `npx cad list home/lidded-box` buys 4 M3x8 cap
  screws, the length the check chose. The soap tray is unchanged.
- **The arm and leg machines** (`--machine arm`, `--machine leg`) are rebuilt from the repository's migrated bench
  arm and leg: every screw hole from `v.fixings`, an anchor on every screw's axis, and every screwed joint a fasten.
  `cad list arm/arm` now counts the screws: 4 M2x10 cap, 1 M3x3 set, 4 M3x6 cap, 3 M3x8 cap, 4 M3x8 countersunk,
  6 M3x10 cap, 8 M3x12 cap, 1 M3x16 cap, 2 M3x30 cap and 2 M3 hex nuts, 30.4 g in all.
- The template's AGENTS.md says a screwed joint is a fasten, with its holes from `v.fixings`, and a board's mounting
  holes are named by thread (`v.pcb.mount('M2', x, y)`).
- The machines' rules (`rules/arm.json`, `rules/leg.json`) no longer name a thread in a plate's or a flange's
  thickness ("deep enough for the motor's four screws to bite"). No value changed.

### Printed sizes that moved

The starter's soap tray moves nothing; the box and lid are new. In the machines (volumes in mm3):

| Machine | Part | What moved | Volume | Reason |
|---|---|---|---|---|
| arm | base | M5 bolt holes 5.5 to 5.6 mm; home switch M2 pilots 1.8 to 2.1 mm | 76200.62 to 76161.41 | The printer's hole compensation (0.1 mm) is now added to the M5 clearance hole, as to every other. The 1.8 mm pilot was the M2 clearance less 0.6 mm, which is no thread's figure; it is now the M2 pilot (a community figure) |
| arm | upper | home switch M2 pilots 1.8 to 2.1 mm | 100104.83 to 100088.32 | As the base |
| arm | holder | pen clamp pilot 2.8 to 2.9 mm | 25547.38 to 25546.69 | The M3 clearance less 0.6 mm, replaced by the M3 pilot |
| arm, leg | spindle | countersinks 5.5 to 6.82 mm across; disc 46 to 48 mm across | 5729.69 to 6119.54 | 5.5 mm was a cap head's diameter. An ISO 10642 M3 countersunk head needs 6.72 mm, so the heads stood about 0.6 mm proud under the bridge. The disc grew to keep 0.6 mm of edge |
| arm | forearm | boss counterbores sunk 1.5 mm (was 0.2); yoke cheeks made parallel; yoke heads counterbored 3 mm | 25738.92 to 25907.74 | An M3x16 ran 2.7 mm past the elbow output's flange into the planet gears: sunk, an M3x12 engages the whole flange and stops at its face. Tapered cheeks left no flat seat for the heads and nuts. The 28 mm yoke needs an M3x30, which reaches the nut only with the counterbore |
| leg | foot | M5 bolt holes 5.5 to 5.6 mm | 13379.21 to 13351.41 | As the arm's base |
| leg | shin | boss counterbores sunk 1.5 mm (was 0.2) | 34176.92 to 34080.07 | As the forearm: the screws stop short of the knee's planet gears |

Every other part of the machines keeps its sizes. The arm prints 439.4 g (was 438.7 g).

### Findings that changed

- The leg's stand gets two `fasten.access` warnings: the shin's screws 1 and 3 are reached only by a ball-end key in
  the stand's pose. Put the shin on before the leg goes on the stand.
- The stand's two collar clamp screws are not yet a fasten: their heads and nuts sit on the collar's round outside.
  The collar needs flats first.

### What a workspace should change

- A workspace already made from an earlier template keeps its files: nothing here changes them. To take the new
  arm or leg, make a new workspace with `--machine arm` or `--machine leg` and compare, or copy the parts above across.
  Parts already printed from the old files fit the old screws: the arm's spindle and forearm, and the leg's shin, are
  the ones whose new screws need the new holes.
- See `@rulecad/cad`'s changelog for the fasten relation and `cad add fasten --from-fits`, which moves an older
  assembly's screwed joints onto fasten.
