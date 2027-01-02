# Frames: building it

Part of [the `cad` reference](../README.md): what to buy and print, the order it goes together, the kit, panels, doors
and services.

<!-- contents -->
**Contents**

- [Building it](#building-it)
- [A frame inside another assembly](#a-frame-inside-another-assembly)
<!-- /contents -->

## Building it

Once an assembly is checked, these say how to make it. They all read the assembly itself, so they can't disagree with
it.

- `cad list <project>/<assembly>`: what to buy (bought parts, fixings, wire, the cut list) and what to print, each
  printed part's grams and an estimate of its minutes from its volume and the printer's `print_flow`: the printer the
  project names (`project.json`'s `printer`, else `cad.config.json`'s), as `cad check` reads it.

  The total says whose flow it used, and says so where it assumed one (a printer whose rule set gives no `print_flow`:
  12 mm³/s) or a material's density. `--json` gives the same as `totals.printer`, `totals.flow`, `flowAssumed`,
  `densityAssumed` and `assumed`.

  Each part is listed in its own material: the one its object names, else the project's. Each plastic has its own
  heading, grams (`totals.materials`) and price. A material with no density known is weighed at 1.25 g/cm³, and the
  list says so.

  A part of a metal is not printed. It is listed under "Not printed" (`unprinted`), weighed at its own density and
  counted in the machine's grams, with no print time, no price and no place on a plate. Name the alloy where you can
  (`al6061`, `s275`): `aluminium` alone is weighed as al6061 and `steel` alone as s275, which the list says, and no
  strength is taken for either, so a check that needs one says the part is not judged.

  The kit still draws and checks a metal part as a print, and `cad check` says so (`object.material`). Its holes take
  the printer's hole compensation, so a 3 mm dowel's press hole is drawn 3.05 mm. Its overhangs, bridges and fit on the
  bed are held to the printer. Set the sizes that matter for how the part will be made.

  A name the kit cannot read is still listed as a print: `brass` too, as the kit has no set for it.

- `cad order <project>/<assembly>`: the order it goes together in, each step with the part and what fastens it.

  A `fasten` names its screws on the step where its parts are both there, with the key that turns them and how tight:
  its `torque`, or half what the seat under the head takes. A screw in a thread in plastic is held to half what the
  thread is estimated to strip at (`2. bracket goes on: bracket fastened to base (2 × M3x10 cap) with a 2.5 mm hex
  key, to 0.08 N m at most (half what the thread strips at)`).

  `--json` gives each as `{ fit, fastener, count, key, tighten: { torque, given } }` (with `thread: true` where the
  thread sets the torque, `load: true` where the joint's load does), and the build page shows the same.

  What is not a screw (pins, a clip) is named on a fit that fastens: `"fastener": "push pin", "count": 2` puts it on
  the shopping list and the step. `--preview` writes a picture of each step to `.preview/`: what's there, and the new
  part held off along the way it goes on. The order is found by taking the assembly apart, so a part goes in after
  what it's fastened into, a bearing before its shaft, and a nut trapped by a wall before the neighbour that traps it.

  A part goes on along a straight line that clears everything already there; which line comes from the part as drawn.
- `cad order` on a **frame** (an assembly with `joins`) gives its build from bars to a square frame, in numbered steps:
  1. **Cut** the beams: each mark's count and length, the bars to buy and the cuts on each (the cut list).
  2. **Drill and tap** each mark as its cut-and-drill sheet shows (each mark's work and its sheet's file).
  3. **Sides built flat**: each bay that shares no beam with a side already chosen is built on the bench, beam by
     beam, each beam's joins with their screws, key and torque, left snug
     (`Snug for now: tightened to its torque at step 8, once square`), then squared by its diagonals and its joins
     tightened.

     Of two bays that share a post, the first found is a side and the other is squared once the frame is joined. A bay
     whose beams meet only through a post (the top and bottom rings of a corner-post box) is never a side, and is
     squared with the rest once every join is made, so the box is square in plan as well as on its upright faces.
  4. **Nuts to load, heads slid in**: every blind join's head and every slot nut needs a way into its slot at the step
     that puts it there: an end of the slot that nothing has closed yet (a join on that end, or an item placed there)
     and nothing already in the slot between it and that end (a head, a nut). A beam going on slides along the slots
     its heads go into, all one way, from whichever end leaves each head its way.

     A slide-in nut that a join would close in is loaded on a step of its own just before the first join made of those
     on its way (`frame.preload`), where that leaves every head its way; else at the first later step where it has a
     way (`7. Load 2 × slot-nut-6-misumi-m4-slide-in into p1's back slot through its end b, for bracket, before cap1
     goes on`), else earlier.

     A head with no way as its beam goes on (its slot closed at both ends by then, or running across the way the beam
     goes on) is slid into its slot on its own beforehand, and its join made with it in place (`Slide an M5x12 button
     screw into x3's back slot head first, through its end a, to 130 mm, for the blind join of m.a to x3.back@130,
     ...`). Where no step gives one a way, the build is refused with the slot and what is in the way.
  5. **Joins**: the beams in no side go on one at a time in the assembly's order, each joined to what is there. A
     side goes on as one only where it can: the heads of its blind joins to the frame slide along slots that all run
     one way, each with a way in from the end that leads. Where it can't, its beams go on one at a time on the frame
     instead, and the build says why (`The bay of p3, p4, x2 and x4 is built on the frame, not flat: the heads of its
     joins to the frame go into slots that run different ways (...)`).
  6. **Square the frame**: the diagonals of each bay no side squared, then the joins tightened.
  7. **Mount** the rest in the assembly's order, with their fastenings; copies of one thing in a row are one step. A
     part that a beam would stand over the screws of goes on before that beam, once the beams it fastens to are
     there, even in the middle of a side's build.

  Every screw is reached in this order: what stands over a screw (`fasten.access`, or a fit's `access`) goes on after
  the step that drives it. Where a side built flat would break that, the side is built on the frame instead; where no
  build does, it is refused with the screw and what stands over it. It ends with the tightening of each kind of join
  (`blind (16 joins, M5x12 button with a 3 mm hex key): 1.83 N m`).

  A slide-in nut in a stretch of slot that joins close at both ends (`frame.nut`) is shut in by whichever of the two
  joins is made second, in any order: the build is refused, naming the slot, the nuts, the two joins, and the nut that
  goes in through the opening (`frame/box: x1's top slot: 2 slide-in nuts (...) for plate would be shut in between the
  blind join of x1.a to p1.back@30 and the blind join of x1.b to p2.front@30: ...: give "nut": "drop-in"`), and
  `cad order` exits 1.

  `--json` adds `frame`: `{ steps: [{ n, kind, text, lines, items, joins, shown, now, dir }], sides, notFlat, bays,
  torques, stuck }`, kind one of `cut`, `drill`, `side`, `join`, `load`, `square`, `mount`; `shown` is what is in view
  at that step (the side on the bench, or the frame so far) and `now` what goes on in it. `--preview` draws each step
  that shows something, numbered as the build is.

  The build page shows the same as "Building the frame", its one sequence of steps (each a button that shows that step
  in the viewer), with the torques and the diagonals as tables. [A frame inside](#a-frame-inside-another-assembly) has
  its own build.
- `assembly.order` is `cad check`'s finding on it, with the count of `cad order`'s steps (a frame's build from bars to
  square where the assembly has joins, failing where that build is refused; `fasten.access` names the same steps, and
  none of a build that is refused): a part no order can reach fails by name, and a part sealed inside another too.

  A fit can say where a screw is driven from with `"access": "<item>.<anchor>"`, the anchor's z pointing out along the
  screw: whatever stands on that line goes on after the screw, and if it has to go on first the screw can't be reached
  at all. Works on an assembly's own items; a component (an assembly used as an item) goes on as one step.
- `cad plates <project>/<assembly>`: every printed part laid out on beds, in its print orientation (as it's drawn),
  grouped by material and filament so each plate is one plastic and one colour change (a part in its own
  `"material"`, PETG in a PLA project, goes on a plate named `<assembly>-petg-<filament>-<n>`; `packed.material` in
  its file), spaced by the first layer's rule (the printer's `print_gap` plus twice its `foot`, up to whole lines;
  `--gap` for your own). A part of a metal goes on no plate.

  They're written as `kind: "plate"` assemblies called `<assembly>-<filament>-<n>` and checked as prints; `cad export`
  makes each one's 3MF. Each plate remembers what each part on it was (`"packed"` in its file: its shape, its filament
  and how the assembly names it): a changed part re-packs only its plate, so the other plates keep their files
  untouched, and a part too big for the bed is said by name (`plate.bed`). Another file in the project, or a new cad,
  packs nothing again.

  A name in use is passed over: where an object, an assembly of your own or another assembly's plate has it, the plate
  takes the next free number, and that file is left as it is. `cad plates` and `cad kit` write over or remove only the
  plates they made for this assembly: the files with such a name whose `"packed"` names it.

  You can edit a plate by hand: move or turn a part, add a copy, or take one off (`cad plates` then says it is on no
  plate, and so does a kit's README). An edited plate stands until a part on it changes, or the printer's bed no longer
  takes it, or you ask for another `--gap`. With another printer whose bed does take it, it is checked again, and a
  warning names any two parts nearer each other than that printer needs (`plate.near`).

  A plate left with nothing on it goes, and a part that is then on no plate is packed anew. A part of the assembly you
  put on a plate yourself has to name the same variant and values as the assembly does.

  An edited plate that does have to be packed again is kept first, as it was, in `assemblies/edited/`, under a name
  nothing has yet (`<plate>-edited-<n>.json`). The output names both, and so does `--json`: `kept`, with the plate, the
  file and why. What is in that folder is no assembly of the project, so nothing on it is checked or counted. To use
  one again, move it up into `assemblies/`: under that name it is yours, and `cad plates` leaves it alone.

  The printed parts of an assembly inside this one go on too, at any depth, each copy with its own. A plate names one
  by the way to it: `clip-1` of the item `kit` is `kit_clip-1`, and `--json` gives its id in `cad list` beside that
  (`from`: `kit.clip-1`). Where two names would be one, the assembly's own item keeps it and the other gets a number,
  and is written with its id in `cad list`: `a_b_c-3 (a_b.c in cad list)`.

  Every part `cad list` counts as printed is on a plate, or is named with the reason it is not (in the text, in `--json`
  and in a kit's README): `left` has one bigger than the bed takes and a printed bolt, which a plate has no item for,
  and `off` one you took off a plate by hand.

  A frame's printed fittings (a join's bracket, a guide's holders and plate, a foot or an end cap) go on as their
  item's `fitting` with `"pose": "print"`, laid as each prints, and a levelling foot's pad beside its body. A frame's
  jigs (`cad beams --jigs`, below) are written beside them on plates of their own, in the project's plastic
  (`--no-jigs` leaves them).
- `cad kit <project>/<assembly>`: one folder to build it from without opening the model,
  `exports/<project>/<assembly>-kit/`, to hand to someone else. It holds:
  - `README.md`: what the checks say, what to buy, what to print with each plate's material, grams and minutes, the
    jigs and what each is for, the cut list with the cuts on each bar, each mark's drilling and tapping, and the build
    step by step with its screws, keys, torques and the diagonals to measure
  - `buy.csv`: the bars, bought parts and fixings in packs
  - `print/`: each plate's 3MF and the jigs'
  - `sheets/beam-<mark>.svg`: each mark's sheet, to scale
  - with `--pictures`, `pictures/`: the whole and each step (it needs Chrome)

  It is written whole each time, and only for an assembly that `cad check` passes with nothing failing: one that fails
  is refused by name (`kit.check`, with the failures), and so is one with nothing to build from. `--json` lists the
  files. A frame's step that names a sheet names it by its file in the folder. Laying out the plates reads the
  printer's rule set (`x1c`), and on a fresh workspace that copies it into `rules/`, as any command that uses a tool's
  rule set does: the workspace keeps every rule its designs depend on.

  `cad kit` says which sets it copied (`copied` in `--json`).
- `cad list <project>/<assembly>` lists the beams' **cut list** after the bought parts: each mark (beams that are the
  same, one profile, length and set of operations, share a mark, A, B, C), its count, grams each and work, then each
  profile's lengths to cut, the bars to buy in the lengths it is sold in, and the cuts on each bar in order with its
  offcut.

  Every cut takes the saw's 3 mm kerf and each bar's first end is trimmed 10 mm (`CUT_DEFAULTS` in `@rulecad/frames`,
  each with its source); the packing is first-fit decreasing. `cad check` adds the cut list's findings (`frame.cut`):
  a beam longer than any length sold fails, two lengths nearer than the cut tolerance can hold apart warn, and beams
  of one mark are reminded to be cut against one stop.

  Each beam's mark is in its label in the preview (`x1: mark A, profile-2020-misumi-hfs5 x 300 mm`) and in the link,
  where the parts list groups the beams by it (`mark A: profile-2020-misumi-hfs5 x 300 mm`, x8). The link carries each
  mark's cut-and-drill sheet as a view of a **Beams** tab, and a beam picked in the model offers its own
  (`Sheet A ›`).
- `cad frame <project>/<assembly>`: a generated frame (`"frame": { "kind" }`, [A frame from a size](frame-sizing.md#a-frame-from-a-size)): its inside
  and outside, its beams by length, its joins and its ends. `--expand` writes them into the assembly to edit by hand;
  `--json` gives the same as data.
- `cad beams <project>/<assembly>`: a cut-and-drill sheet for each mark, written to
  `exports/<project>/<assembly>.beam-<mark>.svg`, in mm so it prints to scale at 100%: the section at end a with each
  face named and the taps marked, a view of each face with work on it (that face up, end a on the left), every
  operation dimensioned from end a to 0.1 mm, and the operations in order, each tap with its thread and depth. The
  build page lists the sheets with the cut list.
- `cad beams <project>/<assembly> --jigs`: the jigs its beams take, made from the assembly and written as a plate,
  `exports/<project>/<assembly>.jigs.3mf` (`.jigs-2.3mf` and on where one bed is not enough). A **drill guide** for
  each distinct hole across a beam (an access hole, a drilled hole, a counterbore's hole): it stops on the nearer end,
  keys into the face's slot and holds a bush for the drill where the sheet dimensions the hole.

  A **tap guide** for each tapped end, a **cut-length stop** for each length (a block for the saw's fence and a
  printed gauge as long as the cut), and a **squaring corner** for each pair of profiles and hand a blind or end-tap
  join takes. A corner is an L whose arm b runs along beam b one way only, so where a beam meets a post near the
  post's end, only one hand lies on the post: each join gets the corner laid on a pair of faces the two beams share
  (the outer pair first) and of the hand whose tongues lie whole on both beams, its plate clear of every other beam.

  A box with beams near both ends of its posts takes both hands. Where no corner fits, a `jig.square` warning says why
  (how much of a tongue lies past a beam's end, which beam the plate meets): square that join with an engineer's
  square. Distinct means drawn the same: one guide serves every hole of its size at its distance from an end.

  Each is marked with the marks it is for (`ABCD`, `E 260`), cut into a face that faces up as it prints, printchecked,
  and listed with its grams, its margin and what it is for: each hole by mark and sheet number (`A3`), with its bush's
  distance from end a beside the sheet's figure. A hole too far from both ends for one print gives a `jig.drill`
  warning in place of a guide; mark it from the sheet.

  A tapped end no guide can be drawn for gives a `jig.tap` warning in place of its guide. `--json` gives the same,
  `--preview` a picture of the plate. The jigs are `@rulecad/frames`' (`drillGuideModel`, `tapGuideModel`,
  `lengthStopModel`, `squareCornerModel`).
- `cad wires <project>/<assembly>`: the wiring sheet, printed and written to `exports/<project>/<assembly>.wiring.md`
  (`cad machine` writes it too): each wire's length through every pose with its service loop, gauge, colour,
  connectors and board pins. Wires also show faint along their routes in `cad preview` and in the link, moving with
  the joints, and are never parts: no overlap check sees them.
- `cad link` for such an assembly (or one with a `fasten`) carries the rest of the project with the model. A **Build**
  button on the page opens, beside it, the shopping list, the beams' cut list and their sheets, the plates drawn on
  their beds, the wiring sheet, the assembly steps (each shows the model at that step) and the machine's settings.

  The Rules panel lists **predicted against measured**: the ledger `cad measured` writes, each with its ratio, and
  what the checks predict that nobody has measured yet.
- A link for an assembly with a `task` lets the page move the machine: see "Things that move" in the viewer's README.
  It carries the newest step file `cad plot` wrote for this assembly (`--steps <file>` for another, `--no-steps` for
  none). A step file for other joints is refused by name.

**Panels and doors.** An item with `"panel"` is a sheet cut to the bay of four beams it closes:

```json
{ "id": "front", "panel": { "sheet": "acrylic", "thickness": 3, "bay": ["x1", "z2", "x2", "z1"], "out": [0, -1, 0], "nut": "roll-in" } }
```

- The bay is four beams placed by their ends, two each way round a rectangle, in order. Each has a slotted face that
  looks along `out`; the four faces lie in one plane. Refused by name: a beam that runs across the plane, faces out
  of one plane, a beam with no such face (turn it with `roll`), a bay that is not two beams each way.
- The panel lies on those faces, its edges 6.5 mm in from each slot's line for an M5 clip on a 2020, and is cut to
  what is left: a 400 x 300 mm bay of 2020 (slot lines 380 x 300 mm apart) takes 367 x 287 mm. `cad list` counts it
  under Bought by its sheet and size (`acrylic sheet, 3 mm cut 367 x 287 mm`) with its mass from the sheet's density.
- Its printed clips go along each edge at no more than `"pitch"` apart (150 mm by default, `PANEL_DEFAULTS.pitch`),
  clear of the beams across the edge's ends and of their clips: each is an item (`front-clip`, `front-clip-2`, ...)
  with a fasten into its beam's slot, so its screw is chosen, checked and counted (14 × M5x10 button and 14 slot nuts
  round a 400 x 300 mm bay).

  `"nut"` chooses their slot nuts' kind: left out, each clip takes the first kind that goes in through the slot's
  opening and is made for the slot in the clip's thread (drop-in, then roll-in, hammer, t-bolt; a 2020's M5 takes a
  roll-in), as a bay's beams are shut at both ends by the beams across them and a slide-in nut could not reach the
  clip (`frame.nut`). `"load"` (N) is the load each clip is sized for.
- `cad check` says `panel.size` (its sheet, size, mass and how many clips hold it) and `panel.thickness` (a warning
  where the sheet is not commonly stocked in that thickness), with each clip's own findings.
- With `"door": { "hinge": "z1" }` the panel is a door. It stands off the faces by the hinge's frame leaf, a head and
  1 mm (10.2 mm on a 2020), on two printed hinges along the beam named, each a frame leaf screwed into its slot and a
  door leaf screwed through the door into nuts, an M4 cap screw and lock nut for each pin (on `cad list`).

  It turns on a revolute joint `<id>-hinge` from 0 to `"open"` (120° by default), with poses `<id>-shut` and
  `<id>-open`. A handle (`"handle": false` leaves it off) is screwed from inside into its feet, and a magnet catch
  (`"catch"`) sits on the opposite beam under the door's edge; `"latch": true` adds a turn-button latch, shown shut.

  The holes the screws pass are cut in the door. `cad check --sweep` turns the door through its range: on its own,
  nothing collides. With its latch shut, the door hits the latch within its first degree, so the sweep also tries the
  door 0.5° off shut (`latch_probe`), finer than its steps, and fails there by name.
- In a mechanism, a beam placed by its ends is the frame: what is screwed to it is held (`assembly.loose`).

**Services on a frame.** A bought board or supply with `"mount"` sits on a printed mount at an address on a beam's
slotted face, its holes read from its own rule set (@rulecad/frames' README, Services):

```json
{ "id": "psu", "bought": "supply-24v", "variant": "LRS-50-24", "mount": { "on": "rail.top@-90" } }
```

- The mount is an item `<id>-mount` (a `device-mount` fitting), listed just before the device, and the device goes on
  its anchor `device`: leave out the device's `at` and `rotate`. `"turn"` (0, 90, 180, 270) and `"offset"` (mm across
  the slot) move the device on it; `"standoff"`, `"load"`, `"nut"`, `"head"` and `"screw"` are the model's own.
- Its screws are fastens, so each is chosen, checked and counted: two into the slot past the device's body, and the
  device's own. A supply's go up from under the mount into its tapped holes: `fasten.length` chooses the longest sold
  that goes no further than its maker allows (`mount_hole_reach`, Mean Well's 3 mm), and `fasten.engagement` holds it
  to that.

  A board's go down through its drilled holes (held to the drilled clearances) into pilots on the mount. Refused by
  name: a mount on what is not a bought board or supply, a set with no `mount_holes`, an address that is not on a
  slotted face, an item with both `at` and `mount`.
- `cad check` says `service.mount` for each, with the mount's own findings (`fitting.device`, `fitting.head`, its
  grams and margin).
- A wire's `via` may hold a run along a slot: `{ "along": "rail.front", "from": 300, "to": 60, "pitch": 100,
  "cable": 6 }`, its ends in mm from the beam's end a. Printed cable clips snap into the slot at each end and no more
  than `pitch` apart (`<wire>-clip`, `<wire>-clip-2`, ...), each held by a fit that fastens, and the wire is routed
  through them, so its length follows the beam. `wire.run` says the run's length and its clips, and `wire.length`
  the part of the wire along the slot and how many clips hold it. A run past the beam's end is refused by name.
- A run along the slot a mount sits on keeps its clips off the mount's plate: one goes each side of it, and
  `wire.run` warns by name that the wire must go round the mount there. A run that lies wholly under a plate is
  refused by name.
- The other service parts are fitting items by kind: `fan-mount` (`"size": 80`), `drag-chain-end` (`"holes"`,
  the bracket's holes as `[[x, y], ...]` in mm from its middle, and `"screw"`, their thread), `din-rail`, `cable-clip`,
  `tie-anchor` and `spool-holder`.

## A frame inside another assembly

An assembly with `joins` used as an item of another, at any depth, is a frame built by itself: squared on the bench
before the item it is in goes on. Its beams are cut and drilled with the rest, so they are in the whole's one cut list
and take its marks and sheets.

- `cad order` gives its steps first, by its own beams' names, then the whole's. The step it goes on in names it
  (`First, build inner (frame/box) by itself, ...`), and so does the build page, with the command for its steps.
  In a frame in a frame, the deepest comes first, and each is named in the build it goes on in.

  Items that are one assembly with the same values share one build (`left and right (frame/box)`). `--json` gives each
  in `frames`: its `items` (the way to each, `cell.box`), its `assembly` and what `frame` has. A frame inside that no
  order builds is refused, by its name, as it is by itself.
- Its screws are told in its own steps alone: it goes on with them in. Its beams are in the whole's cut list too, and
  the whole's cut and drill steps say so, as each beam is cut once.
- `cad beams --jigs`, `cad plates` and `cad kit` make the squaring corners it takes by itself, each use named by the way
  to it (`inner: blind join of ...`). Two frames alike share them.
- `cad kit` gives it a section of its own in `README.md`, with all that its own kit has: where its uprights stand, its
  steps, the tightening and its diagonals (`frames` in `--json`).
- `cad check` of the whole judges it as `cad check frame/box` does by itself
  ([the frames inside](frame-checks.md#the-frames-inside-an-assembly)), so a kit is written only where it passes.
