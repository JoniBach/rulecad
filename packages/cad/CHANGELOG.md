# Changelog: @rulecad/cad

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a hole's diameter, a seat's depth, a part's outline). Each release lists every printed size that moved, with
its reason. A **fasten** is an entry in an assembly's `"fasten"` list: one screwed joint, naming the screw by thread
and head, the parts it passes through and the part it ends in.

## 0.25.0: cad check of a plate finds two parts laid too close to print apart; Sizing a frame with loads on its joints is fast again, and tries every mix of up to eight; A frame with a panel lying on two of its beams is sized; cad plates lays out the printed parts of an assembly inside another; cad check takes every plate cad plates writes

### Added

- **`cad check` of a plate warns of two parts too near each other** (`plate.near`), in the words and by the limits of
  `cad plates`: the project's printer's `print_gap` and twice its `foot`, on the first layer. It looked at each part
  alone before, so two parts 0.04 mm apart passed and printed as one (#1128).
- It says so of a plate you edited by hand or wrote yourself too, each time you check it.
- Parts meant to be that near are left out, by `cad check`, `cad plates` and `cad kit` alike: the bodies of one object;
  the parts of an assembly that is no plate, also where a plate takes it as one item; and two items the plate itself
  says meet. A plate says that with `printInPlace`, a joint between them, or a fit that fastens them, lets them overlap,
  has a `min` below 0, or a `max` under what the printer needs. A fit with a `min` above 0 asks for a gap, so its `max`
  does not count.

- `cad plates` and `cad kit` name each printed part that goes on no plate, and why (`left` in `--json`, and in the kit's
  README): one bigger than the bed takes, which a kit left out without a word, or a printed bolt, which a plate has no item
  for. A kit of such parts alone is now written, where it was refused as having nothing printed (`kit.empty`).
- `cad plates --json` gives a part of an assembly inside another its id in `cad list` too (`from`: `kit.clip-1`, for
  the plate's `kit_clip-1`), one taken off a plate by hand among them. The finding of one too big for the bed
  (`plate.bed`) names it as `cad list` does.
- The finding of a part too big for the bed says how much the bed takes, with the gap left at each edge. One a little
  narrower than the bed was told it was bigger than the bed.

### Changed

- `cad check` of a plate no longer says that nothing printed in place stands too near another part
  (`print.first-layer`) where two parts of the plate do, meant to or not. `cad plates` left it out already.
- `cad plates --json` no longer gives `rules.estimate` for the printer's own rules on each plate, as `cad check` of the
  plate does not. The printed text never showed it.

Upgrading: a plate you wrote or edited can gain a warning. It is not a failure, so `cad check` ends as it did. Move the
two parts apart, or say in the plate that they meet.

- **A frame with five to eight loads on its joints may be sized deeper, or a beam of it newly said not to hold printed.**
  `cad frame --size`, `frame.size` and `beam.printable` try every mix of the ways the loads can act up to 256 mixes a
  pose, in place of 16. They said before that mixes were left out (`refs.mixesLeftOut`); now they judge them. With nine
  or more they still say so.
- **`beam.printable` may newly say that a beam does not hold on buckling.** The frame with the beam printed was judged
  only in the case that squeezes that beam most. Another case can squeeze it less, or pull it, and buckle the frame far
  sooner. Every case is now judged for each beam that any of them squeezes: every pose, and every way that the loads on
  joints can act. The beam has the least margin, which is never higher than before. The finding gives the force along the
  beam in that case.
- **Trying beams printed takes longer with five or more loads on joints**, in `cad check` too, as every mix is now
  judged. For a box with 12 beams tried printed it takes about twice as long at six loads, and five to six times as long
  at eight (one to two minutes on the machine it was timed on). With four loads it takes a third of the time it did.

### Printed sizes that moved

- None.

- None.

- None.

### Fixed

- **`cad plates` and `cad kit` lay out the printed fittings and printed beams of an assembly inside another**, at any
  depth and for each copy, those that a guide, a join, a frame, a panel or a mount makes too. They left them out without
  a word, though `cad list` counted them. An assembly that held only such ones was refused as having nothing printed
  (`plates.empty`), and its kit had no plate (#1158).
- The copies of a printed beam placed with `repeat` go on a plate. They were left out the same way.
- The pad of a levelling foot inside another assembly is counted, by `cad list` and `cad check` (`mass.parts`), and laid
  out beside its foot. A frame's kit says when to screw it in.
- Two parts whose names on a plate would be one (an item `a_b`, and the `b` of an assembly `a`) are told apart by a
  number, which the output and a kit's README say with the part's id in `cad list`. One of them was lost before.
- `cad list` and `cad check` of a plate count what is on it: a levelling foot there whose pad has another name, or was
  taken off by hand, brought a pad that was not on the plate. A pad's row in that list has its own object now (`object`),
  not the foot it goes with (`with`).

Upgrading: run `cad plates` again for an assembly that holds others. Plates already there stand, edited ones too, and
the parts they lacked go on plates of their own.

- Sizing a frame with several loads on its joints no longer takes longer for every mix it tries (#1126). Each load is
  solved once and the mixes are added up. A box with four such loads is sized ten to twenty times as fast as in
  the release before, with the same result.
- Of mixes that come to the same figure, the one `frame.size` names may differ.

No printed size moves.

- `cad frame --size` and `frame.size` size a frame with a panel on beams that make no closed bay, its weight along those
  beams. They failed: `load 9 names element "x1#1", which is not in elements`.
- `beam.printable` judges the beams of such a frame by the whole frame's buckling. Before, it could not solve that, and
  took each beam as free to sway at one end. Its margins on buckling move, so a beam may now be said to be printable that
  was not, or the other way.
- `frame.buckling` gives such a frame's own factor (see `@rulecad/frames`), so a frame that passed may now be warned of or
  fail.

No printed size moves.

- **`cad check` no longer refuses a plate that `cad plates` wrote** with `not allowed here`. The form of an assembly's
  file (`schemas/assembly.schema.json`) lacked six fields of a printed fitting, so these could be drawn and laid out
  but not checked (#1147):
  - `carriageDepth`, a belt clamp's: how deep the carriage's holes are tapped, mm. Every plate of a belt guide on a
    carriage whose holes have a depth has it;
  - `pitch`, mm: a nut carrier's, from nut to nut along the slot (every plate of a rail guide with `"nut": "printed"`
    and more than one nut), and a wheel plate's, from wheel to wheel along the beam;
  - `wheel` and `wheels`, a wheel plate's: the wheels' rule set, and how many;
  - `mode`, a slider's: `over` or `in`;
  - `rail`, a rail jig's: the rail it centres, which `guide.jig` told you to write.
- A generated frame's `join` takes `nut`, the slot nuts of its printed fittings, as its page said and as the frame
  always read it. `cad check` refused it.
- A drag chain's end (`"kind": "drag-chain-end"`) can be written in an assembly at all. Its `holes` are pairs,
  `[[x, y], ...]` in mm from the bracket's middle, but the file's form took only plain numbers, so every one was
  refused. A castor plate's `holes` are still its two spacings, `[x, y]`.

A misspelt field is still refused, by its name. Upgrading: nothing to change. If you took one of these fields out of a
plate to have it checked, run `cad plates` again.

## 0.24.0: a plate edited by hand is packed again only when a part on it changes, and is kept when it is; the checks of a shaft, a bearing's seat and a joint's running gap read the printer the project names; cad check --json gives the code of what gears, shapes and variables refuse; The frame checks take each joint's load in its worst sense; overlaps measured with manifold-3d 4, which the kit's packages now need; cad optimise says which cell joins a mechanism in pieces, and never calls one within its limit; supports drawn too near, and ledges over walls in many pieces; an overlap's place and size are those of what the two parts share; cad leaves files it did not make alone, holds project.json to its schema, and sees every reader of a variable; the guides and the test coupons follow the newest edition of PLA's data sheet; three 0.188; frame.tip finds joints' loads that tip a frame in opposite senses; a hub's stress that is not a number is never passed, and hardware on a large part no longer overlaps it by a hair

### Changed

- **`cad plates` and `cad kit` pack a plate again only when a part on it changes.** Any other change to the project's
  files, such as an assembly added, an object removed, a note written or a new title, had every plate packed again, and
  an edit made to one by hand was lost with nothing said. So did each new version of cad. A plate now goes by its
  parts: each one's shape, its filament and plastic, and how the assembly names it (its object, variant and values)
  (#1106).
- A plate you edited stands with another printer too, while the new bed takes it, and it is checked again for that
  printer. One you have not edited is laid out again for a new bed or gap, also where you change them in the rule set,
  and only checked again where the printer has the same bed and gap.
- A part you take off a plate by hand stays off, and `cad plates` and the kit's README say it is on no plate. A part
  you move from one plate to another stays where you put it.

Upgrading: nothing to do. Your plates are not all packed again on the first run. A plate from an earlier cad has no
record of its parts' shapes, so it stands where cad would pack it the same today, or where its parts are the assembly's,
still fit it and are far enough apart to print apart. The run then checks it, writes the new record in its `"packed"`,
and touches nothing else in the file. If you turn back to an earlier cad, that one packs the plates again, and its
`cad check` refuses the new record.

- **A fit can newly fail or be warned.** Three checks hold a drawn gap against what the printer does to a hole: a motor's
  shaft in a hub (`shaft.hoop`, `shaft.slide`), a bearing in its seat (`fit.seat`) and a joint that turns on a pin
  (`joint.running`). They read the kit's X1C whatever printer the project named, and your own `rules/x1c.json` only where
  the assembly listed `x1c` in its `uses`. They now read the printer in `project.json`, else the one in
  `cad.config.json`, as the screw checks do, and your own `rules/<printer>.json` before the kit's set (#1095).
- Each names the figure it read (`mk4.hole_comp 0.1 mm`) and carries the printer and the rules in `refs.printer` and
  `refs.rules`. A figure your printer's set leaves out is the X1C's, and named as that. Where there is no rule set of the
  name the project gives, the finding says so and that the X1C's figures stand in.
- **A printed beam is held to the project's printer too.** `beam.printable` and the frame's `printed` option read the
  X1C's bed (256 mm) for every project. A 230 mm beam in a project that prints on the `mk4` (210 mm) passed, and now
  fails. The beam's stiffness, and that of a join that holds it, are worked out with that printer's line width, and a
  standing beam with a captive nut in its end is drawn for it (below).
- A printer's rule set that cannot be read, or one with a rule that does not work out for a printed beam, stops the check
  and says why, as the screw checks do.

Upgrading: if a fit newly fails, the finding names the printer and the figure it read. Draw the hole to the size it gives,
measure the figure (`cad measured printer.hole_comp=<mm>`), or name the printer you print on. A project that names no
printer, or the X1C, and has not changed its figures gets the verdicts it had.

- `cad check --json`, and every command that answers in JSON, gives a design refused by `@rulecad/gears`,
  `@rulecad/shapes` or `@rulecad/variables` that package's own code, as it does for `@rulecad/fixings`: `gears.input`,
  `gears.fit`, `shapes.input`, `shapes.fit` or `var.expression`, where it gave `design.run`. The words are the same.
  An error of the design's own still gives `design.run` (#1002).
- A variable given a value that is none of its names gives `var.choice`, and an expression that uses a list as a number
  `var.list`. Both gave `var` from `cad check`; `cad set` gave `cad.refused` for a wrong choice. Where the wrong choice is
  in the design's own JSON, the answer's `path` says where (`variables.fit.value`).
- An expression in an assembly that cannot be read or worked out (`"at": ["1 +", 0, 0]`) gives `var.expression`. It gave
  `cad.refused`.

Upgrading: if your program looks for `design.run`, `var` or `cad.refused` in cad's JSON to catch these, look for the new
codes too. They are listed in docs/guides/finding-codes.md.

- **A design can newly fail or be warned.** `cad check` takes each load on a joint (one `"loads"` says, a belt's push, a
  motor's reaction) the way that makes each figure worst, as nothing says which way it acts: in `frame.deflection`,
  `frame.stress`, `frame.buckling`, `beam.creep`, and the load each foot is judged at (`fitting.margin`). It took them
  in the sense each joint's axis is written in, all one way and then all the other, so two loads written in opposite
  senses cancelled. Turning a joint's axis round no longer changes what these checks say.
- **One load on a joint is enough to newly fail `frame.buckling`.** The whole frame's factor took the loads only the way
  their axes are written.
- `cad frame --size` and `beam.printable` try each design under every mix of the loads on joints, up to 16 mixes a pose
  (four loads), so they may choose a deeper profile, or say that a beam cannot be printed. With more loads than that
  they still solve them all one way and all the other. Both then say so (`refs.mixesLeftOut`), and `beam.printable`
  is for information, never a pass.
- Sizing a frame with several loads on its joints takes longer: three to six times as long with four.
- The reactions of one motor that turns several hinges are not added up: the largest is taken.
- The findings name the joints whose loads make the figure worst (`refs.joints`), and `refs.pose` is the pose, without
  the `, joint loads +` or `-` it had. The reference and the notes for agents say so.

Upgrading: a frame with loads on its joints may newly fail or be warned. Take a deeper profile, a shorter span or a
brace, or a foot that carries more. A frame with no load on a joint keeps every figure. No printed size moves.

- **A design built with Manifold is refused on manifold-3d 3**, as `@rulecad/shapes` and `@rulecad/flexures` now need
  version 4. Where cad says to install it, it says `npm install manifold-3d@4`: a plain `npm install manifold-3d` stays
  on version 3 in a workspace whose package.json says `^3`. No printed size moves.
- **An overlap beside flush faces reads as deep as it is, which is deeper than before.** On version 3 a boolean left
  films with no thickness where faces of the two parts lie flush, and their area made the overlap read shallower: 0.015
  to 0.1 mm for a tongue 0.1 mm too long for its pocket. In the kit's own arm, a servo in its palm reads 1.4 mm, and
  read 1.014 and 1.089 mm. So a press fit (a fit whose `min` is negative) that passed can now fail, as deeper than its
  `min` allows.

Upgrading: in a workspace that lists manifold-3d, run `npm install @rulecad/cad@latest manifold-3d@4`. If version 3 is
left in place, a design built with Manifold is refused with that advice, and in a workspace on JSCAD's engine overlaps
are measured as they are with no manifold-3d installed. Where a press fit newly fails, the depth it gives is the real
one: draw the part smaller, or give the fit the `min` you mean.

- **A mechanism in pieces as drawn is no longer within its limit.** `cad optimise --json` gives `stress.within: false`
  for one whose drawn shape comes apart or has a loose piece beside it, however low its stress reads. The warning says
  which `"cell"` to give the problem. The command still ends with exit 0 (#1082).
- A flat mechanism with `"robust": true` and a stress or strain limit, on cells of a third of its filter or less, is
  optimised a second time without holding the limit where holding it left the part in pieces. `cad optimise` says so,
  and the line printed before a run gives the steps and the time of both. Such a run takes about half as long again, and
  the layout is a new one (#1082).
- A mechanism is said to barely move when its output moves less than 4 times as far as the optimiser's first step moved
  it, and the warning says how many times. It was said only of one that moved less than the first step did (#1004).
- A robust mechanism under a limit whose steps ran out is told that more steps may not settle it. It was told only to raise
  them, and on some of these the travel falls as the steps rise. Every other run is still told to raise them (#1031).

Upgrading: a program that reads `stress.within` of a mechanism should read `mechanism.joined` too. Where that is false, give
the problem the `"cell"` in `mechanism.finer` and run it again.

- `cad check` warns of a support drawn nearer than half the printer's `support_gap` under a part (`print.breakaway`):
  the two print joined. It passed as a support to snip off. It also warns of a ledge it took for a bridge because the
  wall under it was drawn in many short pieces (`print.ledge`), as a brought-in or optimised mesh often is.
- A shelf across the corner of two walls no longer warns when its free edge is short enough for the printer to bridge.
- Parts printed in place fail for resting on one another (`inplace.support`) however near they are drawn, as before.

Upgrading: an object that was all ticks can gain a warning, and one printed in place can fail for a ledge it passed. No
printed size moves. Each warning says how far apart to draw the support, or how to mend the ledge.

- **`cad check` fails a `project.json` that does not match its schema.** It read the filaments alone, so a misspelt
  `"materal"` or `"printr"` was passed over, and every part was judged for the default plastic or printer. What newly
  fails, in the check of any object or assembly of the project: a key the schema does not list, a value of the wrong
  kind (`"objects"` as text), a `version` that is no version, a file with no `name`, and an object listed
  under a name `cad new` refuses (`nestedCase`: it takes lower case, digits and hyphens). `cad release` and `cad kit`,
  which need a passing check, are refused with it, and so is the check of an old release that holds such a file
  (#999).
- **`cad remove <project>/<object> <variable>` refuses a variable the code reads in more ways than `v.<name>`.** It now
  sees one read in a file the design imports, one unpacked into a name of its own (`const { h } = v`, `main ({ h })`),
  and one another object reads from a copy (`{ ...v.pip }`). Removing that last kind could change the other part's shape
  with every check passing. The refusal names each file and line, with `--dry-run` too. It also refuses where the code
  hands its values on past what cad can follow, and says which line (#1000).
- `cad remove` no longer refuses for a `v.<name>` that is only in a comment or a text, or where `v` is another
  function's own name.

Upgrading: where `cad check` newly fails your `project.json`, correct the key it names. Move a note of your own to
`"description"`, or to a file beside it. To put an object's name right, rename its folder, its entry in
`project.json`, and the `"object"` that names it in each assembly. Nothing else has to change.

- The worked examples and the pages on frames give PLA's figures as the `pla` set now has them: 35 MPa along its layers
  and 31 across them (they were 39 and 35), and 2,580 MPa of stiffness (it was 2,680) (#1101).
- The coupons `cad coupons` writes say what to expect of PLA by the same figures: the pull bolt breaks at about 30 kg (it
  said 38), and a press stretches a magnet pocket's wall to 23.7 or 31.6 MPa against 35 (it said 24.6 and 32.8 against
  39).

No printed size moves in the coupons.

Upgrading: nothing to change in cad. The new figures reach a workspace when you take the new set, with `npx cad rules
update pla`: PLA parts near their limit may then newly fail, as the note of `@rulecad/rules` says.

- **A design can newly fail or be warned.** `cad check`'s `frame.tip` takes each load on a joint (one `"loads"` says, a
  belt's push, a motor's reaction) the way that tips the frame, as nothing says which way it acts. It took them in the
  sense each joint's axis is written in, so two that tip the frame only when they act in opposite senses passed. Loads
  given in `"loads"` are taken to last, so they fail a frame they tip; a belt's or a motor's push is warned of. Turning a
  joint's axis round no longer changes what `frame.tip` says.
- The reactions of one motor that turns several hinges are not added up: the largest is taken.
- The finding names the joints whose loads turn the frame (`refs.joints`), and `refs.case` is the pose, without the
  `, joint loads +` or `-` it had.
- The reference and the notes for agents say so, and no longer give the limit that such loads were not found.

Upgrading: a frame standing free with loads on two or more joints may newly fail or be warned. Widen its base, carry the
weight lower, or bolt it down and say so with `"frame": { "supports" }`. No printed size moves.

- Uses `three` 0.188, from 0.187. No printed size changes.

### Added

- **An edited plate that has to be packed again is kept.** It goes, as it was, into the project's `assemblies/edited/`
  folder, as `<plate>-edited-<n>.json`. No file there is ever written over, and none is counted as an assembly of the
  project. The output names the plate, the file and the reason, and `--json` has them under `kept`. For a plate from
  an earlier cad that cannot stand, cad cannot tell whether you edited it, so it is kept too, and the output says so.
- `cad plates --json` and `cad kit --json` give `kept`, `renamed` (an edited plate moved to a free name, as an object
  now has its own) and `off` (parts on no plate). A plate has `edited` where you edited it, `recheck` where it stood and
  was checked again, and `gap` where it was laid out with another gap than this run's.
- **Two parts of a plate too near each other are warned of** (`plate.near`), by `cad kit`, and by `cad plates`
  where it packs or checks a plate. The warning names both parts, how far apart they are and what the printer needs.
  Each part was looked at alone before, so two parts 0.04 mm apart passed. `cad check` of a plate still does that.

- `mechanism.joined` and `mechanism.finer` in `cad optimise --json`, for a mechanism with a limit or without, and a
  warning when one without a limit is joined only at corners or comes apart.
- `mechanism.loose` in `--json`: each loose piece drawn beside a mechanism, with its size and place. A warning names
  small ones, to be cut out of the part before it is made.

### Printed sizes that moved

- None.

- A beam printed standing up with a captive nut in its bore's place (`"end": "nut"`) takes the largest nut that leaves a
  line of plastic round its corners, and that line is now your printer's. On a printer whose `line` is 0.46 mm or wider
  (a 0.6 mm nozzle's 0.62 mm, say), a `2020-generic` beam that was drawn for an M4 nut is drawn for an M3 one. 13 of the
  kit's 75 profiles take another nut at some width from 0.42 to 1.2 mm. The `beam.end` finding names the nut: check it
  before you print, and buy the screw it names. At the widths of the kit's printers (0.42 and 0.45 mm) no beam changes.
- Nothing else. Brackets, gussets and the kit's other printed frame fittings are still drawn for the X1C's figures.

- None.

- Only a flat robust mechanism under a limit that came out in pieces on fine cells, where the second layout is joined:
  it is a new layout. No other part moves.

- None.

- None.

- None.

### Fixed

- A printer's set whose `name` is not its file's (`rules/mine.json` copied from the X1C's and still named `x1c` inside) is
  cited by its file, `mine.hole_comp`, and a figure in it written as a sum (`line / 2`) is worked out. The screw and pin
  checks said `x1c`, and refused the sum.
- `cad plates` packs a plate again when a new line width changes a printed beam on it.
- A bearing's seat whose printer gives no number for `hole_comp`, `press` or `slip` is a warning that names the rule. It
  stopped `cad check`.

- An overlap finding gave the place and size of the whole face two parts also met on. A nut seated on a face, with a pad
  0.05 mm into it at one side, was said to overlap in a space 10 × 11.254 × 0.05 mm, which is the nut. It now says 1.3 ×
  6 × 0.05 mm, which is the pad, and where that is. What the parts share that has next to no thickness (under about
  0.0005 mm) is left out of the place and size. The verdict and the volume are as they were (#1096).

- **`cad plates` and `cad kit` never write over an assembly they did not make.** An assembly of your own, or another
  assembly's plate, with the next plate's name was replaced with nothing said. The plate now takes the next free number
  (#998).
- A plate you copied or renamed to a name of your own is yours: `cad plates` no longer writes over it or removes it
  when a part changes, nor counts it as a plate.
- After a change of the project's material, `cad plates` and `cad kit` wrote a plate and then removed it, and stopped on
  the missing file. The plate is there now.
- `cad plates` no longer stops with a JavaScript error on a plate that has an item added by hand.

- A failure of `frame.tip` gives the worst case over each edge of the feet, not the first.
- Where the loads pull a frame up with more than it weighs, `frame.tip` says by how much (`values.lift`), in place of
  "0 N in all". Where only a brief push does so, that is the warning, and the side push is read without it.

- **A hub pressed on a motor's shaft that passed may now fail, or may warn.** The check measures the hub's wall along
  rays. A ray through a corner of the bore read a wall of 0 mm, the stress came to NaN, and `shaft.hoop` passed it: "NaN
  MPa (PLA takes 39 MPa)". A corner is now met once, and the stress is worked out. If yours now fails, give the hub a
  thicker wall or draw a slide fit (#1080).
- The same hub gives the same finding however it is turned on the shaft. A D-shaped bore drawn 2.5° round from one of the
  check's directions read 0.06 mm tighter than it is, and a hub that holds could fail as splitting. Now it does not. The
  play `shaft.grip` gives is now the play drawn: on the bench's leg it read 0.05 to 0.09 mm, and is 0.1 mm.
- **A narrow groove or slit in the hub is found on every turn.** The check looked every 5°, so a groove 0.15 mm wide that
  leaves 0.3 mm of wall failed on some turns and passed on others. It now looks beside every corner of the hub's outline
  too. A hub with a slit right through its wall now fails `shaft.bore` on every turn, not some: draw it closed. A hub
  slit to be clamped on is not a press or a slide, so leave its `shaft` fit out (#1080).
- **A bore a flatted shaft can spin in now fails `shaft.flat`, whatever its shape.** A square or hexagonal bore on a D-shaft
  passed, and so did a round one with a narrow slot in it, on some turns. Draw the bore with `bore()` in
  `@rulecad/motors`, or add a grub screw (#1080).
- A stress that still cannot be worked out is a warning that says why, never a pass.
- A printer's rule written as a sum (`"hole_comp": { "value": "fit / 2" }` in your own `rules/x1c.json`, where the
  assembly reads it with `"uses": ["x1c"]`) is worked out in the checks of a shaft's fit, a bearing's seat and a joint's
  running gap. It was read as text: a press passed at NaN MPa, and a slide fit stopped `cad check` with "x.toFixed is
  not a function". Where it does not come to a number, `shaft.hoop`, `shaft.slide` and `joint.running` warn and name the
  rule.
- `joint.moment` holds two bearings named at one place to their rating where nothing tips them. It passed them at "NaN
  times over", whatever they were rated for.
- **A screw's head, a washer or a nut seated on a large part no longer overlaps it by a hair.** With Manifold, a nut on
  the face of a plate 150 mm wide failed "no parts overlap" by 0.017 mm³, over a depth of about 0.0002
  mm. The hardware was placed from a copy of the part rounded to a grid that grows with the part, and the overlap
  check reads the part as it was drawn. Both now read the part as drawn. Nothing is let pass that was not before: a
  nut drawn 0.02 mm into its part still fails. The hardware's place moves by about a thousandth of a millimetre at
  most on a plate of 400 mm (#1001).
- **The screw chosen for a joint no longer depends on how large the part is.** An M5 screw through a 20 mm beam into
  another's end is an M5x30. On a beam 300 or 500 mm long the same rounding read 20.002 mm and chose an M5x35, and on
  one 200 or 400 mm long an M5x30. Look at your order list if a screw is chosen for you: a length may move by one step
  sold, and a figure such as a hole's size by 0.001 mm.
- `shaft.hoop` gives its stress, the strength and the wall in `values` when it passes too.

## 0.23.0: a mechanism's push to its limit rests on its surface stress, and one over it is warned of; a part is judged and weighed in its own material

### Fixed

- **`cad optimise` prints a lower push for most mechanisms with a stress or strain limit.** "It reaches the limit at ...
  N of push" and the output's travel then rest on the larger of the peak at the cells' centres and the peak at the
  surface of the part as drawn. They rested on the centres alone, and could be several times what the part can take: up
  to 10.8 times on the inverters tried. Where the surface decides, the line says so. If you push a printed mechanism by
  the figure an earlier release printed, run `cad optimise` again and keep under the new one: the old one can break it
  (#996).
- A mechanism over its limit at its input force is warned of, with the figure, by how much, and the push it may be
  given. The command still ends with exit 0, as for a layout over its limit.
- A mechanism whose push is not joined to its output or to a support as drawn (stopped early, or its hinges still grey)
  is given no push, and a warning says what is not joined. It was given a push worked out from the grey design.

- A build kept for one material is not used for another: the material a design's fixings are drawn for is part of what
  a kept build is known by. Changing a part's `"material"` also packs its plate again.

### Added

- A warning when a mechanism with a limit is joined only where cells meet at a corner, a hinge of no width, or when the
  outline drawn from it comes apart. It is given whether the mechanism keeps to its limit or not. Most mechanisms on
  coarse cells are so: give yours a smaller cell, and do not trust the push for a part drawn in pieces.
- In `--json`, for a mechanism: `stress.within`, `stress.drawn.travel`, `stress.drawn.apart`, `stress.drawn.corners` and
  `stress.drawn.outline`.

- `cad list` lists each plastic apart, with its own grams (`totals.materials` in `--json`), minutes and price, and a
  part of a metal under "Not printed" (`unprinted`): weighed at its own density and counted in the machine's grams,
  with no print time, no price and no place on a plate. `cad kit` names such a part under "Made another way".
- `object.material` warns of a part whose `"material"` is a name the kit cannot read. The part is judged as the
  project's plastic and weighed at 1.25 g/cm³, and the finding, the list and `mass.parts` say so. At info it says what
  a name was read as where that is not plain: `"PETG-CF"`, read as `petg`; `"plastic"`, which is the project's; and a
  metal, whose part is still drawn and checked as a print, its holes with the printer's hole compensation.

### Changed

- In `--json`, a mechanism's `stress.force` and `stress.travel` are null when it is given no push. They were always
  numbers, so a program that reads them must take a null.
- `docs/optimised-parts.md` has an entry on a mechanism's strength, and the notes from `cad agents optimise` and the
  problem schema's text for `stress` say which reading the push rests on.

- **A part that names its own `"material"` is judged and weighed in it, not in the project's plastic.** So a part
  that passed may now fail: a snap pin drawn in a PLA part of a PETG project is held to the 3.2% strain PLA takes, no
  longer to PETG's 4.13%. A part that names none is judged in the project's plastic, as before. The rule holds for
  what `v.fixings` draws in the part, its snap pins, the holes a fit's pins bear on, the thread a printed bolt goes in (by
  its load and by its torque), a motor's mount and its heat, a hub on a shaft, a joint's printed clips, how far a
  link bends, a gripper's leaves, every weight (so the loads on motors, joints, belts and frames), the minutes, the
  price and the plates.
- The name is read one way everywhere, whole and then word by word: `"PLA Tough"` is `pla` and `"aluminium 6061"` is
  `al6061`, and `"PA-CF"` is `pa_cf`.
- A metal named by its class alone (`aluminium`, `steel`) is weighed as al6061 or s275, and the output says so. No
  strength is taken for it, so a check that needs one says at info that the part is not judged, and asks for the alloy.
- An annular snap joint drawn in a metal part is refused (`fixings.kind`): it was sized for PLA.
- `motor.heat` says at info where the mount's plastic has no softening point in its rule set (TPU), so its heat is not
  checked.
- A printed beam is weighed and plated in the plastic it is judged in, where its item names none.
- The motor checks read the workspace's own copy of a material's rule set before the kit's.

### Printed sizes that moved

- None: every part is drawn as it was. `cad optimise` works each optimisation out once more, as after any change to the
  solver's code.

- None in the kit's examples and templates. In a project whose plastic is not PLA, or a part that names another
  plastic, an annular snap joint drawn with `v.fixings` (`annularBead`, `annularGroove`) is now sized for that plastic,
  where it was sized for PLA: a 40 mm lid's bead stands off 0.391 mm in PETG, where it stood off 0.348 mm. Give the
  call `material: 'pla'` to keep the old size.
- A pilot or an insert's hole drawn with `v.fixings`, in a part that names a plastic of its own, now takes the printer's
  figure measured for that plastic, where the workspace has one (`x1c.pilot_m3_petg`). It took the figure for the
  project's. Give the call `material: 'pla'` to keep the old size.

## 0.22.0: designs may import more of the kit; frame.tip warns on a brief push; a robust mechanism is given 700 steps

### Added

- A sandboxed design may import more of the kit: eight packages that use none of Node's own modules. Beside JSCAD,
  shapes, flexures, gears, motors, frames and fixings, it may now import `@rulecad/fea`, `@rulecad/topopt`,
  `@rulecad/robots`, `@rulecad/printcheck`, `@rulecad/fit`, `@rulecad/variables`, `@rulecad/keyboard-layout` and
  `@rulecad/versions`. A design that imported one of these was refused with `designs can't import`, and the only way
  to use one was to turn the sandbox off. The list is in one place, `lib/sandbox-allowed.mjs`, and a test walks
  everything each name on it imports: it fails if any of it reaches one of Node's modules, the network, an import made
  as it runs or a package from outside the kit, and if a module of the kit that passes is neither on the list nor left
  out with its reason. No printed size moves.

### Changed

- One of the kit's packages is imported by its own name or by a subpath it offers (`@rulecad/fea/frame`,
  `@rulecad/gears/diagram`). A subpath that needs Node or starts a thread stays refused: `@rulecad/fea/threads`, and
  the `/worker` subpath of fea, fit, printcheck and topopt. So does any other name inside one of these packages, which
  Node itself refused before with its own error (`ERR_PACKAGE_PATH_NOT_EXPORTED`) unless the project kept a copy of
  the package that offered it; the refusal is now cad's, `design.sandbox`, and names what the package may be imported
  by.
- A package from outside the kit is still refused, and no setting allows one. `@rulecad/cad`, `@rulecad/pcb`,
  `@rulecad/rules`, `@rulecad/model-link` and `@rulecad/smooth` are left out too, and the refusal says why for each.
- A kept build is keyed by the code of every package of the kit a design may import, where it was keyed by seven of
  them. So every kept build is made again once after this upgrade, and again when one of those packages changes. No
  printed size moves.

- `cad check`: `frame.tip` gives a warning, not a failure, where a frame standing free tips only while a brief push
  acts: a belt's push, or a motor's reaction, while it accelerates (issue #646). Such a push may only rock the frame
  on its feet. The warning names the push and says what holds the frame once it is over. A warning does not stop
  `cad check` passing, so a machine that failed on a brief push alone now passes with a warning.
- `frame.rack` gives both pushes that tip the frame, in its words and in `--json`: `values.tips` while a brief push
  acts, and `values.lastingTips` under the loads that last. Its `values.tips` can be lower than before, down to 0,
  where a brief push steadied the frame against another push.
- A frame its weights tip still fails, and so does one a load said on a joint in `"loads"` tips: that load gives no
  time and cannot be marked brief, so it is taken to last.
- **A design can newly fail.** The loads that last are now read by themselves too. A frame they tip once a brief push
  is over fails, even where that push steadied it in every case solved. That is why this is a minor.
- A frame that one brief push tips and another steadied in every case solved used to pass in silence. It now gets the
  warning: nothing says the two act at one time.
- `docs/frame-checks.md` and the agent notes on frames say how `frame.tip` reads a brief push.

Upgrading: a frame standing free that stood only because a brief push steadied it against a load that lasts may now
fail `frame.tip`, and one that a second brief push steadied may now be warned. Widen its base, carry the weight lower,
or bolt it down and say so with `"frame": { "supports" }`. A frame with no belt and no motor on a joint gives every
finding as before. No printed size moves.

- With `@rulecad/topopt`'s change of the same name, `cad optimise` gives a mechanism with `"robust": true` up to 700
  steps where its problem gives no `"steps"`; it gave 300, and a solid 500. The line it prints before it starts says so
  ("up to 700 steps"), and expects more time to match. A run that settles stops as soon as it did before. One that never
  settles, most often under a stress or strain limit or with a filter of two cells or more, runs all 700, and takes more
  than twice as long as it did (a solid, nearly half as long again). Every other problem is given the steps it was. To
  have a run as it was, give the problem `"steps": 300` (`500` for a solid) (#651).
- The problem schema's text for `steps` names each default (300 for a flat part, 500 for a solid, 700 for a mechanism
  with `robust`, 1000 for the lightest layout under a stress limit), where it named 300 alone, and
  `docs/optimised-parts.md` says what a robust mechanism is given.

### Fixed

- A sandboxed design that changed functions it shares with the check of its imports (such as `Array.prototype.find`)
  could be handed `manifold-3d`, a package from outside the list that reads files. The sandbox now also checks the file
  each import leads to, with nothing a design can change, so such a design is refused. This was so on Node 22.15 and
  above, where the check runs in the design's own thread.

### Printed sizes that moved

- None in the examples or templates: none of them has a robust mechanism.
- A part drawn from a robust mechanism of your own whose problem gives no `"steps"` changes shape when it is next
  optimised, if its run used to run out of steps (`cad optimise` printed "stopped before it settled"): it now goes on
  until it settles, or to 700 steps. Check its travel and its peak stress before printing it again: a run that never
  settles can come out worse at 700 steps than at 300, and past its limit (topopt's note has figures). A run that
  settled comes out the same.

## 0.21.0: an unknown bought part is told the few nearest names; cad's core loads in a browser, reading its files through the host, and Node's host is a module of its own; cad check ends with a tally, says its failures again at the end, takes --fails, and says where each overlap is; --json answers with data on every command that has data, and is refused on the rest; small slips at the command line end in the right result or one plain line; cad stops with a plain message when git, gh or a syntax check it starts does not finish; the workspace is an object a program opens, so one process can hold two, and the library prints nothing; the machine description holds numbers, and drawings with mm lengths plot at their size; a castor's bolts are checked as every other screw is; builds keyed by the rule sets as modules; compare, match, import-kle, kit and animate refuse a slip on the command line, or say what they did; a printed beam is not failed after creep on a push that lasts a moment; the reference split into topic pages; pictures in the README, tutorial and worked examples; every export described; homepage on the docs site; cad order's fastening sentence is shared with the model page; fewer slow finite-element checks, and fewer notes that say so; frame sizing's figures are those of the frame as written; a beam's holes can say they are meant to cross; kit rule sets loaded before a design runs; a gear mesh takes the addendum its tip check advises; a padded STL is read; assembly expressions read names with hyphens; cad plates never takes an object's name for a plate, and a filament's AMS slot is held to 1 to 16; cad's own tests give Chrome longer to make a preview; what print.pieces means, now that breakaway supports are left out of it; printer.<rule> is shown with the printer's name; a refusal from the kit's hardware packages keeps its code; cad remove sees every reader of a variable; a written stability policy; model-link's transform sums from their subpath; fasten.access says when a key's reach is a near key's, and cad's own figures are in degC and deg; cad check says how many of a design's variables are bare numbers

### Fixed

- An assembly item whose `"bought"` names no bought part is refused with the name it most likely meant and at most
  four others close to it (`no bought part "bering-608" (did you mean "bearing-608"?); others close to it:
  bearing-625, bearing-6800`), and with where to look for the rest (`cad rules find <word>`). Before, the refusal
  listed every bought part of the kit, over 250 names in one line. The same names are refused as before: only the
  words change. No printed size moves.

- An option whose value may be left out (`--sweep`, `--watch`, `--nut`, `--assembly`) no longer takes the design's
  name as its value: `cad check --sweep home/lidded-box` runs the check, where it printed a usage line.
- An option's value may be joined to it by an `=`, for every option that takes one: `--bump=minor` is `--bump minor`.
  It was refused as an unknown option. A flag given a value that way (`--json=yes`) is refused by name.
- `cad remove` keeps the key after the one it takes out when the file spells that key with an escape, or when the
  key's value is its own name. Before, that key was lost too, or the file was left broken.
- On Windows a design can be named by its file's full path (`C:\work\projects\home\objects\box.json`), and a path may
  be written with `/`. The drive's colon was read as the start of a variant's name.
- A design named by its file's full path is found when that path spells the workspace's folder another way than the
  command was given it, as with a short name on Windows (`C:\Users\RUNNER~1` for `C:\Users\runneradmin`). It was
  refused as outside the workspace. A design file out of its place is now also said by its place in the workspace,
  however the folder was spelt. The folder is known by the number the disc gives it, read in full, and by the full
  name the system gives it, both: a design in a folder elsewhere that the disc numbers like the workspace's is still
  refused as outside the workspace.
- `cad add pose` with a joint that has no value (`cad add pose bench/rig --name open j9`) says which word is not
  `joint=value`. It ended in an error of Node's.
- `cad release <project>` reads a `project.json` with no `"objects"` list as a project with no objects. It ended in
  "objects is not iterable".
- A reader that leaves before cad has printed its answer (`cad measured --export | head -2`) no longer ends the
  command in a stack trace: it goes on to its end without printing.

- A command no longer waits for ever, saying nothing, when git or `gh` is held up by a slow or broken network or waits
  for a password. Past its time limit the program is stopped and cad says which program it was and what cad was
  doing, in one sentence (`program.stalled`). A release whose push stalls stays made and tagged, and says it was not
  pushed.
- A design's syntax error is still reported, without its line, when the check that finds the line does not finish.

- A workspace in memory (`useHost(memoryHost(files))`) is now the workspace without `CAD_WORKSPACE` naming its root:
  before, cad found its workspace once, from the current folder, as it was first loaded, and the memory host's own
  `cad.config.json` and files were ignored.
- A memory host's test of what lies inside it compares whole folder names: one at `/rulecad-memory` read and wrote the
  files of `/rulecad-memory2` as its own. A root given with a trailing slash is the same folder, and on macOS and
  Windows a path that differs from it only in its capitals is looked up in memory, never read from the disc.
- A board built in one workspace while another open in the same process built one too could read and write its
  routes in the other's `.cache/routes`: the board engine keeps one route store for the process, and it was the
  folder of whichever workspace loaded the engine last. The store now reads the workspace each lookup runs in.
- A path into the workspace spelt another way was taken for a file outside it and read without looking at its links,
  so a link in `rules/` to a file elsewhere was read through it: in other capitals on macOS and Windows
  (`Designs/rules/x.json` for `designs/rules/x.json`), with an accented letter written as a letter and a mark on macOS
  (as a path copied from the Finder often is), or through a link elsewhere to the workspace's folder. Each is now
  looked at as the workspace's own, found by the folder on the disc rather than by its name, and the link refused. A
  memory host takes its root with its accents spelt otherwise for its own as well.
- Two workspaces open in one process at the same folder (two in memory are both at `/rulecad-memory` unless given
  another) could stop each other's builds: a design that reads another's numbers was refused as a loop when the other
  workspace was building that design at the time.
- The note that Node below 25 keeps designs off the network by rulecad alone was given to the first workspace of a
  process only; each workspace that runs a design in the sandbox is now told.
- The library no longer prints: the notes it printed on stderr (the rule set copied, an optimisation begun, Manifold
  not installed, a cache key or size it could not use, a network warning, a board's fab zip left out of a link) are
  notes, which the `cad` command prints as before.

- `cad machine` writes the task's `sheet`, `region` and `volume` as numbers. Before, a figure the
  assembly gives as an expression was copied as written: the drawing arm's sheet stood at
  `["arm.near + arm.sheet_h / 2", 0, 0]`, and is now at `[144, 0, 0]`.
- `cad machine` writes the pen servo's angles (`pen`) as numbers too: an expression there reached the lines that `send.mjs`
  sends to the board.
- `cad plot` draws a shape's length in mm, cm or in at that size, takes a percentage of the right side of the page, leaves
  out shapes hidden by `visibility`, and says its tolerance to three figures (from @rulecad/robots).

Upgrading: a program that worked out the expressions in `<name>.machine.json` itself now finds numbers. A drawing with
units or percentages inside its shapes plots at a different size. No printed size moves.

- `cad compare --set` names its picture for the setting (`box-wide-vs-deep-h=30.png`), says it in the picture's title,
  and gives it as `set` in the `--json` answer. Both sides are built with the setting, as before. Before, the picture
  took the name of the comparison without the setting and replaced it.
- `cad kit`, `cad plates`, `cad order`, `cad list`, `cad beams`, `cad frame`, `cad machine` and `cad plot` given an
  object say that it is an object and that they take an assembly. Before, they said there was nothing of that name.
- `cad animate <project>/<object> --progress` says what it is doing on stderr while the mechanism is built, which can
  take minutes. Before, `--progress` was taken and nothing was shown.

- The sag after creep of a printed beam (`frame.deflection`), and of a beam tried printed (`beam.printable`), is worked
  out under the loads that last: the weights, and a load `"loads"` says on a joint. A belt's push or a motor's reaction
  while it accelerates, and in `beam.printable` a motor stalled against its stop, last a moment, yet were taken as held
  for months, so a beam could fail on them (issue #646). They still count in the sag at once, the stress and the
  buckling. The findings say what is left out.

Upgrading: a printed beam a belt or motor pushes may pass where it failed, or give a smaller `values.creep` or
`values.creepSag`; no design newly fails. No figure of the examples moves, and no printed size does.

- The modules cad offers under its own paths (`@rulecad/cad/workspace`, `/rules`, `/design`, `/layout`, `/assembly`,
  `/versions`, `/links`, `/edit`, `/optimise`, `/threemf` and the rest) give each of their exports a first sentence
  that says what it is: 47 had none. Every export now has a sentence of its own on the package's new reference page on
  the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).
- `codes`, its finding codes, says what it holds in its JSDoc.

Upgrading: nothing to change; no printed size moves and no finding changes.

- The finite-element checks of a printed clip, a link and a motor's mount are quick on a part whose count of cells
  halves only once or twice, such as 50 × 26 × 26 (`@rulecad/fea`), so the note `fea.slow` is no longer given for it. A
  part so long and thin, with so many cells, that it is still slow keeps the note, which now says that larger cells are
  quicker.

Upgrading: nothing to change. No check passes or fails differently, and no printed size moves.

- The masses, margins and sags `cad frame --size` prints are those `cad check` gives once the profiles are written in
  (issue #647). It tried profiles on the lines as drawn and printed those figures, a few per cent out where a beam
  between thinner or deeper posts is written longer or shorter: a box drawn in 3030 and sized to 2020 sagged 0.0517 mm
  as written, where its sizing came to 0.0484 mm. Where a margin differs from the one tried by over 1 %, it says both.
- Sizing no longer chooses a blind join whose button head is too tall for the room under the slot's lips, which
  `--write` then refused.
- The hint to use `--write` appears only where it would change a beam and the design written would pass `cad check`;
  where it would not, `--size` says why.
- `--write` can write MISUMI's 3030 into a frame drawn in another profile: it made a join of each of the four corner
  holes in the 3030's end, which take no screw, and refused the design.

Upgrading: sizing passes over some profiles it chose before (an M6 button head, 3.3 mm high, does not fit MISUMI's 2020
slot), so where a list holds nothing else that fits, `frame.size` now fails, naming the join. `--write` writes nothing
where the frame as written breaks a limit of `frame.size` that it met as tried. No design changes until you write one,
and no printed size moves.

- `cad measure` reads a binary STL with a few bytes of padding after its last triangle (under 50), as the model page
  does (#547); it said "not an STL: no triangles found".

Upgrading: nothing to change. Files read before are read the same, and no printed size moves.

- An assembly's expressions (positions, joints, fits, loads, poses, a task and a gait) read a rule set whose name has a
  hyphen or starts with a digit (`pla-prusament.density`, `28byj48.shaft_diameter`), and an item whose id has a hyphen
  (`far-post.h`, a repeat's `key-0-1.lift`), as a design's own variables read such a rule set. Before, the hyphen was
  read as a minus, and the check stopped with a message that did not say why. An object's anchors and analysis, an
  optimisation problem's figures and the edits (`cad set`, `cad add`) read them the same way (issue #867).
- A joint's error (`errors`) that reads `28byj48.<rule>` is of that rule's kind in the task's error report, rather than
  always an estimate.

Upgrading: nothing to change. An expression that worked before gives the same figure, and no printed size moves.

- `cad plates` (and `cad kit`, which lays out the plates) never names a plate as an object of the project is named.
  A plate is `<assembly>-<filament>-<n>`: where an object has that name, the next free number is taken, and a plate
  written before the object took its name is packed again under a free name, its old file removed, whether or not a
  part on it changed. Before, the plate was written beside the object, and every command given the name then refused
  it (`name.clash`).

- `cad remove <project>/<object> <variable>` is refused, naming each place, while an assembly's expression reads the
  variable (`<item>.<variable>` in a position, a fit, a load, an item's `from`, a task or a gait), a pose reads or sets
  it, or another object that has this one in its `uses` reads it, in its variables, variants, anchors or analysis or in
  its `.js` (issue #866). The object's own anchors and analysis, and an item that gives each copy of a repeat the
  variable (`repeat.each`, `per`, `rows`, `width`), hold it too. Before, only the object's variables, variants and shape
  and the items whose `set` names the variable were looked at: the edit went through and the next `cad check` failed.
  An item or a `uses` that names a release (`tray@0.1.0`) has that release's variables, so it holds nothing back, nor
  does its `set`, which did before.

Upgrading: nothing to change. A removal that is now refused is one that would have broken the design it names. No
printed size moves.

- `fasten.access` says when the `hexkey` rule set lists no key of a screw's size. The check takes a key's width and
  long arm from that set, which holds 1.5 to 12 mm: for a 1.3 mm key (an M2 countersunk screw's) or any inch key it
  used the long arm of the next size up and a width worked out from the key's flats, and the finding read as if those
  were the key's own. The finding now ends "The hexkey rule set lists no 1.3 mm key, so its reach is taken as the
  1.5 mm key's long arm and its width is worked out from its flats: near figures, not that key's own", and its
  `values` have `reach_key`, that size. The verdict and the figures are as before: where the room over a head is
  tight, measure the key.
- `cad check` knows `degC`, the rule sets' spelling of a temperature: a variable of a design in it was warned of ("not a
  unit cad knows (did you mean "deg"?)").

### Added

- cad's core (`host`, `workspace`, `design`, `schema`, `edit`, `explain` and `links`) loads in a browser: a bundler
  that builds for the browser (esbuild's `platform: 'browser'`, Vite, webpack) takes the stand-ins in `lib/web/` for
  Node's own modules through the package's `"imports"`, so nothing of Node's is pulled in. A page opens a workspace in
  memory (`openWorkspace(root, memoryHost(files))`), checks it, edits it, builds a design it trusts
  (`{ trusted: true }`) and says why a value is what it is. What needs Node (the sandbox, the board engine, the FE
  solver's threads, zip files) says so with the code `browser.needs-node` rather than running. How: "cad's core in a
  browser" in docs/running-designs.md.
- `@rulecad/cad/host-node` exports `nodeHost`, the host that reads the disc and runs designs in the sandbox. A host
  now says where the kit's files are (`kitFile`), and where a package is installed (`resolveFrom`, `lookupPaths`):
  cad's own schemas, templates, rule sets and sources are read through it, not straight from the disc.
- The published package carries `build-digest.json`, the fingerprint of the kit's sources that a build's cache key is
  made from, worked out when the package is packed: an installed cad reads it rather than every source of the kit at
  its first build, and a browser, which has no sources to read, uses it the same way. It is used only where it names
  the versions of the kit installed alongside; anywhere else (a checkout, a kit upgraded one package at a time) the
  fingerprint is worked out from the sources as before.

- `cad check` ends with a tally of its findings, such as `178 pass, 98 notes, 1 warning, 3 fail`; a level with none
  is left out, so a check with nothing failing has no "fail" in it (`11 pass`). A check longer than
  twenty lines (an assembly's often runs to hundreds) says its warnings and failures again, together, just before the
  tally, so none is lost among the passes. Every command that prints a check's findings ends with the tally.
- `cad check --fails` prints only the warnings, the failures and the tally. With `--json` it gives only those
  findings.
- A `--json` answer whose findings are a check's has `tally`, `{ pass, info, warn, fail }`, which counts every
  finding, also with `--fails` (`schemas/check-output.schema.json`).
- An overlap says where it is: `a.body and b.body overlap by 400 mm³, centred at [7.5, 6, 5] in a space 5 × 8 × 10 mm`.
  Each pair in the finding's `refs.overlaps` has its `box` (`{ lo, hi }`, mm) and `centre`, and the finding's `at` and
  `box` are those of the largest overlap. The box is taken from the solid the two share (Manifold's, or JSCAD's where
  Manifold can't read a part).
- Did-you-mean for a rule set (`no rule set "headphone" (rules/headphone.json): did you mean "headphones"?`, in a
  design's `uses` and in an assembly's expressions) and for a design (`no design at projects/home/objects/blok.{js,json}:
  did you mean "block"?`).
- Where the raw numbers in a design's code list a polyhedron's faces, the finding says so, and says to keep the faces in
  a `.json` file the design imports (`refs.faces`: those lines).

- `--json` on `cad status`, `cad release` (and `--dry-run`), `cad diff`, `cad link`, `cad show`, `cad printed`,
  `cad trust`, `cad agents`, `cad measure` (and `--profile`), `cad match`, `cad compare`, `cad coupons`,
  `cad rules draft` and `cad preview` (of an object, an assembly or a board) answers with data: the same
  `{ "format", "command", "subject", "kind", ... }` as the other answers, with what each command found or wrote
  beside it (`projects`, `releases`, the links, the files). The README's "What `--json` answers" lists every command
  and what it gives, and `schemas/check-output.schema.json` takes an answer with data and no findings.
- `cad measured <project>/<assembly> --table --json` answers in the same shape, and names the printer's rule set by its
  own name (`"printer": "x1c"`) beside its rows.
- `cad help` says which commands take `--json`, and `cad help <command>` says when one answers only in words.

- `openWorkspace(root, host)` (`@rulecad/cad/workspace`) opens a workspace: `{ root, host, config, configError,
  ruleDirs, paths, printerOf, notes }`. `locate`, `build`, `resolve`, `checkObject`, `checkAssembly` and
  `buildAssembly` take `{ workspace }`, and `withWorkspace(w, fn)` runs any other call in one. Two workspaces open in
  one process each read their own `cad.config.json`, rule sets and files through their own host, and keep their
  builds in their own `.cache/` (the README's "A workspace in a program").
- A build's result carries `notes` where it had anything to say (a kit's rule set copied into `rules/`, an
  optimisation begun), and the workspace keeps them all in `notes`.

- A generated frame on castors has each castor's top plate as an item under its castor plate (`foot-z1-castor`) and a
  `fasten` of its four bolts, so `cad check` gives `fasten.length`, `fasten.stack`, `fasten.access` and the rest for each
  castor bolt, and one too short for its nut fails. Before, nothing checked them: they were only listed.
- A `castor-plate` fitting takes `"part": "castor"`, the bought castor's top plate (from the `holes`, `thread` and `top`
  the plate is given), and its anchors `c1` to `c4` are its bolts', to write the same fasten by hand. The castor is a
  stand-in as wide as the printed plate, with no wheel; it is never printed.

- `cad frame --size` prints the sags nearest their limits, and names each profile of the list it turned down for its
  joins, with why, whether or not a design meets every limit; so does the `frame.size` finding. With `--json`: `sags`,
  `turnedDown`, `asWritten` where a beam would change, and `unwritten`, why `--write` would write nothing then.

- An `access`, `drill` or `counterbore` operation on a beam takes `"cross": true` in an assembly file: the hole is meant
  to cross one drilled from another face, which says so too.

- A joint's `"mesh"` takes `"addendum"`, one figure for each gear in modules ([the driver's, this one's], 1 where left
  out): how far its teeth stand out past the pitch circle. `mesh.tipClearance` tells a profile-shifted pair short of room
  under its tips to be drawn with a smaller addendum, and until now the assembly had nowhere to say it had been, so the
  finding stayed. Draw each gear with the figure advised (`addendum` in `v.gears.spur`) and give the mesh the pair. It is
  for spur gears, a ring and its pinion, and a rack; a figure a gear does not take (outside 0.5 to 1.5) is refused,
  naming the joint, and so is an addendum on a worm or a bevel.

Upgrading: nothing to change. A mesh without `"addendum"` is checked as before, and no printed size moves.

- `cad check` of a design prints one more note: how many of its variables are bare numbers, typed into the design, out
  of all of them, such as `26 of 37 variables are bare numbers`. A sum of numbers alone (`1 / 3`) is counted too. A
  variable worked out from a rule set or from other variables is not, nor is a number that gives its own `source`. The
  finding is `vars.literal`, always a note (`info`), never a warning or a failure, with `values: { literal, total }`.
  A figure two designs share belongs in a rule set, with its kind and source; the notes for AI agents (`AGENTS.md`)
  now say so.

Upgrading: a program that counts a check's notes sees one more for each design with variables. No printed size moves.

### Changed

- A host given in part to `useHost` or `openWorkspace`, or as a memory host's `outside`, still takes what it leaves out
  from Node's host, but no longer Node's ways to run, load or hash a design from the disc (`runDesign`,
  `runMemoryDesign`, `loadModule`, `importsOf`, `hashFile`) or Node's name, unless it reads files as Node's host does.
  Before, a host that held its own files (an editor's) ran designs through Node's sandbox, which read the design's file
  on the disc, not the text the host held; it now runs a design only when the caller trusts it
  (`{ trusted: true }`), as a workspace in memory does, and is refused (`workspace.untrusted`) otherwise.
- Every host but a workspace in memory (`memoryHost`'s own) is held to the guard against links out of the workspace,
  whatever it is named: a file of the workspace that is a link to a file elsewhere is refused (`workspace.outside`),
  not read. Before, only a host named `node` was, so a host given in part that read the disc through a function of its
  own read such a link as the workspace's own.
- A file a build hashes that is past the size it may be is refused by its size before it is read, on any host that
  can say a file's size: a host given in part, which hashes with Node's `readBytes`, took the whole file into memory
  first.
- `memoryHost(files, { root, outside, modules })` takes the host its reads outside the workspace go to (`outside`,
  Node's unless given) and where a design's `@jscad/modeling` and `@rulecad/shapes` imports lead (`modules`). It runs
  designs in the sandbox only where that host can.

Upgrading: nothing to change where only the `cad` command is used: it says and does what it did. A program
that gives cad a host of its own: see the entries above. No check passes or fails differently, and no printed size
moves.

- **A surface with holes in it now fails `cad check`** (`print.closed`, fail: edges with nothing on their other side).
  It was a warning: a slicer may patch the holes, but it guesses at the shape to do so. `cad release` is refused on it
  in the same way, and `cad plates` (and `cad kit`) fail it in each bed's check. `@rulecad/printcheck` on its own still warns of it, as does the viewer.
- The overlaps kept in `.cache/overlaps.json` are kept with their box, under new keys: the first assembly check after
  the update measures each pair that touches again (minutes, for a machine), and later checks read them as before.
- `cad export --open`, where the 3MF can't be opened (no Bambu Studio on a Mac, nothing for .3mf files elsewhere), says
  in plain words that the file is written, where, and to open it in the slicer you use, beside what the system said.
  Before, it gave the system's message alone.
- `cad optimise --watch`: once the run is over and the live view is showing its end, the page's button reads "Close the
  view", and it (or a POST to /stop) ends the view, and the command, at once. Before, the view went on for its ten
  minutes whatever was asked.

Upgrading: no design of the kit's own fails that passed before (the templates, the coupons and the examples, whose
nightly list, `examples/expected-findings.json`, holds no surface with holes); a design of yours with an open surface
now fails its check: close the surface (a polyhedron needs every face listed; solids that only touch need to overlap a
little before a union). A program that read the text of `cad check` line by line sees the tally at the end and, after
a long check, its warnings and failures twice. No printed size moves.

- `cad import-kle`, `cad clone`, `cad rules draw`, `cad animate` and `cad help` refuse `--json`
  (`option.not-taken`, the refusal itself as data): they answer only in words (what they wrote, a drawing, a page to
  play, the help text). Before, each took `--json` and printed words with exit 0.
- `cad set <project>/<object> --json` answers as every other edit does: `file` is the object's path in the workspace
  (`projects/home/objects/box.json`, not the whole path on the computer), and `changes` (`[{ "op", "path", "before",
  "after" }]`) and `findings` are given; `changed`, the names it set, stays beside them for this release. In words, it
  now says the check it was held to (`✓ matches the object schema`) after its line, as the other edits do.
- `cad diff --json` gives the release the changes need as `bump`, since `kind` is what sort of thing the subject is.
- A refusal of an option the command does not take names the command (`"command": "animate"`), where it gave null.

Upgrading: a script that passed `--json` to `cad import-kle`, `cad clone`, `cad rules draw`, `cad animate` or
`cad help` leaves it out (they now exit 1 with it); one that read words from the commands above with `--json` reads
JSON; one that read `file` from an object's `cad set --json` reads a path from the workspace's folder. No check passes
or fails differently, and no printed size moves.

- A design's name with a third part is refused (`cad new home/a/b`, `cad check home/box/extra`). Before, the last
  part was dropped without a word and the command went on with `home/a`. A path to a design's own file
  (`projects/home/objects/box.json`) is read as before.
- A variant whose name holds a slash, a backslash or two dots together is refused. Its name goes into the names of the
  files cad writes, so `cad export "home/tag:../../../up"` wrote `exports/up.3mf`. Rename such a variant in the
  object's `"variants"`. The same holds for a problem's variant, and for the variants `cad compare` is given, which
  could write a picture outside `.preview/`.
- `cad set`, `cad add` and `cad remove` refuse to change a key that its file writes twice in one object
  (`edit.twice`), or a key inside an object that is itself written twice. Only the last of them is read, and the edit changed the first, so the file read as before. Remove
  all but one by hand, then make the edit again.
- `cad why --depth 0` gives the value alone, and a depth that is no whole number (`--depth abc`) is refused. Both
  printed the whole tree before.
- A project's `filaments.<name>.slot` must be a whole number from 1 to 16, as an AMS slot is. `cad set` refuses any
  other, and `cad export` and `cad link` refuse one written by hand, saying where it is. Before, a 0 was passed over
  and the rest were refused only on export, without a word of where they were written.

Upgrading: rename a variant whose name holds a slash, a backslash or `..`, give a design's name as two parts, and
keep a filament's slot between 1 and 16.
Nothing else needs changing. No printed size moves.

- Every git command cad starts is run with `GIT_TERMINAL_PROMPT=0`, so git with no saved sign-in for a server fails at
  once and says so. Before, `cad release --push` could wait at a prompt for a name and password, which nobody sees
  when a program runs cad. A `--push` that cannot sign in now ends with the release made and tagged, and a line saying
  it was not pushed. To have git ask at the terminal as before, set `GIT_TERMINAL_PROMPT=1` yourself: cad keeps your
  setting.
- The programs cad starts have a time limit: one minute for git reading a workspace, five minutes for `git push`, for
  `gh` making a short link's Gist and for a release's commit and tag (their hooks and signing), ten seconds for Node
  finding the line of a design's syntax error. `CAD_PROGRAM_SECONDS` sets one limit for all of them, in seconds
  (`0` for no limit: a very slow network, a pre-commit hook that runs for minutes). The file browser of `--open` has
  no limit.

Upgrading: nothing to change unless a release of yours relies on git asking for a password at the terminal, or on a
hook that runs for more than five minutes (see above for both). No printed size moves.

- `cad list` counts a castor's bolts, nuts and washers under the fasten that places them, not again as the plate's
  hardware, wherever the fasten says they are and in a component too. The counts are the same. `cad order` has a step for each castor.

Upgrading: a frame written out earlier with `cad frame --expand` keeps its castor plates as they were, their bolts listed
and not checked; add the castor and its fasten (docs/frames.md) to have them checked. An assembly on a generated castor
frame that has an item of its own named `foot-z1-castor`, or the like, has to rename it. No printed size moves.

- fixings, frames and motors now import their rule sets as the modules @rulecad/rules publishes beside the `.json`
  files (`m3.mjs`), so that they load from CDNs. A kept build's key reads the figures of a set imported either way, so
  a corrected set in a new @rulecad/rules release still builds every design that uses it again.

Upgrading: nothing to change. Every design builds once more after the upgrade, as after any change to the helper
packages; no printed size moves.

- `cad match` refuses a `--tol` that is not a distance in mm above 0, naming what was given
  (`--tol takes a distance in mm, above 0, as --tol 0.2 (got "abc")`). Before, `--tol abc` and `--tol -1` ran, and
  failed a model that matched exactly ("tolerance NaN mm").
- `cad import-kle` refuses a project that is not there, naming the projects there are, and a layout with no keys in
  it. Before, `cad import-kle kle.json nope/tiny` wrote `projects/nope/layouts/tiny.json` into a folder with no
  `project.json`, which no other command reads, and an empty layout was imported as "0 rows, 0 keys". Make the project
  first (`cad new <project>` or `cad new <project>/<object>`).
- `cad animate` of a lamina mechanism that fails any of its own checks says each failure, before the files it wrote,
  and exits 1. Before, it exited 0 whatever the mechanism's checks found. The sequence is still drawn, as it shows
  what the mechanism does.

Upgrading: a script that runs `cad animate` on a mechanism whose checks fail now gets exit 1, with the failures on
stdout above the three files; a script that imports a keyboard layout into a project it has not made must make the
project first. No design's checks change, and no printed size moves.

- The README is now the command reference: a table of every command, what it is for and where to read more, then a
  short section on each part of a design. What an assembly can hold has topic pages of their own in `docs/`, shipped
  with the package: fits and placing, screws, pins and magnets, joints and poses, motors, gaits and drives, frames
  (beams and joins, the frame solved, a frame from a size, building it, guides), how designs run (the library, the
  engines, the sandbox, trust) and optimised parts. Each is linked from the README and built into a page of the docs
  site, under the cad page (#439).
- Links into the README's old long sections (`#screwed-joints-fasten`, `#beams`, `#sandbox`, `#optimised-parts` and
  the rest) still land on a section of that name, now a short one that points on to its page.
- Paragraphs over about 600 characters are broken into paragraphs or lists of one idea each.
- The tutorial ends on a new guide, "Your own part" (on the docs site, and `docs/guides/your-own-part.md` in the
  repository): shapes, a screw's hole from `v.fixings`, rounds, chamfers and a fit to another part, each step a file
  and a command, replayed by the tests as written.

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README opens on a picture of the spool winder from the worked examples, the tutorial on the hook it ends with, and
  each chapter of the worked examples (EXAMPLES.md) on its design, each as `cad preview` draws it. The pictures are
  linked by their address on GitHub, so npm's page shows them and the package itself carries none: its size is as it
  was. The repository's new gallery page (docs/guides/gallery.md) has a picture of each of the kit's own designs (#437).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/cad/) instead of its folder on GitHub (#441).
- The README's note on display targets no longer speaks of a smart mirror: a target is a second display, a slicer or
  anything of yours. The `mirror` name for `display` keeps working.

Upgrading: nothing to change; no printed size moves and no finding changes.

- The sentence `cad order` and a frame's build steps print for a fastening (its fit, screws, key and how tight) now
  comes from `@rulecad/model-link`'s `fastenerText`, the function the model page's build page writes with too, so a
  shared link says of a printed bolt what cad says (issue #589). cad's words are unchanged, and `lib/order.mjs` still
  gives `fastenerText`, the same function.

Upgrading: nothing to change. No check passes or fails differently, and no printed size moves.

- `cad check` fails a beam (`beam.op`) whose holes from two different faces meet inside it, as `@rulecad/frames` now
  does. A blind join's key hole says it may cross, so a generated frame's joins pass as before (#588).

Upgrading: where a beam's own `ops` drill two faces at one place, move one hole along the beam by what the finding
says, or give both `"cross": true`. No printed size moves.

- @rulecad/frames, @rulecad/fixings and @rulecad/motors now load their rule sets when asked. cad imports every set
  they read and hands it to them before any of its code or a design calls them (`lib/kit-sets.mjs`, made by
  `scripts/rule-index.mjs`), so designs and commands work as they did and need no load step. A design may call
  `v.frames.load` or `v.fixings.load`; a name the package's index does not hold is refused (`rules.unknown`).
- A kept build's key still holds the text of every kit rule set a helper package can load: it reads each package's
  index (`rule-index.mjs`) as well as its static imports, so a corrected set builds again whether or not a design
  loaded it.

Upgrading: nothing to change. No printed size moves.

- A filament's AMS slot (`filaments.<name>.slot` in `project.json`) is a whole number from 1 to 16, the slots a 3MF
  can name. `cad set <project> filaments.legend.slot=99` is refused (`should be at most 16 (got 99)`), and `cad check`
  of an object or an assembly fails, with code `schema`, in a project whose file holds a slot outside that range.
  Before, the schema said "1 to 16" in words only: `cad set` wrote slot 99 or 0 and `cad check` passed. `cad export` then
  refused a part in slot 99, and put one in slot 0 in the base filament's slot without a word.

Upgrading: a project whose `project.json` gives a filament a slot that is not a whole number from 1 to 16 now fails
`cad check`. Set the slot to the AMS slot the filament is in (`cad set <project> filaments.<name>.slot=2`; where
several are wrong, set them all in one command). No other design's check changes, and no printed size moves.

- How long cad waits for Chrome to make a preview, a minute, can be lengthened by cad's own tests
  (`RULECAD_TEST_CHROME_SECONDS`), which run on slow machines at times (#878). For everyone else the wait is as it was.

Upgrading: nothing to change. No finding, figure or printed size moves.

- The README's list of finding codes says that `print.pieces` leaves a part's built-in breakaway supports out of the
  pieces it counts, as `@rulecad/printcheck` now does: `cad check` no longer calls such a support a loose piece.

Upgrading: nothing to change. No printed size moves.

- `cad why`, `cad rules` and the model page's rules sheet show which printer a design's `printer.<rule>` stands for,
  `printer.line (x1c)`, and with `--json` each such rule says `printer: "x1c"` beside its name, which stays as the
  design writes it (issue #869). Before, they said only `printer`, so nothing told a maker which printer's figure was
  used. `cad measured --table` already lists such a rule by the printer's own set (`x1c.line`), and a test now holds it.
- The rules sheet of an assembly whose designs were made for different printers (one of them an earlier release) lists
  the rule once for each printer, where before it showed the first one's figure alone.

Upgrading: a script that reads the printed words of `cad why` or `cad rules` meets the printer's name in brackets after
`printer.<rule>`; the `--json` names are unchanged. No printed size moves.

- `cad check --json` and the other `--json` answers give what `@rulecad/fixings` or `@rulecad/frames` refused in an
  assembly (a screw, a profile, a join, a fitting, a panel, a guide, a magnet, a generated frame) under that package's
  code, such as `fixings.name` or `frames.fit`, where they gave `cad.refused`. The page of finding codes says what each
  means. The words are as they were. An edit refused because the assembly would no longer build is still `edit.build` or
  `frame.refused`.

Upgrading: a program that took `cad.refused` for one of these reads the new code instead. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG's sections for 0.7.79, 0.7.91, 0.7.93 and 0.7.95, versions never published to npm, are folded
  into the next version that was, with a line saying so.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- cad imports `mul`, `inv` and `turn` from `@rulecad/model-link/matrix`, their new place, rather than from model-link's
  main entry, which gives them for one more release only (#491).

Upgrading: nothing to change. No finding, figure or printed size moves.

- The working figures cad keeps for a warm frame (`FRAME_HEAT.built`, the air a frame is built in, and
  `FRAME_HEAT.margin`, how far under a plastic's softening point a printed part must stay) and for a motor's room
  (`MOTOR_CHECK.room`) give their unit as `degC`, as the rule sets write a temperature; they gave `°C`. Only the unit
  each figure carries is respelled: the figures are the same, and the words of a finding still say °C.
- Three working angles (`JOIN_CHECK.square`, `MOTOR_CHECK.screw_flank` and `PANEL_CHECK.latch_probe`) give their unit as
  `deg` in the same way; they gave `°`.

Upgrading: nothing to change, unless a program of yours compares these figures' units as text, or reads the whole
text of a `fasten.access` finding for a small or an inch key. No printed size moves.

### Removed

- `nodeHost` is no longer exported by `@rulecad/cad/host`: import it from `@rulecad/cad/host-node`. In Node,
  `defaultHost` (exported by `@rulecad/cad/host`) is the same host.

Upgrading: code that imported `nodeHost` from `@rulecad/cad/host` imports it from `@rulecad/cad/host-node`. The `cad`
command says and does what it did. No check passes or fails differently, and no printed size moves.

- `configError` is no longer exported by `@rulecad/cad/workspace`: read `workspace().configError` (or an opened
  workspace's). `VIEW` is no longer exported by `@rulecad/cad/links`: call `viewPage()`, which reads the workspace a
  call works in. `paths`, `config` and `RULE_DIRS` read whichever workspace a call runs in, the command's unless told
  otherwise, so code that imports them works as before; `WS` is still the command's workspace.

Upgrading: code that imported `configError` or `VIEW` reads `workspace().configError` or calls `viewPage()`. The `cad`
command says and does what it did. No check passes or fails differently, and no printed size moves.

## 0.20.0: AGENTS.md is a short core, with topic notes from cad agents <topic>; Status, releases and links are library calls, and the edits run on a workspace in memory; Joint types and item kinds each come from one table; --json answers have published schemas, a format version and one finding shape; Type declarations for every library subpath; Progress on long checks, lower memory on assemblies; Shipped showcase results and time estimates; The frame's structural check runs in @rulecad/frames; optimise.memory is listed among cad's finding codes; Finding codes listed with their meaning and fix; The README opens on a contents list; v.pcb.mountHole is bound as v.pcb.mount was; the libraries' new names; README examples are run by a test; cad status names the designs a project's project.json does not list

### Added

- `cad agents <topic>` writes a topic's notes for AI agents into the workspace's `agents/` folder and adds its
  include line to CLAUDE.md, once. The topics: assemblies, measure, flexures, enclosures, gears, boards, frames,
  machines and optimise; `cad agents --list` names them with what each is about. A note edited here is kept unless
  `--force`, as AGENTS.md is; an unknown topic is refused with the list (code `agents.unknown`).
- Two notes are new: enclosures (a case read from its board, `wallOpening` centred on what passes through, fitting
  the plug through a port; EXAMPLES chapter 6) and gears (a pair from module and teeth, the centre distance, racks
  and planetaries, how a mesh is checked; EXAMPLES chapters 8 and 9).
- `cad check` adds one note (`agents.topic`, level info) the first time a design uses a topic whose note a workspace
  with AGENTS.md lacks (a frame, a motor or a guide, gears, a board, an optimised part, a flexure, a case's opening),
  naming the `npx cad agents` command. Once a topic; a workspace with no AGENTS.md is told nothing.

- `@rulecad/cad/status`: `status(project?)` gives each project with its version and its objects, each with its last
  release and what has changed since (`{ workspace, projects: [{ project, version, objects: [{ name, last, kind,
  reasons }] }] }`); `since(d)` gives one object's; `diff(d, from, to?)` compares two releases, or one with the object
  as it is now; `projects()` lists the workspace's projects.
- `@rulecad/cad/releases`: `release(ref, options, { onPlan, onTagged })` releases an object, a project, or with
  `all` a project's every changed object and then the project, and gives each release as data (`{ tag, kind, from,
  reasons, objects?, tagged, pushed }`); `history(ref)` gives an object's releases (with the prints logged of each)
  and what is unreleased, or a project's releases.
- `@rulecad/cad/links`: `link(ref, options)` builds an object and gives its links (`{ view, stl, 3mf, src, size,
  title, version }`); `objectLink` and `assemblyLink` do the same for what is built already; `shortLink` makes a link
  short through the workspace's shorten target; `linkTarget` says whether `cad link` would; `keepLinks` keeps long
  links in `.cache/links/`.

These used to be worked out inside the `cad` command, mixed with what it printed. The command now calls them and
prints what they give, so a program (an editor, a web page) gets the same answers without starting the command.

- Every `--json` answer that carries findings (`cad check`, the edits, `cad export`, `cad plates`, `cad plot`,
  `cad beams --jigs`) and every refusal now starts `{ "format": "rulecad.check/1", "command", ... }`; an answer with
  findings also says its `subject` (what it is about) and `kind` (`object`, `board`, `assembly`, `problem` or
  `project`). The shapes are published as `schemas/check-output.schema.json` and `schemas/finding.schema.json`, and
  the README's "What `--json` answers" says the version rule: it goes up when a key is taken away or renamed.
- New refusal codes: `design.missing` (no design at the name given) and `cad.refused` (a refusal with no code of its
  own yet, in place of `error`).

- A project may carry its problems' optimisation results in `projects/<project>/results/<problem>.json`: the densities,
  kept by the problem as read and a declared solver version rather than by the code's text (so an edit to the solver
  that leaves its answers alone keeps them), and the shape drawn from them. Where the workspace keeps no result,
  `cad check`, `cad optimise` and every build read a shipped one that is for this very problem and this cad's solver
  version, and take it as made here, with no optimisation and no drawing; one that is for another problem or solver
  version, malformed, more than 8 MB, behind a link, or with a shape of more triangles than cad reads from a mesh
  file (two million) is passed over, the run says why, and it optimises as before. On a check, a problem whose grid is
  past the memory cap is not read from a shipped file either: it stops with `optimise.memory`, as it would without one.
  A problem with a stress or strain limit, or a mechanism, is never read from a shipped file nor written to one (its
  result holds a report the file does not keep). The examples' showcase (twist, tree, bin) ships its results, so a
  fresh copy needs no optimisation: twist and tree check in under 20 s on a laptop; bin still takes about three
  minutes, all of it in the sliced print checks of its 250 mm tall lattice, not the optimisation.
  `node scripts/shipped-results.mjs <project folder>` makes them again.
- Before an optimisation, `cad optimise` and `cad check` say what it will take: the grid's cells, the most steps, and
  the time and memory to expect.
- An optimisation a design's build needs is held to half the machine's memory (`CAD_OPTIMISE_MEMORY` megabytes sets
  another cap): on one thread where the threads would hold more, and past the cap it stops with `optimise.memory`,
  naming `cad optimise <project>/<problem>` to run it on its own first. A solid's analysis likewise runs on one thread
  where the threads would pass the cap.

Upgrading: nothing to do. Kept densities stay kept (their key does not move: nothing is optimised again), kept shapes
are drawn again once from them, as after any change to cad's optimiser, and no printed size moves. A build
that optimises on a machine short of memory may now stop with `optimise.memory` where it ran before: run
`cad optimise` for the problem it names, then check again.

- `@rulecad/cad/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.
- The README's Checks section lists what `cad check` checks, written from the registries, and says the bed is the
  workspace's printer's (`printer.bed`) rather than a fixed 256 mm. AGENTS.md points at the page of finding codes.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

- `cad status` names, on a line of its own under each project, the designs in its `objects/` folder that its
  `project.json` does not list in `"objects"`: `not listed in project.json: block, guitar`. Before, it listed only
  the objects `project.json` named, so a project could hold far more than it showed (the bench's flexures showed 2 of
  its 11 designs). A design is a pair of files, `<name>.js` and `<name>.json`; a helper module with no `.json` beside
  it, or a `.json` with no `.js`, is not one.
- `@rulecad/cad/status`: each project in `status()` carries `unlisted`, those designs' names, sorted (an empty list
  when there are none), and `unlisted(project, listed)` gives them on their own.

Upgrading: a project with designs its `project.json` leaves out prints one more line in `cad status` (and `cad history
<project>`). A program that compares `status()` with a whole object sees the new `unlisted` field. To have a design
released with its project, add it to `project.json`'s `"objects"`. No printed size moves.

### Changed

- AGENTS.md is a 79-line core (7 KB, from 366 lines and 37 KB): a new part (start from what it attaches to, rules
  first), shapes, holes from `v.fixings`, assemblies in brief, changing a design, sharing and talking to the person,
  and the list of topic notes. Everything it said on frames, machines, boards, optimised parts, flexures, measuring
  and assemblies is in those notes, with the frames note now asking agents to pass on `frame.size.unchecked` with any
  sizing.

Upgrading: a workspace keeps its AGENTS.md until `npx cad agents --force` replaces it with the core; then add the
notes its designs need (`npx cad agents frames`, or as `cad check` names them). No check passes or fails where it did
not, and no printed size moves.

- The edits (`@rulecad/cad/edit`: `setVariables`, `newObject`, `newAssembly`, `addToAssembly` and the rest) read and
  write every file through the host, so they run on a workspace in memory (`memoryHost`) as well as on disk. On disk a
  design file is still never written through a link (issues #706 and #707); in memory there are no links to follow.
- A host is let off that guard only where it writes to memory alone (`memoryHost`'s own writing), never because of its
  name: a host that calls itself `memory` but writes to disk, a workspace in memory that saves each file to disk too
  (as an editor might), and a disk host of any other name have every design file, every removal and every rule set
  copied into `rules/` held to it, and a link on the way is refused (code `design.link`) with nothing written. The
  same holds for the links `keepLinks` and `shortLink` keep in `.cache/`, and for the build's cache.
- A workspace in memory keeps no git, so its objects all read as unreleased, rather than cad trying to run git there.
  The same goes for any host but Node's own file system: `release` there is refused (code `release.host`) before
  anything is written, committed, tagged or run, since git would commit and tag the files on disk rather than the
  ones the host holds and the release checked; a dry run still says what would be released; and `diff` finds no
  release there, writing no release's copy to disk.

Upgrading: nothing to do. `cad status`, `cad release`, `cad history`, `cad diff`, `cad link` and `cad show` print
the same text and end the same way as before. Two small differences, both only when something goes wrong: where
`cad status` meets a fault part way through a workspace (an object it can't read), it now says the fault without first
printing the projects before it; and where an assembly's link can't be made, `cad link` no longer says first that the
link carries its drawing. No printed size moves.

- What a joint does (whether it moves, turns or slides, its unit, its transform) is read from `@rulecad/model-link`'s
  `JOINTS` table, not from the name of its type in each check; the kinds of item an assembly holds, how each is built
  and the fields each carries on are one table, `lib/items.mjs`; and the joint fields a link carries are one table that
  `motionData` copies from (#474). Gears on revolutes, motors on revolutes and seats on turning joints are checked as
  before. An assembly file's joint types are read from the same table, so the schema and the checks agree.

Upgrading: nothing to do. `cad check` and model links give the same findings and links as before. No printed size
moves.

- A finding's `at` is always a point. The `fit` finding's `at` was a box of one point, `{ lo, hi }`; it is now that
  point, `[x, y, z]`. Any finding a check gives with a box as its `at` is answered with the box as `box` and its middle
  as `at`.
- An assembly's own kind (`fit`, `mechanism`, `plate`) is `assemblyKind` in a check's answer, since `kind` now says
  what sort of thing the subject is. The other keys a check gave before (`object`, `assembly`, `title`, `version`,
  `orientation`, `parts`) stay beside the new ones for this release.
- A value outside its variable's range is refused as `set.range` by `cad set` too (it was `edit.range`), as
  `cad check --set` refuses it, and the value is printed rounded. A refusal no longer has the code `error`,
  nor one of Node's own (`ENOENT`, `ERR_MODULE_NOT_FOUND`): those are `cad.refused` too.
- `cad export` of a plate with `--json` no longer prints the file's path after the JSON: it is the answer's `file`.

Upgrading: a program that reads `at` on a fit finding reads a point (`at`) instead of `at.lo`; one that reads an
assembly check's `kind` reads `assemblyKind`; one that matches `edit.range` or `error` reads `set.range` or
`cad.refused`. Nothing else is taken away. No check passes or fails differently, and no printed size moves.

- A `cad check` that runs longer than two seconds now says what it is doing on one line of the terminal, without
  `--progress`: each item built, the overlaps part by part, each fit, the joints, the finite-element checks of the
  loads and the motors, each pose of a gait, the order of assembly. The line is cleared before the findings print,
  and before any other note (a rule set copied into the workspace), so each starts on a line of its own. Output sent
  to a file or a pipe, and `--json`, are unchanged: no line. `--progress` still shows the line anywhere, from the
  start, and now with the check's stages too.
- The first check of an assembly in a workspace (nothing kept in `.cache/overlaps.json` yet) says first, on the
  terminal, that it builds every part and takes minutes, that later checks are kept, and to check one part first.

Upgrading: the findings are the same, word for word. A script that reads stderr from a terminal sees the progress
line; give `--json` or send stderr to a file to leave it out. No printed size moves.

- `cad check`'s frame findings (`frame.solve`, `frame.deflection`, `frame.stress`, `frame.buckling`, `frame.tip`,
  `frame.rack`, `frame.frequency`) are now worked out by `@rulecad/frames/check`: cad reads the assembly into that
  package's plain input (placing every item in each pose, and working out what joints and motors push with) and says
  what it finds. The printed beams' coupons and printability, the frame's heat, its sizing and its order of building
  stay in cad.

Upgrading: nothing to do. `cad check` gives the same findings, words and figures as before, and the frame's mode
and shape pictures are drawn the same. No printed size moves.

- The README opens on a contents list of its sections, each linked by the anchor GitHub and npm give its heading
  (#438). `node scripts/contents.mjs` keeps the list in step with the headings, and a test fails when it falls behind.
  On the docs site the same sections can be linked by the same anchors, and the page makes its own list.

Upgrading: nothing to do. Only the README changes; no code, and no printed size, moves.

- A board's `v.pcb.mountHole('M2', x, y)` reads the workspace's thread sets, as `v.pcb.mount` (its old name, kept for
  one release and bound the same) did (#490).
- cad calls the libraries by their new names: topopt's `printableDensities`, model-link's `mendMesh` and
  `frameMatrix`, motors' `torqueCurve` and fit's `inside(faces, point)`.
- The README, AGENTS.md and EXAMPLES.md use the new forms: `printable(model, printer)` in every library (a flexure's
  material and model in the part, a gear's width in its model), `v.shapes.nutTrapCut`, `v.pcb.keyGrid` and
  `v.pcb.mountHole`; `v.motors` takes a motor by its catalogue name.

Upgrading: nothing to do; a design on the old names still builds for one more release. No printed size moves.

### Fixed

- `@rulecad/cad`'s library subpaths (`@rulecad/cad/assembly`, `/design`, `/check`, `/links`, `/codes` and the rest)
  now ship type declarations: a `.d.mts` beside each module, named in each subpath's `types` condition. Before, an
  editor showed no help for them, and a TypeScript project that imported one was refused ("could not find a
  declaration file"). A finding is the kit's one `Finding` type (`import type { Finding } from '@rulecad/cad/check'`).
- The JSDoc of `beamOf`, `chainOf`, `sweep`, `pick` and `checkSets` now says what each takes and gives, so their
  declarations are made and read cleanly (the compiler now makes them for every module in `lib/` without an error).

Upgrading: nothing to do in JavaScript. A TypeScript project that imported a subpath as untyped now has its types, and
may see new errors where it relied on that. No finding, refusal or figure changes, and no printed size moves.

- Checking an assembly in many poses (a leg's gait, an assembly's named poses) holds less memory: a part's faces in
  another pose are moved only when a check reads them. The leg machine's `cad check leg/stand`, with its parts already
  built, peaked at 943 MB and now peaks at 625 MB; the arm machine's first check stays under 1 GB with a 1 GB heap.

Upgrading: nothing to do. The findings are the same, word for word. No printed size moves.

- The showcase's description said its parts were quick to optimise; uncached, each takes from half an hour to over
  two hours on a laptop. It now says their results ship with it.

- `optimise.memory`, the refusal an optimisation gives when it would hold more memory than a build may use, is in
  cad's `codes.mjs` and on the finding-codes page, with its meaning and what to do (#939).

Upgrading: nothing to do. No printed size moves.

- A test now runs the README's JavaScript examples as written, each copied into a file of its own (#431). The two
  library examples that read a workspace's `home/box` are marked not to be run outside one, with that reason beside
  them; nothing in what the README shows has changed.

Upgrading: nothing to change; no printed size moves.

## 0.19.0: cad check's findings come from one library function, @rulecad/cad/check, which boards and releases use too; The screw length, planetary and fit checks take their words from small named helpers; The frame checks are cut into named steps, and frame.solve's sentence into clauses; The screw check runs in @rulecad/fixings, and cad reads the assembly into it; Commands start faster

### Added

- `@rulecad/cad/check`: what `cad check` finds, as a library. `checkObject(d, b, { set })` gives an object's
  findings (a board's included) and `checkAssembly(s, { pose, sweep })` an assembly's, each as `{ about, findings }`,
  the same as `cad check --json` prints, so a program such as a web front end or an agent's tool gets them without
  running the command and reading what it printed. They print nothing. The README's "Checks as a library" says how
  to call them.

### Changed

- The cad command put an object's findings together itself, once for an object's check, again for a board's and a
  third time for a release, and the copies had drifted. All three now come from `checkObject`.
- A board's `cad check` now warns about a variable with no rule saying why it is what it is (`var.no-rule`) and an
  object with no name (`object.no-name`), as an object's check does. A board that passed quietly may now show these
  warnings: give each variable its `rule`.
- `cad release` is refused on any finding that `cad check` fails, as its refusal ("fix the check first") always said.
  Before, it looked only at raw numbers, the print checks and a mechanism's own checks (a board's: its board checks),
  so a release went ahead past a failing schema check, fixing, seat, pin or analysis. It now runs the object's
  analyses too, as `cad check` does, so releasing an object with analyses takes as long as checking it.

Upgrading: run `cad check` before `cad release`, as before; a release it now refuses names each failing check, and
fixing what `cad check` says lets it through. No printed size moves.

- The screw check's words on a screw's length (where none into a slot nut is sold, the one chosen, a length given that
  falls short, reaches a slot's floor, bottoms out or stands proud) and on the thread it engages, a planetary's words
  (a planet out of phase, the ratio, a second ring's turning) and a fit's words and card were each written in one long
  line with the choices inside it. Each check now works out its numbers, then its level, then takes its words from a
  small named helper; the planetary's phase sums share one helper for an angle out of phase. The helpers' words are
  held to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.

- The function that turns a built assembly into the frame `cad check` solves (`frameModelOf` in
  `lib/framecheck.mjs`) was one function of about 900 lines. It now runs named steps, in order: the setting (the
  assembly's motion and its `"frame"` options), the beams, the poses, the loads, the supports and feet, the joins, the
  mesh of nodes and elements, and the supports guessed. Each step takes and gives back plain data and is tested alone
  (`test/frame-model.test.mjs`).
- The words of the `frame.solve` finding were one line of nearly 4,000 characters. They are now small clauses, each
  its own function in `lib/frame-text.mjs`, joined in order (`test/frame-text.test.mjs` calls each alone).
- No line of the frame modules (`framecheck`, `guides`, `framebuild`, `joins`, `framesize`, `frameprint`, `beams`,
  `frameheat`, `framegen`, `frames`) is longer than 200 characters: the long findings are sums of shorter pieces.
- `framesize.mjs` has one function for a beam's section axes, where it had two copies.
- `framesContext` has one signature: `framesContext(dir)`, reading this workspace's `rules/` where no folder is
  given. It moved from `lib/frames.mjs` to a module of its own, `lib/frames-context.mjs`, as the design sandbox loads
  `lib/frames.mjs` and may read no files; `lib/beams.mjs` passes the same function on, where it was a wrapper that
  took none.

Upgrading: nothing to do. `cad check`, `cad frame` and `cad order` say the same findings, in the same order and the
same words, with the same figures. No printed size moves. As `lib/frames.mjs` is part of every build's key, designs
kept from before are built again once, the first time each is checked.

- The check that follows each screw of a `fasten` (where its head sits, the holes it passes, what holds it at the
  far end, its length, thread and seat) moved into `@rulecad/fixings/check`, with its stages, its mesh reading and its
  working figures (`FASTEN`, now sourced as working figures of `@rulecad/fixings`). `lib/fasten.mjs` is now the adapter:
  it reads the assembly into the plain joint that check takes (the parts as placed, each screw's axis from an anchor
  or a part's holes, a beam's slot and its slot nut from `@rulecad/frames`, a motor's or a bought part's tapped holes,
  the workspace's rule sets and the project's printer), and says what it finds with what only the assembly knows: the
  key's way to each head with the order of assembly (`fasten.access`) and what a joint carries (`fasten.load`).

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.

- `cad --version`, `cad help`, `cad help <command>` and `cad <command> --help` answer from the table of commands
  alone, without loading the rest of the kit. Every command used to load some 500 modules before it read what it was
  asked (JSCAD, the helper packages and every rule set among them), which took about a second on each run. The
  command itself (`bin/cad.mjs`) now reads the command line first and loads the rest (`lib/cad-command.mjs`) only for
  a command that does work. Everything that command needs, the sandbox and the guards on writes among it, still loads
  before it runs any design or writes any file.
- A build's key and the key of a flexure's slow stages are worked out from the helper packages' sources the first
  time a run builds something, not as cad loads, so a command that builds nothing no longer reads them.

Times, the middle of seven runs on a Mac with Node 24, other work running beside them (Node alone, `node -e 0`,
0.10 s):

| Command | Before | After |
| --- | --- | --- |
| `cad --version` | 1.04 s | 0.10 s |
| `cad help` | 1.02 s | 0.12 s |
| `cad list` (no assembly named: refused) | 0.97 s | 0.73 s |
| `cad check` of a small box, kept from before | 1.00 s | 0.96 s |

Upgrading: nothing to do. Every command says and writes the same as before, a fault in the command line or in
`cad.config.json` included. No printed size moves.

## 0.18.0: An option a command does not take is refused by name, and cad help is made from one table of commands; The screw check reads a part's whole material name, and says when it does not know it; The screw check is cut into stages, and the codes its findings are said under come from them; cad's commands share one set of small helpers for lengths, names and vectors; EXAMPLES chapter 12 no longer says a rule set holding words cannot be read through uses; The live view runs on three.js 0.187; cad rules draft writes GPa and kPa as MPa, Ω as ohm, and keeps both ends of a range; A cad command, and a design's sandbox, no longer hang at their very end on Node 24; findings are typed with the kit's one Finding type, its level pass, info, warn or fail; A board builds where pcb is installed without the autorouter, and its engine reads the same; Kept results are keyed by the shared geometry too, and a board's by all of the board engine's code; cad check knows kPa and Pa as units

### Changed

- Every option used to be taken by every command, and passed over without a word where it meant nothing:
  `cad status home --torque 5` printed the status as if the option were not there, so a script with a stray or
  misplaced option never knew it was ignored (issue #497). Now each command takes only its own options, and any other
  is refused by name with the code `option.not-taken`, saying which commands do take it and which this one takes:
  `cad status takes no --torque (cad add takes it): it takes --json`.
- `--json` is taken by every command: where the command gives no data, a refusal still comes out as data
  (`{ "error": { "code", "message" } }`), as before.
- `cad help` is made from one table of commands (`lib/commands.mjs`), which also checks each command line and says
  which function runs it. `cad help <command>`, or `cad <command> --help`, is new: the command's forms, its usage and
  every option it takes. The help is grouped a little differently (each command's forms together) and lists
  `cad help` itself.
- The refusals of the command line now carry codes, as other refusals do, for `--json` and for scripts:
  `command.unknown` (no such command), `command.usage` (a word missing), `option.unknown` (no such option; the guess
  is now from the command's own options first), `option.not-taken` and `option.value` (an option given no value). The
  value an option needs is now asked for when the command starts, not only where the command reads it.
- A word of one dash other than `-m` (`-x`, `-json`) is refused as no option (`option.unknown`), where before it was
  taken as a word of the command and passed over.

Upgrading: a script that passes an option its command never used now fails, naming it: take the option out. The
options each command takes are in `cad help <command>`. Among those now refused: `--progress`, `--pose` and
`--part` outside the design commands that use them (check, preview, export, show, link, animate and match; `--part`
also on rules list and rules find, where it names a kind of part), `--set`
on `cad release`, `status`, `history`, `diff` and `why`, which built nothing with it, and `--dry-run` as before on any
command that would pass it over. Nothing printed or made moves.

- The check that follows each screw of a `fasten` (`fastenOf` in `lib/fasten.mjs`) was one function of about 1,700
  lines. It now reads each entry into a joint (the screw, the parts it joins, its hardware, where its screws go) and
  follows each screw through named stages, in order: the axis, the stack, where the head sits, the parts passed, the
  far end, the clearance holes, what holds the screw at the far end, the length, the wall round the far hole, the
  thread engaged, the seat under the head, the torque and the hardware. Each stage takes and gives back plain data
  and can be tested alone (`SCREW_STAGES`, `test/fasten-stages.test.mjs`).
- The list of codes a screw's findings are said under (`CODES`) is made from the stages' own codes, and a stage that
  says a code it does not list is refused, so a new stage cannot have its findings dropped. A finding under a code the
  list lacks is reported after the rest rather than dropped.

Upgrading: nothing to do. `cad check` says the same findings, in the same order and the same words, with the same
figures. No printed size moves.

- The small helpers `cad`'s commands use to say a length (`mm`, to three decimals, and `mm2`, to two), to read the
  item a part's name or address is on (`top`), to tell whether a part answers to a name (`isNamed`) and to sum 3D
  vectors (dot and cross products, sums, lengths, unit vectors) are written once, in `lib/helpers.mjs`, rather than
  copied into about thirty files. The lint (`npm run lint`) fails on a new copy of one in `packages/cad/lib`.
  `cad optimise` measured a mesh's volume with two copies of one sum: they are one function.
- Every message keeps the decimals it printed before: a check that said a length to two places still does, and one
  that said three still does. No printed size moves.

- cad's live view and its preview pictures now use three.js 0.187 (was 0.186). Nothing they draw with changed in
  that release: the parts that did (reflections, virtual reality, the newer WebGPU renderer, drawing into an image
  held in memory) are ones cad does not use.

Upgrading: nothing to do. Nothing printed or made moves.

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave. The check's findings in `--json` are as
  before; AGENTS.md now lists the four levels and says `info` is a note to read, not a fault.

### Fixed

- `cad check`'s screw check (`fasten`) read only the first word of a part's own material name: a base of
  "mild steel" was read as "mild", which is no material, and was then judged as plastic without a word, so its tapped
  thread was held to 2.5 diameters of engagement and its seat to a plastic's strength. It now reads the whole name
  ("mild steel" is steel), then any word in it ("aluminium 6061" and "aluminium-6061" are al6061, "Stainless steel
  304" is ss304), a word that names a material ahead of one that names only a class.

- `cad machine`'s motor slots and the wire checks' current read the item at a wire's end up to its first '.' only;
  every other check reads a name up to its first '.' or '@'. They now read it the same way. A wire end written as
  `<item>.<anchor>`, as wires are given, reads as before; only an end with an '@' ahead of its first '.' now reads as
  the item before the '@'.

Upgrading: nothing to do. Two checks, bevel gears' mesh and a frame's tipping (`frame.tip`), now make a direction one
long by dividing by its length rather than multiplying by the inverse, as the rest of the kit does: a figure can move
in its sixteenth digit, far below anything printed. Kept finite-element results of a bent link and of a motor's mount
(.cache) are worked out once again, as the code they are keyed by has moved to `lib/helpers.mjs`.

- EXAMPLES chapter 12's `rules/arm.json` said of the endstop's screw spacing that `endstop-10t85` could not be read
  through `uses` because the set holds words among its figures. It can: `@rulecad/variables` reads such a set, its
  words as text. The note now says so; the figure and the chapter's arm are unchanged.

Upgrading: nothing to do; no printed size moves.

- `cad rules draft <name> --from <sheet.pdf>` wrote a figure in the unit the sheet gave it, so a modulus of 2.1 GPa,
  a pressure in kPa or a resistance in Ω went into the draft in a unit the kit's rule sets don't use, and every fresh
  draft was flagged until a person converted it. It now writes GPa and kPa as MPa (2.1 GPa is 2100 MPa, to the
  figure's own places) and Ω as ohm; the draft's rule says what the sheet had ("the sheet's 2.1 GPa, written in MPa").
- A range on a sheet, "190-230 °C", "190 – 230 °C" or "-40 to 85 °C", was read as its upper end alone. It is now
  drafted with low and high as its two ends and its middle as the value, as a spread (± 130) already was.

If you compare a draft's figures with an earlier draft of the same sheet, a figure in GPa or kPa is now in MPa and a
range has a middle value and both ends. Published rule sets are not changed. No printed size moves.

- On Node 24, a process that ends by `process.exit` can wait for ever: Node waits for its helper threads, and one of
  them can be waiting for the main thread, which no longer answers (a fault in Node, nodejs/node#64274). It came most
  often to a process that ended a moment after loading WASM (Manifold, the copper pour solver), on a busy machine. Two
  of cad's processes ended that way. A command that failed (a refused `cad check`, say) printed its message and then
  could sit there until it was stopped from outside. And a design's sandbox, which since 0.14 loads its WASM before
  every design runs, could sit there after sending its reply, so the command waited the design's whole time limit,
  an hour, and printed nothing. CI met it in its tests five times on main in two days (issue #798).
- Now a command that fails ends as one that succeeds does, when it has nothing left to do, still with exit code 1 and
  its message; work still in hand five seconds on is let go as before. The sandbox's process, and the guard that ends
  it with the command, stop themselves outright once their work is sent: what they send is written in full first.
- An error a design throws outside what its `main` returns (from a timer, or a promise it didn't wait for) ended its
  sandbox by Node's own ending for an uncaught error, which can wait for ever in the same way. It is now the design's
  error, said with its line as any other, and the sandbox stops outright.

Upgrading: nothing to do. A design that calls `process.exit` itself now ends its sandbox outright, so where it sent
no reply the message says the sandbox stopped on a signal (SIGKILL) rather than its exit code. A design that throws
from a timer now fails with its own message and line, not "the design's sandbox stopped (exit code 1)". Nothing printed
or made moves.

- A gear mesh's notes (such as a worm's ratio, or how its printed flanks drive) no longer put a line on the card
  `cad show` sends to the mirror, nor a `card` on the finding in `--json`: the card lists what is worth a look, and
  these notes, at `info`, are neither a pass nor a fault. The findings themselves are as before.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- The board engine's identity, which a board's build cache keys on and a board's release records, names the versions
  of the libraries that build a board, the autorouter among them. @rulecad/pcb 0.12 leaves the autorouter to be
  installed on its own, and where it was not installed, every board's build stopped on a package that could not be
  found, even a board that needs no routing. The identity now names the autorouter at the version pcb names as its
  peer, the only version pcb routes with, so it is the same whether the autorouter is installed or not: a board
  released on a machine with it does not read as "board engine changed" on one without it. A board that does need the
  autorouter says so when it is built, with the line that installs it. The README's Boards section gives that line,
  and AGENTS.md says the autorouter is installed on its own.

Upgrading: where the autorouter is installed, the identity is made as before; like every new pcb, 0.12's own code moves
it, so boards are built afresh once. Nothing printed or made moves.

- A board's build is kept by the board engine's code (`engineId`), which read only the top-level modules of
  @rulecad/pcb and @rulecad/smooth: a change to the Gerber writer pcb ships in its `vendor/` folder kept every board
  built by the old one. It now reads every module of pcb, its folders too, every module of smooth, and the geometry
  both take from @rulecad/fea (`geom.mjs`), each by its path and its text.
- An optimisation's kept densities and shape, a part's kept analysis, a clip's, a link's and a motor mount's kept
  finite elements, and a frame fitting's are now keyed by @rulecad/fea's shared geometry and small solves
  (`@rulecad/fea/geom`) as well as by fea.mjs: fea.mjs and topopt's solver take code from it, so a change there would
  have kept results made by the old code.

Upgrading: each kept result of these kinds is worked out again once, the first time it is asked for, and a board's
engine reads as changed once. No printed size moves.

- A design variable in `kPa` or `Pa` was warned of as "not a unit cad knows (did you mean MPa?)" and read as a plain
  number, though the unit check now holds both as stresses of their own size (a sum mixing them with MPa is listed).
  They are now known, as `GPa` already was. No printed size moves.

### Added

- `fasten.material` warns, once for each part, where a part's own material name is none the screw check knows, or its
  words name two classes ("aluminium on steel"): it says the part's thread and seat are judged as plastic, and which
  names it knows.

Upgrading: a part whose material name was read by its first word alone may now be judged as the metal it is: its
screw may be chosen shorter (steel asks one diameter of thread, plastic two and a half) and its engagement passes
where it warned. A design with an unknown material name gets a new warning. The project's own plastic is read as
before. No printed size moves.

## 0.17.0: AGENTS.md says to check every opening by fitting what passes through it; cad rules list and find, a short answer for a misspelt set, and drafts that read a plastic's sheet; kept optimisation results follow every module of topopt's solver; the edit commands refuse what the next cad check would refuse, cad new --assembly uses the printer, and two small commands; edits accept the names of the parts a build makes, read from the parts of cad that make them; An assembly named like an object is refused by both names; cad rules lists what a design reads; the tutorial and worked examples leave the new workspace's designs as they were; clip, link and motor-mount checks no longer take minutes on a part whose size gives an odd count of cells; optimisations and motor-mount checks use threads only on grids where they pay; parts meeting at a corner on a surface are no longer measured as overlapping; fastening checks tell a material's class the one way the kit does; designs name the printer as printer, cad rules draft printer, and three more printers; cad link refuses a long link no browser can open, and keeps the largest models for short links

### Changed

- The guide for coding agents (AGENTS.md, Fits) now says to check a case's openings by fitting what passes through
  them, a cable's plug drawn with `v.shapes.plug(v['usb-c'], …)`, and that `wallOpening`'s `at` is the opening's
  centre. Nothing else changes.

- `cad rules draw <set>` writes its drawing to `.preview/rules/<set>.svg`, where the other commands put their
  pictures, and no longer into the folder it is run from. `--out <file>` still chooses the place. If a script of
  yours reads `<set>.svg`, read it from `.preview/rules/` or pass `--out <set>.svg`.
- A suggestion for a misspelt command, option or set counts two letters swapped as one slip, so `nema71` suggests
  `nema17`.

No printed size moves: nothing here changes a design's figures.

- `cad optimise` keeps an optimisation's densities by the code that decides them. That was topopt's file down to a
  comment line marking where drawing a result began, so a moved comment could change what was kept, and `grey`, which
  helps pick a stress-limited result, sat below the line, where a change to it kept the old densities. topopt is now in
  modules, and the key reads each module that decides the densities by name: `regions.mjs`, `optimise.mjs` and every
  module they import; `draw.mjs`, which only draws a result, is left out, so a change to how a shape is drawn redraws
  it without optimising again. The keys of a drawn shape and of a solid part's analysis read every module of topopt.

For someone upgrading: every kept optimisation result (`.cache/densities`, `.cache/optimise`, `.cache/analysis`) is
worked out again once, the first time each problem is optimised or analysed after the upgrade. No printed size moves.

- `cad set` and `cad add` now refuse an edit to an assembly that the next `cad check` would refuse, naming the file and
  the place in it, and write nothing. Before, they checked the schema and the names, printed their ticks and wrote the
  file, and the check stopped one command later. Now refused as well:
  - a number written as an expression that names no item and no rule set in the assembly's `uses` (`loads.0.mass=abc`,
    or `--max x1c.fit` where `uses` leaves out x1c), a rule its set does not have (`x1c has no rule "lift"`, with the
    rule meant where one is a letter or two out), or a value that works out outside its field's bounds (a mass of
    `0 - x1c.layer`); taking a set out of `uses` that an entry reads is refused the same way (`edit.rule`);
  - an item whose object, variant or assembly the project does not have, with the name meant (`edit.object`);
  - what the build's own first steps refuse, as they expand the frame, its joins, panels, mounts, wire runs and guides
    (a guide's rail running past its beam's end; a bracket join given a screw of its own) (`edit.build`).
  What was wrong before an edit is left to `cad check`, so an edit that mends one thing is never refused for another;
  a second copy of it that the edit writes is refused. A plate's numbers read its printer's rules as `cad check` reads
  them, with or without `uses`, and the variant of a pinned release (`base@1.0.0:tall`) is left to `cad check`, which
  reads that release.
- `cad new <project>/<assembly> --assembly` writes the project's printer in the new assembly's `uses`
  (`"uses": ["x1c"]`), as the template's assemblies have it, so a fit's range can read the printer's rules.
- `cad check`'s `fit.missing` lists the item's parts where the item is there and only the part is not
  (`no such a.lid (a's parts: a.body)`).
- The README's block of edit commands now ends in assemblies that pass `cad check`: the box is bolted down by
  `frame.supports`, its rail sits on drop-in nuts, its load is on the back beam, and the printed fitting a blind join
  cannot take is gone. A test replays the block.

- `cad rules <design>` lists the design's own variables and the rules it reads: those its values rest on, those its
  code reads (`v.x1c.layer`), those a hole or seat it drew with `v.fixings` rests on, and the rules those rest on in
  turn. A last line says how many rules of its sets are left out and that `--all` lists them. The soap tray of a new
  workspace now lists its 10 variables and 3 rules, where it listed 35 lines. `--json` still gives every rule, each with `read: true` or `false`.
- EXAMPLES.md chapter 3's box on a hinge is now `hinge-base`, `hinge-lid` and `hinged-box` (and chapter 4 measures
  `hinge-base`): followed in the workspace `npm create rulecad` makes, it wrote its own `lid.json` and `lid.js` over the
  workspace's lid, which broke the lidded box, and added an assembly `box` beside the object `box`. Chapter 1 names its
  second filament with `cad set home filaments.base.slot=1 filaments.legend.slot=2`, where it replaced the project's
  file and lost its material and list of objects. If you followed the chapters before, your `home/lid` may be chapter
  3's: `npm create rulecad` in a new folder gives the workspace's own back.
- TUTORIAL.md says the workspace comes with two designs and shows everything `cad check home/soap-tray` prints. The
  wall hook places its screw with a variable of its own, `screw_x`, where it wrote `v.plate / 2 / 2`, a way round the
  rule that a design's `.js` types no numbers; the hook on its screw reads `hook.screw_x`.

No printed size moves: the hook's hole is where it was, and nothing else changes a design's figures.

- `cad new <project>` objects and `cad new <project>/<assembly> --assembly` write `"uses": ["printer"]` and
  `printer.` expressions (`printer.layer * 50`, `printer.fit`) in place of `x1c`, as do the workspace `npm create
  rulecad` makes (the soap tray, the box, the lid and the lidded box) and the coupons `cad coupons` adds, which are now
  drawn from the printer `cad.config.json` names rather than always the X1C. The tutorial, the worked examples, the
  README and AGENTS.md write `printer.` too.
- A project naming a printer the kit and the workspace have no set for is refused saying the kit's printers and that
  `cad rules draft printer <name>` writes one to edit. `"printer": "printer"` in `project.json` or `cad.config.json` is
  refused: it names no printer.
- A workspace that already has a rule set of its own called `printer` (`rules/printer.json`) keeps reading it for
  `printer.<rule>`, as before, rather than its project's printer. No command now writes a new set by that name
  (`cad rules draft`, `cad clone`, `cad measure --rules` refuse it), since it would stand for every project's printer.
- `cad check` reads the project's printer's own set against its schema where a design names `printer`, as it does any
  set a design names; a machine's task names `printer.<rule>` with the kind of the project's printer's rule.
- `cad coupons` says which set a result is written into, and no longer says the coupons are drawn from the X1C's
  rules on another printer.

Upgrading: a design that names `x1c` reads the X1C as before, whatever its project prints on, and its kept build is
unchanged. A design written as the documents now show (`printer.line`) on a workspace that prints on the X1C draws the
same sizes as before; on another printer, its sizes follow that printer's figures. A new object from `cad new` reads
`printer.layer` and `printer.chamfer`, so a printer set of your own written by hand needs those two (`cad rules draft
printer` writes every rule the X1C has). A script that reads the `uses` of
an assembly `cad new --assembly` made finds `printer` where it found the printer's name. No printed size moves for a
workspace on the X1C.

### Added

- `cad rules list [word] [--part <part>] [--json]` prints the rule sets there are, the workspace's own and the kit's,
  by name: each set's name, part, what its file says it is and how many rules it has of each kind. A word keeps the sets
  with it in their name, part or description: `cad rules list nema --part motor` prints `nema14` and `nema17`.
  `cad rules find <word>` is the same with the word required. The table of sets in @rulecad/rules' README is now
  written from the same list (`node scripts/rules-table.mjs`), and a test fails when it falls behind the files.

- `cad add pose <project>/<assembly> id=open hinge=90`: a pose's name as `id=`, as other entries take theirs, beside
  `--name open`.
- `cad remove <project>/<object> <variable>` takes a variable out of an object, refused (`var.referenced`) while
  another variable, a variant, the shape's `v.<name>` or an item of the project's assemblies reads it, listing each.

**Upgrading:** some edits that wrote a file before are now refused with a reason: fix what the refusal names, as the
next `cad check` would have asked. A new assembly's file gains a `uses` entry. No design that passed `cad check`
changes, and no printed size moves.

- An assembly and an object of one project under one name (`projects/home/assemblies/box.json` beside
  `projects/home/objects/box.json`) are now refused by both files, with the code `name.clash`: by any command given
  the name (`cad check home/box`, `cad values home/box` and the rest), by `cad new` making either, and by `cad add`,
  `set`, `move` and `remove` editing the assembly. Before, the assembly hid the object without a word, and `cad values
  home/box` answered that it "doesn't work on an assembly". If a workspace of yours has such a pair, rename one of
  them: an object's two files and the `name` in its `.json`, with the items and `uses` that name it, or the
  assembly's file.
- `cad rules <design> --all` lists every rule of the sets the design uses, as `cad rules <design>` did before.

- Where the FE solve still takes the slow way (a part whose cells along a side halve only once or twice), the check
  says so in a note, code `fea.slow`, at info: which part, the grid the solver stopped at, and what sets the cells (a
  joint support's `"cell"` for clips, `"linkCell"` for links).

**Upgrading:** figures from these checks on a part with an odd count of cells may move in their last digits (the
solver's tolerance); every pass, warn and fail is as before. No printed size moves. The FE results kept in `.cache`
are worked out once more, as the solver's code has changed.

- `"uses": ["printer"]` reads the rule set of the printer the project prints on (`project.json`'s `printer`, else
  `cad.config.json`'s) as `printer.<rule>`, and `v.printer` in a design's code. One design now prints on any printer:
  `cad set <project> printer=mk4` and it is drawn and checked with the MK4's figures. It works in objects, assemblies,
  problems, releases, `cad set` and `cad add` (an edit's expressions are checked against the project's printer), and
  `cad measured printer.<rule>=<figure>` (and `--strike <date> printer.<rule>`) writes into the printer's own set and
  ledger rows. `cad measured --table` lists such a rule once, by the printer's own name.
- `cad rules draft printer <name>`: a printer of your own in `rules/<name>.json`, every rule the X1C has, each figure
  the X1C's marked `estimate` with a source that starts DRAFT, so `cad rules check` names each until it is set. A
  name the kit has a set for is refused without `--force`, and `printer` itself is refused as a printer's name.
- The kit's printers now include `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4) and `ender3-v3` (Creality
  Ender-3 V3) (@rulecad/rules), so `cad new <project> --printer mk4` makes a project that checks.
- A guide, "Your printer" (docs/guides/your-printer.md, on the docs site): pick a printer, draft one, print the
  coupons and write back what you measure.

### Fixed

- `cad rules draft <name> --from <sheet.pdf>` read "300 mm/s" as 300 mm, "1.24 g/cm³" as 1.24 g and "160 °C" as an
  angle, and missed every MPa and GPa figure. It now reads MPa, GPa, kPa, °C, g/cm³, kg/m³, mm/s, kJ/m² and %, never
  takes a unit followed by a slash for the bare unit ("g/10 min" is no figure in grams), and writes a figure given with
  a spread ("2680 ± 130 MPa", "+/- 130", "+- 130") as its value with the spread as its range (`low`, `high`). A
  spread is never drafted as a figure of its own, and a figure with a comma in it ("2,680 MPa", "1,24 g/cm³") is not
  drafted at all, where it was read as 680 MPa or 24 g/cm³: a comma is a thousands mark on one sheet and a decimal
  point on another, so type such a figure in yourself. On Bambu Lab's PLA Basic
  data sheet it now drafts 36 figures, among them both moduli and all four strengths, where it drafted 13. `cad help`
  says which sheets it suits.
- A rule set named in `cad rules check`, `draw` or `update` that does not exist was answered with the name of every
  set there is (over 300). It is now answered with the name it most likely meant and at most nine others close to it.

- An edit (`cad add`, `cad set`) may name a part the build makes that the file does not hold, as a guide's
  `g1-carriage-1`, a door's `door-hinge`, a supply's mount `psu-mount` or a join's bracket `y1-x1-bracket`. The edit
  commands kept their own list of those names, apart from the parts of cad that make them, and it had fallen behind:
  a fit or fasten naming a rail guide's rail (the guide's own id, `g1`) or the printed strip of nuts under it
  (`g1-nuts`) was refused, though `cad check` builds both. The edit commands now read the names from the parts of cad
  that make them, so the two cannot drift apart again.
- A guide's names are now its own kind's: a part only another kind of guide makes (`g1-belt` on a rail guide) is
  refused at the edit, as `cad check` would refuse it, where before any guide's part names were let through. The same
  goes for a guide's sliding joint: a lead screw or belt guide makes none of its own, so `g2-1` on one is now refused.
- A join's fitting is now named only by the fittings a join makes (`anchor`, `bracket`, `hidden`, `gusset`, `splice`):
  `y1-x1-plate` is refused at the edit, where before any word after the two beams' ids was let through.

**Upgrading:** nothing to do. An edit that names a part a build makes is accepted; one that names a part no build
makes is refused, with the same message as before. No printed size moves.

- The FE (finite-element) checks on a part, a joint's printed clips (`joint.moment`), a link's bend (`link.deflection`)
  and a motor's mount (`motor.mount`), size their grid from the part: its extent over the cell, rounded up. A part
  whose size gave an odd count of cells along a side fell to a slow direct solve in @rulecad/fea: a clip 41 × 21 × 21
  cells took about three minutes and 850 MB, where 40 × 20 × 20 took a second. fea now pads such a grid, and the check
  takes seconds.

- `cad optimise` and the FE checks of an optimised part and a motor's mount (`motor.mount`) handed every solve to
  @rulecad/fea's threads backend, which smoothed poorly, used several times the memory and was slower than plain
  JavaScript on mid-size grids. They now use threads from 8,000 cells in 3D (50,000 in 2D) and plain JavaScript below,
  and the threads backend smooths as the plain one does. cad's bench bracket (16 × 16 × 40 cells) optimises in the
  same time as before with 317 MB at most, against 2.8 GB; its result is the same to every figure cad prints.
- A worker thread that stops during a solve now stops it with an error naming the worker (code `fea.thread`), where
  the command waited for ever. In a motor's mount check (`motor.mount`) that error stops `cad check` with its own
  message (run it again), rather than being reported as a mount it couldn't solve.

**Upgrading:** every kept optimisation and FE result in `.cache` is worked out once more, as the solver's code has
changed. Results of 3D optimisations and motor-mount checks may move in their last digits (the solver's tolerance);
no printed size of the kit's own designs is expected to move.

- `cad check` asks @rulecad/fit whether two placed parts run into each other, and fit counted a corner lying exactly
  on the other part's surface as inside it: a lid the exact size of its cavity, or a pin resting on the floor of a
  hollow, could be measured as an overlap of 0 mm³. Fit now calls that a touch, and the overlaps `cad check` remembers
  between runs (`.cache/overlaps.json`) are measured afresh once, so no answer from before is kept. Assembly checks with
  nested parts or long flat panels are also much quicker. Where such a pair was a fit with a range, its gap and
  verdict stay the same but the point it is shown at can move (in the kit's arm example, the elbow motor in its plate's
  pocket).

Upgrading: nothing to change. The first check after upgrading measures each pair's overlap again; no printed size
moves.

- The fastening checks (`fasten`) told a beam's class by its stiffness with their own copy of the 20 GPa and 100 GPa
  steps; they now use @rulecad/fixings' own, so the two cannot drift apart. A part's material is read as
  @rulecad/fixings reads it, which now knows a few other names for the kit's metals: a part made of `6061-T6`,
  `7075-T6`, `stainless` (or `stainless steel`: the fastening checks read a material's first word), `304` or `S275JR`
  is read as the aluminium or steel it is (the engagement rule for that class), where it was taken for an unknown
  plastic. That can change the thread a
  fastening asks of such a part (2 diameters in aluminium and 1 in steel, where 2.5 were asked).

**Upgrading:** nothing to do for a design whose parts are printed or name a kit material; the kit's own designs do not
change.

- `cad link` made long links of any length up to 400,000 triangles, but browsers open links only up to about 2,000,000
  characters (near 300,000 triangles): larger links failed to open. A long link past that is now refused with a
  message giving its length and saying to make a short link (`cad link --short`, its data in a secret GitHub Gist).
  A short link still holds up to 400,000 triangles. In a workspace with no short links set up, the message also says
  how to set them up, since `--short` alone would make the same long link again.

**Upgrading:** for a model whose link is refused, add `"shorten": "gist"` to `"targets"` in `cad.config.json` and use
`--short` or `--md`. No printed size moves.

## 0.16.0: carries @rulecad/flexures 0.12 and @rulecad/pcb 0.11, whose checks now refuse or fail some designs that passed

### Changed

- cad now asks for `@rulecad/flexures` 0.12 and `@rulecad/pcb` 0.11. Through them, `cad check` may now stop or fail a
  design that passed: a flexure model given a size left out or misspelt, or a safety factor under 1, is refused with a
  message naming the size; `lamina.frame` loads a firing design's frame with every blow, so may fail or warn where it
  passed; and a board with a thin copper ring round a slotted plated hole, or round a hole in a rectangular or oval
  pad, now fails the ring check. Their changelogs say what moved and why.
  **Upgrading:** this is a new minor version, not a patch, so that a workspace asking for `^0.15.0` is not moved onto
  these stricter checks without asking. Raise `@rulecad/cad` to `^0.16.0` and run `npm install`; then give any size a
  refusal names, and widen a pad the ring check names. No printed size moves.

## 0.15.0: A design file outside a project's objects folder is refused before it runs

### Fixed

- Security: in the sandbox a design reads, of the workspace, only its own project, and cad took that project to be
  the folder two above the design's `.js` file. A design file put directly in a project's folder (`projects/b/d.js`,
  with no `objects` folder), named by its path (`cad check projects/b/d.js`) or as `projects/b/d`, so had the whole
  `projects` folder as its project: it could import any file of any other project, and `cad check` and `cad preview`
  ran it with status 0. One function now works out a design file's project, for naming a design, building it, the
  checks before a kept build is used and the sandbox, and a design file that is not
  `projects/<project>/objects/<name>.js` (its `.json` beside it) in the workspace's `projects` folder is refused before
  it runs, with code `design.place` and a message that says where a design file belongs. That covers a file directly
  in a project's folder, one in a folder below `objects`, a project folder inside another project, a design at the
  top of the workspace, and one in another workspace named by its full path; it is refused trusted or not, and
  whether or not a build of it is kept from before. `cad export projects/b/d.js`, which looked for
  `projects/projects/project.json`, now gives the same refusal.
- This fixes issue #792, which 0.14.0's notes named as still open. With this release every security issue found by
  the November 2026 review of the kit, and by the hardening work that followed it, is fixed and released.
- A design in its place may still be named by its path, from the workspace or by its full path
  (`cad check projects/keyboard/objects/case.js`), and runs as before; releases are untouched.

For someone upgrading: a design file kept anywhere but a project's `objects` folder has to be moved there, with its
`.json`, and named as `<project>/<name>`. This release is a new minor version, not a patch, because such a design,
which ran before, now fails. No printed size moves.

## 0.14.0: An analysed part predicted to break warns in cad check, with or without min_safety; A kept build or finite-element result is made again when the cad code it was made by changes; cad clone writes each 3D model only to its own file under models/; A declared load's mass is counted in joint.moment, link.deflection and the carriage checks, as in the motor checks; Exports stand centred on the bed and name the design's material, and cad export --stl writes an STL; A screw into a printed thread drawn for a smaller screw fails fasten.end, and no fasten.load passes beside a failed end; Motor, load, wire, power, frame and problem figures are range-checked, and refusals name the file and field; cad keeps torque in N m where @rulecad/fixings now works in N·mm; Guides, drives and bought fittings on a frame read the workspace's own copies of their rule sets; A design file or project folder that is a link out of its project is stopped before it runs; cad machine writes the acceleration cad check plans, and refuses an arm whose motors stall; Motor, load and power checks name the figures they rest on; one lead-screw formula; panel clips take nuts that load; cad optimise judges a stress limit at the part's surface, and warns when the part is still over it; A sandboxed design can no longer hide the files it imports from its kept build, a release or the raw-number check; A sandboxed design can no longer make a package it imports read a file for it; A sandboxed design can no longer hand back forged mechanism stages, or board routes, for a later version of itself; Files are held to every rule their schemas give, and a malformed assembly is refused by file and field; A snap pin a design draws itself is held to the same strain limit as a named one; The object schema takes only plain numbers for a tweak range's ends

### Fixed

- `cad check` gave an analysed part's strength finding (`fea.strength`) only as information when its `analysis` set
  no least safety factor (`min_safety`), whatever the factor: a part whose peak stress was over its plastic's strength,
  so predicted to break, passed with a line of information. Now, without `min_safety`, a safety factor under 1 (against
  the strength, or the fatigue strength where the plastic has one) warns, saying the part is predicted to break and how
  to hold it to a factor with `min_safety`. A `min_safety` under 1 that lets such a part pass warns the same way,
  saying to raise it to 1 or more. Where the peak is beside a support or load held at a few points, the peak
  beside it is the one judged, as with `min_safety`, and the finding says so. Upgrading: a design whose analysis has
  no `min_safety` and a factor under 1 now warns in `cad check`; with a `min_safety` of 1 or more nothing changes, nor
  does a factor of 1 or more. The kit's bench lever plate (`examples/bench`, 0.917 times its strength at the full test load) now
  warns, as its README explains. No printed size moves.

- cad keeps each part's build in `.cache/` under a key that holds everything the build is made from, so that an old
  part is never used after a change. The key held cad's `design.mjs`, `fixings.mjs` and `frames.mjs`, but a build also
  runs through `designshapes.mjs` (what a design's `v.shapes` and its printer-aware helpers are), `parts.mjs` (how a
  build's parts are named and handed over), `packed.mjs` (how a kept build is written and read back) and the
  sandbox's runner, `sandbox-run.mjs`, which sets up `v` for a sandboxed design with its own copy of that code. A cad
  upgrade that changed one of them left every kept build in place, and `cad check`, `cad export` and model links went
  on using parts the old code had made until the design itself was edited. Those modules are now in the key.
  `design.mjs` lists them by name (`BUILD_MODULES`), and a test follows every module a build runs through and fails
  on one that is neither in that list nor left out with a reason. The rest of cad's code is left out on purpose: a
  module that only checks or reports (`loads.mjs`, a check's wording) does not change what a build makes, so it keeps
  every kept build.
- A kept finite-element result (a printed clip's stress, a bent link's, a motor mount's: `.cache/clip`, `.cache/link`
  and `.cache/mount`) was kept by the code of `@rulecad/fea` that solves it, but cad's own share of the sum (how the
  part is filled with cells, held and loaded: `clipStress` and `linkFE` in `loads.mjs`, `mountFE` in `motors.mjs`, and
  `solidFill` in `optimise.mjs`) was kept only by a version number someone had to remember to raise. Those functions,
  and the helpers they call, are now in each result's key, without their comments and blank lines. A change to the
  checks around them in the same modules keeps every kept result. A test follows what each function calls and fails
  on one of cad's own that is not in the key.

For someone upgrading: no finding changes and no printed size moves. Every kept build and every kept finite-element
result is made again once after the upgrade. For most designs that is a few seconds a part: the bench's gears project
(eleven objects) took about a minute cold, against ten seconds warm. A flat mechanism's kept stages (`.cache/stages`)
and an optimisation's kept densities are not made again. Continuous integration's dimensions job finds its shared
cache cold once, on the first run after this change.

- Security: `cad clone` named each 3D model's mesh file after the model's path as the board gives it, split at `/`
  only. On Windows a backslash is a folder break too, so a board from someone else with a model path such as
  `${KIPRJMOD}/x/y/a\..\..\..\projects\home\objects\box.wrl` could overwrite a file of the workspace (a design, an
  assembly, a rule set) with model data. The path is now split at `/` and `\`, and the name and the KiCad library folder
  are made plain: letters, digits, `.`, `-` and `_`, no dot at the start or end, no name Windows keeps for a device
  (CON, NUL, COM1 get a `_` after them), at most 100 characters. A model from KiCad's library with no folder, or `..` as
  its folder, goes in `models/kicad/other/`, and two models that would share a file are told apart with `-2`, `-3`
  after the name. A model is never written over a file already in `models/` that holds another model (from an earlier
  clone of another board) or a file of your own: it is given a name of its own; a clone of the same board again keeps
  its file. Upgrading: a model whose name was already plain keeps its file (the kit's examples are unchanged); a
  clone of a board whose model names held other characters writes them under the new names, which its rule set records.
  No printed size moves.

- A load an assembly declares with a mass (`"loads": [{ "mass": 2, "at": "fore.tip" }]`, a tool on an arm's end) was
  counted by the motor checks but not by `joint.moment` (what a joint's bearings or printed clips take) or
  `link.deflection` (how far the links bend): those counted the parts and the task's payload only, so a bearing or an
  arm that was fine bare passed however heavy the declared load. All of them, and the guides' carriage checks, now read
  one list of masses (the parts as drawn, the bought parts, each load declared with a mass, and the task's payload less
  what is declared at the tool, so it is counted once), and each finding says what it counted: `counted: the parts' own
  412 g, 2000 g declared, 100 g of payload`, with the same figures under `values.counted`. A guide's carriage now also
  counts the task's payload, which it left out before. The joint checks now read the parts' centres at the pose the
  parts were built at, as the motor checks do (they read them at the assembly's `pose` before, which differs only when a
  check is run at another pose).
- Upgrading: where an assembly declares a load with a mass, `joint.moment`'s force and tipping moment, `link.deflection`'s
  drop at the tool and `assembly.frequency` rise, and a joint that passed may now warn or fail: give it a stouter
  bearing, or a lighter load. Where a load is declared at the tool and the task also gives a payload, the payload is no
  longer counted on top of it. No printed size moves.

- `cad export` moved a design's own origin to the bed's centre, so a part drawn from its corner hung off the plate (a
  35 × 200 × 48 mm part from 0 spanned y 128 to 328 on a 256 mm bed) although `cad check` said it fit. Each object
  now stands on the bed (its lowest point at z = 0) with its middle at the bed's centre, on the project's printer's
  bed (its `bed` rule; 256 mm without one). A plate (`cad plates`, a hand-made `kind: "plate"`, `cad kit`'s plates,
  the jigs of `cad beams --jigs`) keeps its layout, the whole centred; objects that overlap as drawn are laid side by
  side in rows 5 mm apart, and a set that cannot fit one bed is refused, saying so.

- `fasten.end` took a hole for a thread drawn to print when it measured like one, without asking whether the thread
  was drawn for this screw. A screw into a thread printed for a smaller one (an M10 screw into a thread printed for M8,
  tips about 7.1 mm across) passed, and its strength was worked as a whole thread, though the screw would cut the
  plastic away to go in. It now fails when the thread's tips are narrower than this screw's own thread is drawn (the
  narrower of the two fixings draws, for a printed bolt and for a bought screw), less `FASTEN.size`, and names the
  thread the tips look drawn for and the screw that fits it. A thread drawn for a printed bolt, a little narrower than
  one for a bought screw, still passes. The fail for a thread drawn for a larger screw (since #710) now names the
  thread it looks drawn for too, and now holds for a printed bolt as well as a bought screw: an M8 printed bolt into a
  thread printed for M10 passed before, though its teeth reach nothing.
- `fasten.load` was worked out, and could pass with a margin, beside a `fasten.end` that failed (a clearance hole with
  no nut, a thread for another size): a figure with nothing behind it. Where any of a joint's screws fails
  `fasten.end`, `fasten.load` is now a note saying the load is not worked out until the end is put right.
- Upgrading: a design whose screws go into printed threads drawn for a smaller screw now fails `cad check`; use the
  screw the thread is drawn for, or draw the thread for this screw; so does a printed bolt into a thread printed for a
  larger one. A joint with a failed end, which failed already, shows its load as a note in place of a margin. No
  printed size moves, and the kit's examples keep their verdicts.

- A figure out of the range it makes sense in is refused by its file and field, rather than worked into a confident
  nonsense finding: a motor's `speed`, `margin`, `current` and `deflection` (above 0) and `duty` (above 0, up to 1);
  a lead screw's `lead` and `diameter`; a belt's `teeth`, `pitch` and stretch figures; a load's `mass`; a wire's
  `current`; the power's `margin`; `frame.limit`; and a problem's `cell`, `stress`, `strain` and `thickness` (above
  0). A number as written fails the schema check (`schema`, naming the file and field); an expression that comes out
  of range is refused when the assembly or problem is read. A lead screw of diameter 0 used to give a torque of
  -1e18 N, a frame limit of 0 "Infinity times over".
- A motor's `speed`, `margin`, `duty` and `deflection` are read as expressions, as the schema types them: a speed of
  `"300"` is 300 rpm, no longer refused as a string. A deflection that does not read (`"oops"`) is refused naming the
  field; it was checked against 0.2 mm without a word.
- `"gravity": [0, 0, 0]` is refused by the file and field (it gave a tipping moment of NaN N m).
- A problem file whose cell is larger than its space, a load with a force of all naught, or a stress limit of 0 is
  refused naming the file and field (each used to end in "cell 0's stiffness is NaN" or "(got undefined)").
- A frame option that does not read names its field (`frame.limit: "abc": ...`), not only the expression.
- A device mount at a percentage address (`rail.front@50%`) builds, at the same place as in mm; it stopped the check
  with "can't read %".
- Inside a generated frame, refusals number the assembly's own fastens and joins by their place in its file (the only
  join is `join 1`, no longer `join 17`), and the frame's own as "the generated frame's join 3"; an address past the
  end of a beam names the beam item, its profile and its length (`"x3.top.1@400" is past the end of x3
  (profile-2020-misumi-hfs5 x 300)`).
- A printer rule set that is there but does not resolve (a bad reference) is refused when a design is built, naming
  the set, its file and why; it was dropped as if no printer were set, and the design drawn for none.

Upgrading: an assembly or problem with one of these figures out of range, or a printer rule set that does not resolve,
now fails with a reason where it used to give strange findings; put the figure right. Refusals inside a generated
frame carry different numbers. No printed size moves.

- A rods guide read its rods, its lead screw's nut, the screw's ball bearings, the coupler, the motor and the endstop's
  switch from the kit's own rule sets, never the workspace's copies in `rules/`; a linear bearing of the workspace's
  own (`"bearing": "lm10-mine"`) was refused; a rail of the workspace's own was not read either. So a figure you had
  measured into your copy (`cad measured`) was ignored by these checks and the kit's used. They now read
  `rules/<set>.json` first, as every other check does: cad hands @rulecad/frames the workspace's sets of every part a
  rail guide, a rods guide, its screw drive, its endstop or a bought fitting reads (rail, rod, linear bearing, nut,
  bearing, coupler, motor, switch), beside the profile, slot, slot nut, material, thread, fitting, joins and lead screw
  sets it handed before. A wheels guide and a belt drive still read their wheels, eccentrics, belts, pulleys, idlers and
  the belt's motor from the kit's sets: that is to be put right separately.
- A bought fitting of the workspace's own placed at a beam's address (`{ "bought": "my-end-cap", "at": "x1.a" }`)
  stopped `cad check` with "no bought fitting": it is now judged on the beam like the kit's.
- The findings that rest on one of those sets name it `(your own set)` where the figure is the workspace's copy's
  (`guide.travel`, `guide.rating`, `guide.drive`, `guide.coupler`, `guide.endstop`, `rods.span`, the printed parts'
  own findings and `fitting.fit`), and `guide.travel`'s and `guide.drive`'s `refs.own` list them. `guide.endstop` now
  names the switch's set beside its item.
- Upgrading: in a workspace whose `rules/` holds a set of one of those parts (a motor's set copied there by a design's
  `uses`, say), every build whose design uses frames (`v.frames`) is made again once, because the sets cad hands frames
  are part of each build's key (a release of such a design records those sets' files with it too). Where the workspace
  holds copies of these sets whose figures differ from the kit's, the guide's printed holders, carriage, motor plate and
  endstop mount are drawn from your figures, so their printed sizes move, and a check may now pass, warn or fail
  differently; where it holds none, nothing moves.

- Security: in the sandbox a design reads, of the workspace, only its own project. A project folder that was itself a
  link to another project of the workspace (`projects/second` a link to `projects/home`) ran its designs with that
  other project readable, so a workspace from someone else could read your other projects through it. Such a design
  is now stopped before it runs, with code `workspace.outside`, naming the link; so is one whose `projects` folder is
  a link to another folder of the workspace. A design file, or its `objects` folder, that is a link to a file outside
  its project (another project's design, a file in `projects/`, or one at the top of the workspace, which made the
  folder holding the workspace readable) is stopped the same way, and the refusal now says what to do. It is stopped
  even where a build of it is kept from before (made by an earlier cad, or before the link was put in): that build is
  not used. Likewise a link anywhere else in the project (a file the design imports, its `.json`, a data file, a
  folder) to what a design may not read, which a run already refused: it is now refused before a kept build is used
  too, including one kept by a run outside the sandbox (`CAD_TRUST=1`). Two kinds of link the look through the
  project missed are now refused the same way: a hard link (a file of the project that is a second name for another
  project's file, or one of yours), and any link in a folder of the project that can be passed through but not
  listed (such a folder is now refused itself, since what is in it can't be looked at).
- A design file that is a link to another design of the same project (`objects/tray.js` a link to
  `objects/sub/real.js`) still runs. The files it imports are now found beside the real file, as Node finds them: the
  raw-number check had read a file of the same name beside the link instead, and failed the design on numbers in a
  file it never imported, and the build's key and a release's record named that file too.
- An imported file the raw-number check can't read (gone since the build) is now a plain `lint.numbers` failure that
  names the file, never the system's own "ENOENT" error.
- Still open (issue #792): a design file placed directly in `projects/<name>/`, with no `objects/` folder, is still
  given every project of the workspace as its own, so it can import their files; its fix comes in the next release.
  Until then keep every design in its project's `objects/` folder, and look for a stray `.js` file at the top of a
  project folder from someone else before running it.

For someone upgrading: a design whose file, `objects` folder, project folder or `projects` folder is a link to
something outside its project has to be copied into the project, in the link's place; so does a file of the project
with a second name (a hard link), and a folder of the project whose files can't be listed has to be made listable
(`chmod u+r`) or taken out. No printed size moves.

- `cad machine` (and `cad plot`, which reads the machine description) wrote 500 mm/s² as the task's acceleration
  whenever the task gave none, although `cad check` plans it from the motors' limits (`task.time`: "planned at 14483").
  The check wrote its plan onto the built assembly and `cad machine` never runs the check, so the description handed to
  the firmware ignored what the motors can do, even when every motor stalls. Both now read one function that works the
  plan out (lib/loads.mjs `plannedAccel`), and the description carries the same figure as the check.
- The motor diagram beside the preview (`cad preview`, lib/motorsvg.mjs) left a belt's push out of what the motor works
  against: it now counts it, as `motor.torque` does.
- The frame's `frame.frequency` reads the planned acceleration for the task's moves wherever it is worked out (`cad
  size` too), not only after the motor checks had run; its source now says "the acceleration its motors are planned at"
  where the task gives no `accel`.

- A lead screw's efficiency is now worked out as the t8-screw rule set works it out, tan(a) / tan(a + atan(f / cos 15°))
  with a the lead angle at the pitch diameter, in place of a formula at the outside diameter with no flank angle. A T8
  at the set's friction of 0.15 now passes 66.1%, 52.4% and 36.4% at leads of 8, 4 and 2 mm (it was 64.7%, 50.3% and
  34.2%). A screw guide hands the screw's pitch diameter and flank on from its set (`@rulecad/frames` `rodsLayout`). A
  hand-written `leadscrew` may give `pitch_diameter` and `flank`; with none, a T8's are taken (1 mm under the diameter,
  15°), and with no `friction` the set's 0.15 in place of 0.2.
- A panel's clips with no `"nut"` take the first slot nut that goes in through the slot's opening, of the clip's own
  thread (drop-in, then roll-in, hammer, t-bolt), in place of a slide-in nut. A bay's beams are shut at both ends by the
  beams across them, so the README's panel on any closed bay failed `frame.nut` for every clip and `assembly.order`,
  and `cad kit` refused to write the kit. The README's and AGENTS.md's panel example now shows `"nut"`.

- `cad optimise` printed a stress-limited layout's peak against its limit at the cells' centres, and the surface
  peak (what `min_safety` reads) beside it without a verdict, so a part two thirds over at its surface read as within
  its limit. topopt now judges the limit at the surface, away from supports and loads, and optimises a part over it
  there again under a lower limit; `cad optimise` says where the surface peak is, whether it is beside a support or
  load (with the peak away from them, as the analysis says it), the lower limit held when the part was optimised
  again, and warns with the figure and by how much when it is still over.
- Upgrading: a stress-limited problem whose surface read over its limit is optimised again the first time it is run
  after this release, and may come out heavier (more material, so its printed size moves) and take two or three
  times as long. The kit's examples have no stress-limited problem.

- Security: a design run in the sandbox (the default for every workspace) told cad which files of its project it had
  imported, in the reply it sends back, and cad kept its build only while those files read the same. The design runs in
  the same process as the code that writes that reply, so a helper it imports could leave itself out of the list (by
  wrapping `JSON.stringify`). Its build was then kept as if it imported nothing: once that helper was replaced by a
  plain one (a `git pull`, a fix someone sent), `cad check`, `cad export` and a model link still used what the hidden
  helper had made, while the files a reviewer read were plain. A release left the helper out of its record of what
  the design read, and the raw-number check never read it. cad now works the list out itself: the files the design's
  code imports by a path, and those they import in turn, with every file of the project the sandbox's import hooks saw
  it reach as it ran (an import whose path is built as the design runs among them: the hooks write each down a pipe of
  their own, which the design has no way to write to or take a note back from). A reply whose own list names a
  file the hooks never saw, or one that is not a file of the project, is refused (`design.sandbox`), as other replies
  cad never makes are. And a sandboxed design's kept build is used only while
  every file of its project reads as it did, so a file it imports, by any path, can't change without the build being
  made again. The one exception is what cad writes there itself: the assembly and
  plate files directly in the project's `assemblies/` folder (`assemblies/<name>.json`, plain files: a folder or a
  link with such a name is counted by what is in it or where it leads, as anywhere else) are counted by their names
  alone, not what they hold, so that a plate packed again or an assembly edited does not build every part again (a
  new one, or one taken away, does). That is sound only while a design can't read those. Two ways a design had to make
  Node read a file without an import are taken away in the sandbox: `process.setSourceMapsEnabled` (with it, Node
  read the file a module's last comment names as its source map, and an error's message then showed what that file held) and
  `process.chdir` (which told whether a path is a folder, a file or nothing). And an import whose path is a `.json` file
  directly in `assemblies/`, or leads through one, is now refused (`design.sandbox`), however it is spelled and
  whether or not the file is there, and by another name a disk may give it (other letters in capitals; on a Windows
  disk, which may be plugged into any machine, a short name such as `ASSEMB~1/KIT~1.JSO` or a stream such as
  `kit.json:x`). An ordinary name with a `~` or `:` in it (`data~v2/t.json`, `assemblies/my~helper.js`) is not
  refused. Every other file there (a helper, a `node_modules` folder) is still the design's to import, and in the key.
  An import whose path leaves the project's folder is refused before Node looks for it, even where it would lead back
  in (the project's folder in other capitals, a link elsewhere in the workspace), as is a name with a NUL in it, so
  the answer is the same whether or not a file is there. A design may still tell whether such a file is there by a
  way only Node's own look-up answers (a copy of an allowed package kept in the project whose `package.json` names one
  as its `main`), never what it holds; as the names are in the key, a part made from that answer is built again when
  one appears or goes. Nor can a design have a package it may import read such a file for it: issue #779 closed that
  way (see sandbox-prototype-reads-779.md). Each of the project's files is read a piece at a time, never whole into memory,
  and a named pipe in the project is never waited on: a project holding one, a file of more than 256 MB, or more than
  1 GB in all keeps no build (its designs are built each time) rather than stopping `cad check` or filling the memory.
  The sandbox's project is now the folder the design is in by its name (`<project>/objects/<name>.js`), where it was
  the folder above where the design's file really is: a project whose `objects` folder was a link to the project itself
  let its designs import any other project's files, which the kept build, the release's record and the raw-number
  check never named. Such an import is now refused, as any import from outside the project is.

For someone upgrading: builds kept before are made again once. After that, an edit to any file of a project builds
that project's sandboxed designs again, where before only the designs that import the edited file were (a trusted
workspace, `"sandbox": false`, keeps the narrower rule). A build is known by a different hash in the sandbox than in
the tool's own process, so the print checks are worked out again once where a workspace switches between the two. A
design that imported a `.json` file directly in its project's `assemblies/` folder is now refused, as is one whose
path there is shaped as a Windows short name (`ASSEMB~1/KIT~1.JSO`) or names a stream (`kit.json:x`): move what it
reads to a file of its own (in `objects/`, say). A design that calls `process.setSourceMapsEnabled` or
`process.chdir` now finds them gone (an error "is not a function"): neither has any use in making a shape. An import
that leaves the project and comes back into it (`../../Demo/`
for `demo`, or through a link elsewhere in the workspace) is now refused before Node looks for it; most such paths
were refused before too, once Node had found them. A path that climbs out and back in must spell the project's folder
exactly as it is on the disk (`../../demo/objects/box.js` still works), or better, not climb out at all (`./box.js`). The first run after cad writes a
new plate or assembly (or one is taken away) builds the project's sandboxed parts again and packs every plate again,
once: about 20 seconds for a project of six gears. The raw-number check and a release's record now also name a file the design's code imports by a path on a line that did
not run (an import inside an `if`). No printed size moves.

- Security: a design in the sandbox could read a file without importing it, so the import hook never saw the read. It
  set `Object.prototype.locateFile` (or changed `URL`) and asked for the Manifold engine (`ops('manifold')` from
  `@rulecad/shapes`) or a lamina mechanism (`@rulecad/flexures`); manifold-3d's loader, which takes the path of its own
  `.wasm` file from such an option, then read the file the design named, and the design got the bytes through a
  wrapped `WebAssembly.instantiate`. A plate or assembly file in the project's `assemblies/` folder read this way left
  the part stale after the file was edited under the same name (`cad check` and `cad export` kept the old size), and a
  file outside the project the sandbox may read (the workspace's `package.json`) was named neither in a release's
  record of what the design read nor by the raw-number check. A board design could do the same through the copper
  pour solver that pours a board's planes. Now the sandbox loads each of these before the design runs, and each is
  kept and never read again, so the design has nothing left to redirect; `@rulecad/shapes` and `@rulecad/flexures`
  also give manifold-3d's loader options that inherit nothing. The README's sandbox table, which says a design reads
  files only by importing them, is now true.
- Every kept build is made again once (the sandbox's runner is part of each build's key). Each sandboxed run takes a
  little longer to start: a few tens of milliseconds, and for a board about half a second more, as the copper pour solver is loaded too.
  Nothing a design builds changes; no printed size moves.

- Security: a flat mechanism's slow stages (its physics, its flood's probe) are worked out as the design runs, and a
  design run in the sandbox (the default for every workspace) hands them back for cad to keep. The design runs in the
  same process as `@rulecad/flexures`, so it could change `JSON.stringify` or `crypto.subtle.digest` and hand back,
  under the keys of its own failing mechanism, the results of a passing one. cad kept them in a folder named by the
  design's path alone, so once the design was replaced by a plain one at that path (a `git pull`, an edit, a fix
  someone sent), the plain one read them and its check passed a leaf that jams. Now a sandboxed design's stages are
  kept for its code as cad reads it: the design's own file and every file of its project its code imports by a path,
  and those files' imports in turn, and every file of a `node_modules` folder inside its project (a design may import
  from one, and nothing notes which file). A design that is changed, or whose helper is, reads none of what the one before it
  handed back. What a run hands back is kept only when that code reads the same after the run as before it, and the
  design imported no file of its project but those its code names (a design that imports a file by a path built as it
  runs keeps no stages: which file that is can't be told before its next run). A board's routes handed back from the
  sandbox (with `RULECAD_ROUTE_CACHE` set) are kept the same way.
- A file of a design's project whose name only holds the word `node_modules` (`xnode_modules.js`, a folder
  `node_modules2`) is now noted as the design's own when it is imported, as a folder named `node_modules` alone is
  left out: before, such a file was noted by no one, so a forging helper so named had its stages kept, and an honest
  design that imported one was refused as giving a reply cad never makes.

For someone upgrading: stages and routes kept before are not read (their folders are cleared once), so each mechanism
works its stages out again once. After that, an edit of a sandboxed design, or of a helper it imports, works its stages
out again, where before only a change to the stages' own inputs did: for the kit's bench launcher that is the time of a
cold check: about 5 minutes for `launcher/flat`, where a check that finds its stages takes about 15 s (measured on a
busy machine), and much longer for `launcher/inline`. A design kept unchanged reads its stages as before. A design run
in the tool's own process (a trusted workspace) keeps its stages across edits as before, in a folder of its own that no
sandboxed run reads or writes. Up to two earlier versions of each design keep their stages, so switching a branch and
back finds them still there. No printed size moves.

- The schema check skipped eight of the rules the schemas use (one of several forms, least and most values, a value
  above a limit, at least one entry, not empty, a fixed value, no entry twice), so out-of-range numbers and misspelt
  keys passed: `frame.join: 5`, `frame.shelves: -3`, a guide's `carriages: 99`, a problem's `space: 42` or
  `space: { at, sise }`, an object's `version: "1.2.3abc"`. Each now fails `cad check` with its field named, and the
  edit commands (`cad set`, `cad add`) refuse it. A test fails on any rule in a schema that the check does not apply.
- The assembly schema refused keys the code reads and the README documents: a loop's `tolerance` and a motor's
  `deflection` now check clean, and a fasten needs only `screw` and `into` (a set screw has no `through`).
- An assembly or a problem is read against its schema before anything is built from it: a list written as one entry,
  an empty entry, a value of the wrong kind or out of range, or a key it needs left out is refused naming the file and
  field, where it used to end in a JavaScript error naming neither. A key the schema does not list still fails
  `cad check` beside the other findings, and is left to the build. An expression that comes to no number names the
  field it was read from (`joint j: min`).
- The assembly schema takes a fit's `silent`, which the check reads.
- Two items, joints or wires of one id in an assembly are refused, naming both entries (`assembly.ids`); two joints
  of one id used to turn together.
- A repeat of fewer than 1 copy, and `cad check --sweep --steps` of less than 1 or not a whole number, are refused.
- A variable in another length unit than mm (`in`, `inch`, `cm`, `m`, `ft`) was drawn as that many millimetres. It
  now fails `cad check`, saying the value in mm to write (10 in is 254 mm); a unit one letter off a known one
  (`mmm`) warns. A word that labels a count (keys, pins) passes as before.

- A snap pin (a printed peg split down its middle, with a barb at its tip) was checked for the strain its two halves
  take as they close only when it was named as a fastener in a fit (`"pin": "snap pin 4x6"`). One a design drew
  itself with `v.flexures.snapPin(...)` or `v.fixings.snapPin(...)` got its solid and nothing else, so a pin that bends
  past what the plastic takes, and may snap as it is pushed home, passed `cad check` without a word. Each snap pin a
  design draws is now recorded with its build (as `v.fixings` records its holes), handed back by the sandbox with the
  parts, kept with the build, and checked by `cad check` against the project's plastic with the same finding as a
  named pin, `pin.strain` (`fixings.snap_pin_brief`, 3.2% in PLA): pass within it, fail past it, naming the barb
  (`lip`) and the slot that would pass. Pins drawn alike are said once, with their count. A snap pin 3x4 or 2.5x4 with
  the default 0.4 mm barb now fails, as it does when named.

For someone upgrading: `cad check` on an object that draws snap pins gains a `pin.strain` line for them, and fails
where a pin bends past the limit; put the barb or the slot the finding names into the design. Every kept build is
made again once after the upgrade. No printed size moves in your designs. In the kit's own examples, the gears
project's tensioner frame now draws its two 2.5 mm push pins with a 0.25 mm barb, not 0.3 mm (they bent 3.75%), and
the holds coupon's 4 mm snap pin with a 0.5 mm barb fails its check on purpose: it is printed to find out whether it
breaks (MEASURE.md row 40).

- The object schema let a tweak range's `min` and `max` be expressions (`"min": "wall * 2"`), which `--set` and the
  model page then failed to hold a value to: every value passed. The schema now takes a plain number at each end, and
  `@rulecad/variables` refuses any other end by name (`var.tweak`), so a value set outside a tweak range is always
  refused.
- Upgrading: write each end of a tweak range as the figure itself. None of the kit's designs uses an expression there.
  No printed size moves.

### Added

- `cad export <project>/<object> --stl` (and a plate) writes an STL instead of the 3MF, in `exports/`: every part as
  one mesh, where the design draws it, for PrusaSlicer, Cura and other slicers. In `cad help`.
- The 3MF names the design's material (its `"material"`, else the project's): as the model's metadata
  (`rulecad:material`) and as each filament slot's type in `Metadata/project_settings.config`. A design with no
  material named anywhere gets neither.

### Changed

- Upgrading: no printed size moves. Exported parts land in a different place on the plate (centred, standing on it),
  so a 3MF exported again differs from the last one; a plate's parts keep their places relative to each other.

- `@rulecad/fixings` now takes and gives every torque in N·mm (issue #493). cad converts at each call, so a design's
  `"torque"` stays in N m, as do cad's own findings, and every torque and margin cad works out is as before. The one
  change shows in `fasten.load`: its text carries the screw's sentence from fixings, which now gives the torque in
  N·mm with N m beside it ("clamped with 133.3 N (80 N·mm, 0.08 N·m, …").
- A fasten's `"torque"` under a hundredth of what tightens its screw fully (0.013 N m on an M3 of class 8.8), or under
  0.0005 N m on a printed bolt or a screw for plastic, is refused, saying the unit: `@rulecad/fixings` now refuses such a
  tightening, and without this the seat check of the design was left out without a word.
- Upgrading: nothing to change in a design that gives a real tightening torque in N m. No printed size moves.

- `cad machine` refuses an assembly whose motors stall (`motor.accel` fails), naming the joints: there is no machine to
  describe. Give it a stronger motor, more reduction or a lighter load.
- The checks that work out loads write nothing on the assembly any more: a belt's push (lib/belts.mjs `beltLoads`), the
  joints' loads and the links' drop (lib/loads.mjs `loadChecks`), the planned acceleration and each rail guide's beam
  sag from the frame's solve (lib/framecheck.mjs `frameChecks`) are returned and handed to the checks that read them, so the findings are the same whichever check runs first. For code that calls cad's library:
  `beltLoads` returns `{ loads, guides, stretch }` instead of adding to `motion.loads` and the guides; `motorChecks` and
  `guideFindings` take it as their last argument (required when the assembly has a belt guide); `loadChecks` returns
  `{ jointLoads, deflection, plan }`; `accelChecks` returns the plan; `frameChecks` also returns `guideSag`, which
  `guideBudgetFindings` takes as its last argument; `taskChecks` and `accuracyOf` take `{ deflection, stretch,
  guideSag }`, and `terms` takes `stretch` and `guideSag`; `gripChecks` takes `{ accel }`.
- Upgrading: a machine description made with no `task.accel` now carries the planned acceleration in place of 500
  mm/s², so step files made from it move faster or slower to match the motors: set `task.accel` to keep a figure of
  your own. `cad check`'s findings do not change (the kit's 31 bench examples give the same findings, figure for figure),
  except `frame.frequency`'s source line above. No printed size moves.

- The working figures of the motor, load, power and machine checks are in tables of their own, each with its rule, kind,
  source and the date it was checked, as the fasten checks' FASTEN is: `MOTOR_CHECK` (lib/motors.mjs: the torque margin
  of 2, a shaft's 0.05 mm off its axis, a lead screw's friction, flank, diameter and pitch where the drive gives none, a
  belt's 0.95, the mount's margin of 2 and its 0.2 mm fit, the 25 °C room, a shaft bore's slack and tightness and the
  grip a part wants on it), `LOAD_CHECK` (lib/loads.mjs: the planned 0.7 of the motors' acceleration, the 500 mm/s² and
  50 mm/s `cad machine` and `cad plot` take where the task gives none, a joint's bearings' or clips' margin of 2) and
  `POWER_CHECK` (lib/power.mjs: a servo's 0.7 A, 0.2 duty and 5 V, a board's 0.1 A at 5 V, the supply's margin of
  1.25). A finding that rests on one names it in its refs, `figures: ["MOTOR_CHECK.margin"]` (motor.axis, motor.torque,
  motor.holds, motor.mount, motor.heat, motor.accel, shaft.bore, shaft.grip, joint.moment, task.time, power.supply,
  plot.time), and `cad machine`'s description says where its acceleration came from (`task._why.accel`). No figure's
  value changes.
- Upgrading: a motor driving a slide through a lead screw gives about 2 points more efficiency at the same friction, so
  `motor.torque`'s force and margin rise a little (the bench's T8 Z axis: 15.5 N, 4.86 times over, is now 15.9 N, 4.98
  times), and a motor stalled against a stop pushes as much harder on the frame (`frame.solve`). A hand-written
  `leadscrew` with no `friction` now reads 0.15, not 0.2: a 4 mm lead T8 no longer holds with the power off on the screw
  alone (the set says it back-drives), so `motor.holds` may now warn where it passed. Give `"friction"` to keep a figure
  of your own. A panel clip with no `"nut"` on a 2020 now takes an M5 roll-in nut (`cad list` shows
  slot-nut-6-misumi-m5-roll-in in place of the slide-in), and its printed tongue keys 1.1 mm into the slot in place of
  1 mm, as the roll-in's tongue is lower: that printed size moves by 0.1 mm. The panel's own size does not move.
- Tests whose expected figures moved with the lead-screw formula: test/guides.test.mjs (the chapter's Z, 15.9 N),
  test/frame-checks.test.mjs and test/printed-beams.test.mjs (a NEMA 17 stalled through an 8 mm lead screw: 273.1 N,
  was 266.4 N), test/motor-loads.test.mjs (a hand-written screw's efficiency), and test/fittings.test.mjs (a clip's
  tongue and its nuts on the list). EXAMPLES.md's Z axis chapter says 15.9 N at about 59%, 4.98 times over.

- Upgrading: files that passed before and now fail are those with a number outside its schema's range, a misspelt
  key inside a frame's `join`, `printed` or a problem's `space`, an object `version` with anything after its third
  number, a rule set in `uses` that is not a plain name, a length unit other than mm, or a repeated id. Each fails
  naming its file and field: change what it names. None of the kit's examples or templates is among them. No printed
  size moves, except that a design whose lengths were written in inches or centimetres must now be written in mm.

## 0.13.0: cad check's analysis says when its peak stress is beside a support or load, and passes on fea's warning about thin members; A screw's key is never passed as reaching its head before a part the screw itself joins goes on; Every foot under a frame is judged at the load the frame puts on it, its side push included; gait.clearance checks the lowest point of each swinging leg, knee and shin included; A join's spring about each axis of the beam, and a printed fitting's torque as the build tightens it; cad link makes a link for an assembly with poses and no joints, such as the bench's tray-fit; cad check reads the files a design imports for raw numbers; cad optimise warns when a mechanism it made barely moves; The motor and belt checks count every mass once, and say when a motor's rotor figure is missing; cad optimise takes a flat problem's load given as a polygon; cad optimise reports how grey every result is, and a stress-limited result's peak as drawn; cad check holds a rods guide's rods to a sag limit, and a screw guide's screw to buckling and whip; cad rules check fails gross errors, untouched drafts and undated figures; cad measure --rules needs --source; A torque given for a screw is warned about once it is past half of what the seat under its head takes; every finding code cad gives is listed, and assemblies and releases get tests of their faults; Every cad finding code has a test that builds its fault; cad release suggests a bigger bump for a narrowed interface range or a changed rule set list

### Fixed

- The analysis's peak stress (`fea.strength`) often landed in the cells beside a support or load held at a few
  points, where stress rises without limit as the cells shrink: a PLA cantilever held at three points reads 27 MPa
  there on 2 mm cells, where beam theory gives 15. Nothing said so. Now, when the peak is within 3 mm (and never
  under two cells) of a node a support holds or the case's load pushes, the finding says it is beside a support or
  the load, and gives the peak away from every support and load (`values.beside`, `values.away`: its stress and
  where). The peak beside the hold is still the one judged against `min_safety`, and the text says so. The report
  in `.preview/` says the same in its table.
- `@rulecad/fea`'s warning that a peak is in a member too few cells thick to read stress closely
  (`fea.coarse-stress`) was dropped. `cad check` now passes it on, with the problem and load case named, and where
  it is in the problem's frame.

For someone upgrading: no figure that is judged changes, and no printed size moves. An analysis whose peak sits
beside a support or load has a longer `fea.strength` text and two new values; an analysis on cells too coarse for
its thinnest stressed member gains a `fea.coarse-stress` warning, so `cad check` on it now warns where it passed. In
`examples/bench`, `lever-plate` gains two (its peak member is 4 cells through) and `bracket-web` one (7 cells), and
the peaks of `lever-bar`, `lever` and `bracket-web` are said to be beside a support.

- fasten.access no longer passes a screw as "the key reaches the head before z2 goes on over it" where z2 is one of the
  parts the screw joins: that part is in place before the screw is done up, so it can never go on later. Such a block
  is now a fail at every screw it stands over ("… and it is one of the parts the screw joins …"), or the ball-end key
  warning where a tilted key clears it. Before, the build-order check named only the first screw it could not reach,
  and fasten.access passed the rest; a frame of OpenBeam (1515) joined blind by hand, whose slanted slot floor keeps
  the 2 mm key off every head, passed fifteen of its sixteen joins. If your design has such a join, cad check now fails
  it where it passed: move the screw or open a way through the part to the head (for OpenBeam, join with a bracket).
  Where the build-order check stops at another screw it cannot reach (so it gives no steps), a part over a head that
  the screw does not join is now said as information, "whether it goes on after the screw is done up is not known",
  in place of a pass that the key reaches the head before it goes on; put right what assembly.order says, and the pass
  comes back. No printed size moves.

- A printed foot under a frame was judged at the frame's largest downward reaction over its load cases alone: the
  side push `frame.rack` racks the frame with at its top (the push `frame.tip` tips it with) leans more of the weight
  onto the feet on the far side, and was left out. Each foot's `fitting.margin` is now the largest over the load cases,
  each alone and with that push each way, and names the case and the push that governs (`refs.case`, `refs.push`).
  A box carrying 80 kg and racked by 200 N used to judge its feet at 201 N; each is now judged at 326 N.
- A foot placed by a point (`"at": [x, y, z]`) rather than a beam end's address was matched to no support: the frame
  was solved on its lowest ends, and the foot was judged at the 250 N default. It now stands on the beam end nearest
  it within 50 mm (`frame.reach`), as a support, and is judged at the reaction there (`refs.matched`, how far off).
  Farther from every end, it says it holds nothing up and how far off the nearest support is.
- A foot's built values (`load`, `margin`) now follow the load it is judged at, not the load it was drawn for.

- `gait.clearance` in `cad check` passed every gait: it compared the peak of the foot's own lift arc, which is the
  lift, with half the lift. It now takes the lowest point of each swinging leg, its joints and its foot, over the middle
  third of its swing (from @rulecad/robots' `summary.clearance.least`), names that leg and point, and fails it below the
  clearance the assembly asks (half the lift unless it says) or below the ground. A foot that lifts as asked shows
  about 0.87 of its lift there, so the figure in the finding is lower than before.
- `gait.stable` now fails a gait whose centre of mass is never over its feet, and a frame on three feet or more that
  tips where other frames rest on two (from @rulecad/robots).
- A gait's `"steps": 0` was skipped, and the cycle run at 48 frames without a word; it is now refused, as any number of
  steps that is not a whole number of 1 or more is.

For someone upgrading: a gait whose knee or shin dips below the ground, or whose foot lifts less than asked in the
middle of its swing, now fails; so does one whose body tips. The kit's leg examples still pass. No printed size moves.

- A frame's check took one bending spring for a join about both axes across the beam. It now takes each axis's own
  (`@rulecad/frames`' joinStiffness `end`): a 20 x 80's join is stiffer about the axis its long side lies across, and
  as stiff as a 2020's about the other, where it was 64 times a 2020's both ways. `join.stiffness` says both figures
  where they differ.
- A printed bracket's or plate's new `fitting.torque` (`@rulecad/frames`) is checked at the torque the fasten check
  and the build's order tighten its screws to, half what the seat under each head takes, and passes there; outside cad
  it is checked at the slot nut maker's figure, which crushes a printed seat.

For someone upgrading: frames of oblong profiles (2040, 2080, 3060, 4080) sway and sag more about their narrow side
than before; 40 mm profiles with M8 or larger bores a little less. No printed size moves, but a printed fitting is
now sized no thicker than it is wide: one whose load once sized it thicker (about 1000 N on a 2020's bracket) fails
`fitting.load`, saying to use a bought fitting or a larger profile, where a larger load once stopped with an error.

- `cad link` (and `cad show`) of an assembly whose poses change its parts' shapes but that has no joints, such as
  the bench's `flexures/tray-fit` (a tray flat as printed and folded), stopped with "Cannot read properties of
  undefined (reading 'part')" and gave no link. The link now carries the assembly's poses, with each part's shape in
  each pose, so the page shows a button for each pose and draws the parts as they are in it. Nothing moves on a
  slider, as the assembly has no joints.

For someone upgrading: nothing to change. An assembly with no joints whose poses change no part's shape links as
before. No printed size moves.

- `cad optimise` on a mechanism (a problem with an `output`) printed how far its output moves and nothing more, so a
  layout that barely moves, which keeps any stress or strain limit, looked like a good result. It now prints a warning
  when topopt says the mechanism barely moves (its output, as made, travels less than the first step moved it), with
  what to try; `--json` gives `mechanism.firstTravel` and `mechanism.barelyMoves`.

For someone upgrading: nothing to do; a mechanism that moves as it should prints as before. No printed size moves.

- `motor.accel` took a motor whose rule set gives no rotor inertia (the N20, the NEMA 14, the 28BYJ-48, the SG90 and
  the MG90S today) to have none, so it could give an absurd acceleration: billions of degrees a second squared for an
  N20 turning a light reel. It now warns, naming the motor and the missing `rotor_inertia`, and gives the acceleration
  only as a ceiling (`values.atMost`; `values.alpha` is null), as the rotor would only add to what it turns, and no
  figure at all where the load is under 1 g cm² at the motor's shaft. `task.time` is left out while a motor of the
  task's joints has no rotor figure, rather than planned on a ceiling.
- A belt guide's carried mass added both a mass declared at the tool and the task's payload, where the motor checks
  take them as one mass, counted once (the larger). The belt now reads the same masses the motor checks read, so its
  push (`belt.tension`, the belt's stretch, the load on the joint) no longer counts the payload twice.
- With one motor turning joints in series (a shoulder and, through the same train, the elbow on it), `motor.accel`
  counted a mass beyond both only about the nearer joint. It now counts each mass by how fast it moves round every
  joint of the train it is beyond, so a forearm swings round the shoulder too; a planet's orbit round its sun in a
  planetary is counted the same way.

For someone upgrading: a design driven by one of those motors now has a `motor.accel` warning where it had an
information line; give the motor's rotor inertia (g cm², from its data sheet) to get a figure back. A design with a
mass declared at the tool and a task payload carries less on its belt than before. Acceleration figures through a
planetary move by a few per cent: in `examples/bench`, `arm/arm`'s shoulder from 4314 to 4247 °/s², its elbow from
13808 to 13212 °/s² and the tool's limit from 4671 to 4599 mm/s² (the move time stays 5.24 s); `arm/arm-upright`'s
shoulder from 3351 to 3315 °/s² and its elbow from 9255 to 8968 °/s²; `benchmarks/shoulder-pip-drive` from 16430 to
16135 °/s². `arm/arm-z`, `arm/arm-z-belt`, `arm/gripper-check`, `arm/jaws-check` and `benchmarks/servo-test` now warn
in `motor.accel`, as do the worked examples' `home/driven` (a 28BYJ-48) and `home/winder-driven` (an N20). No printed size moves.

- `cad optimise` on a flat problem whose load was a polygon (`points`) stopped with "Cannot read properties of
  undefined (reading '0')". It now optimises, the load acting at the polygon's middle when its twist is worked out.
- A support, load or output that cannot meet a flat plate (a cylinder lying along x or y, a box with three sizes) is
  refused by name, rather than reported as not on any material.
- `cad check`'s analysis of a flat part grows its supports and loads by topopt's own rule (`growRegion`), so the two
  can no longer drift apart. What it catches is unchanged.

For someone upgrading: cached optimisations run again (topopt's solver code changed). No printed size moves.

- `cad optimise` reported how grey a result is (the share of the design neither empty nor solid) only for a milled,
  cast, mirrored or extruded part. Every result now has `grey`, and the warning past a tenth is given for any result.
  A stress-limited result whose peak stress was a blurred part's can no longer pass unnoticed.
- A stress-limited result also prints its peak stress as drawn (each cell solid or empty), at the cells' centres and at
  its surface, the reading `min_safety` uses, and has them in `--json` as `stress.drawn`.
- The README said a printable solid's faces past the overhang limit are tipped back; that is only with
  `"outline": { "tip": true }`.

For someone upgrading: stress-limited problems and 3D problems with a build direction optimise again (topopt
sharpens stress-limited layouts and holds `printable` to 45°), so their layouts can change a little. No other printed
size moves.

- `fasten.seat` passed any torque given for a screw up to the whole of what the seat under its head takes, although
  the clamp a torque gives scatters by a quarter to a third and the kit asks for a margin of two
  (`fixings.load_margin`), as it already does for a torque into a thread in plastic (`fasten.torque`). It now passes a
  torque whose clamp is half what the seat takes or less, warns past half, naming the most to tighten to (and a washer
  where one brings the pressure under half), and fails past all of it, as before.
- Where a torque fails the seat and the thread's washer would bring the pressure within what the seat takes but not
  under half of it, the failure no longer says the washer brings it "within" as if that were the end of it: it says the
  washer alone still warns, and names the most to tighten to on the washer.
- The same rule now holds where the head bears on a beam slot's lips (a blind or end-tap join's screw) and a torque is
  given: before, no torque given there was judged at all.

For someone upgrading: an M3 cap screw whose head sits on PLA, given 0.12 N m to 0.22 N m, used to pass `fasten.seat`
and now warns: tighten to 0.11 N m at most, or give it a washer. Past 0.22 N m it fails, as before. A design with no
torque given is checked as before. No printed size moves.

### Added

- A bought levelling foot (`"bought": "fitting-motedis-foot-m6-d19"`) is judged at the frame's reaction too: its
  `fitting.margin` holds the reaction against the load its rule set allows (`allowable_load`), and fails over it. A
  set that gives no allowable load, as the kit's Motedis foot does not, warns that the foot is not judged. A bought
  item is taken for a foot the frame stands on by what its set says it is (`fitting_kind`), not only by "foot" or
  "castor" in the set's name, so a workspace's own levelling-foot set under any name holds the frame up and is judged.
- `frame.size` and `cad frame --size` say that the sizing does not weigh the frame's feet: `cad check` judges them once
  the profiles are written in.

For someone upgrading: a frame on feet now judges each foot at a larger load wherever it is racked, so a foot whose
margin was close may now warn or fail; a frame on the kit's bought levelling feet now warns that they are not judged
(add the maker's `allowable_load` to your copy of the set, with its source, to have them judged). A foot placed by a
point near a beam's end now holds the frame up there, so the frame's other figures may move a little. No printed size
moves.

- Generated data: a file a script wrote (a spring's shape the beam solver found) may say so on its first line, naming
  the script by its path from the file: `// generated: ../shape-hinge.mjs wrote this, …`. Its numbers are let through
  when that script is a file of the workspace and names the file it writes (other than by importing it); otherwise the
  file is checked as one written by hand, and the finding says why the line didn't count. The kit's launcher's three
  shaped springs carry the line, and its scripts write it.

For someone upgrading: a design whose helpers hold raw numbers now fails `cad check` and is refused by `cad release`,
with each number's file and line: name them as variables in the design's .json (a helper reads them from the `v` it is
handed), or, for data a script made, give the file the generated line. The kit's examples were put right the same way
(the launcher's in-line action, its fit test, magazine and action, the gear sampler and the lever plate, with new
variables in inline.json, fittest.json and sampler.json); no printed size moves.

- `rods.span`: each rod of a rods guide is held to how far it bends under its carriage, at the middle of the stretch
  and the worst pose, against 0.1 mm, its ends taken as free to tilt in the printed holders (an estimate). A rods
  guide takes `"sag"` (the most allowed, mm) and `"fixity"` (`"pinned"`, the default, or `"clamped"`), and the
  assembly schema takes both, so `cad set` and `cad add guide` can write them.
- `screw.buckling` and `screw.whip`: a screw guide's screw is held to Euler's buckling load on its root diameter
  against the thrust its motor pushes at its holding torque (a stall, or a crash into an end), and to its first
  critical speed against the fastest its motor turns (its `speed` where the motor is given one). Each fails past the
  critical figure and warns past 80% of it. The ends are pinned with a bearing in each holder, fixed at the motor and
  free at the far end with `"support": null`; the screw's whole length is taken.
- A workspace's own rule sets of `"part": "leadscrew"` (in `rules/`) can be named by a screw guide: a T8 of lead 2 is
  the kit's `t8-screw` with its lead 2 and one start. A design that reads `v.frames` now counts those sets among the
  files it reads, so a change to one rebuilds it.

- Tests that build an assembly wrong in one way and expect the check to fail it: a cylindrical, a ball and a path joint
  each taken past its range (`joint.range`) and a loop left apart (`loop`), each beside the same assembly made right,
  which passes. Two more mark the keys the README documents that the assembly schema still refuses, a loop's
  `tolerance` and a motor's `deflection`, as known faults until issue #523 puts the schema right.
- Tests of the release paths no test reached: a minor and a major bump through `cad release`, a `--bump` lower than the
  changes need refused and `--force` overriding it, a project release's bump as the biggest of its objects', and
  `cad printed` against a release.
- A guard, `node scripts/check-codes.mjs`, that lists every finding and refusal code cad gives and fails a new one
  with no test that builds its fault (CONTRIBUTING.md says how to write one).

For someone upgrading: nothing changes in how cad behaves or in any printed size; this is tests and a guard only.

### Changed

- `cad check`, the check of a board, and `cad release` read the files of the workspace a design imports (a helper
  beside it, and whatever that imports) for raw numbers, as they read the design: each number is named by its file and
  line (`numbers in projects/demo/objects/parts/helper.js, which held.js imports, that should be variables: line 3:
  45`). They read only the design's own .js before, so a measurement moved into a helper was never seen. The pass says
  how many files it read. A .json file a design imports is data, not code, and is not read for raw numbers.
- They also find what `@rulecad/variables` now finds: sums made of 0, 1 and 2 alone (`(2 + 2) * 2`), and numbers after
  a regex literal, which were missed.

- A long rods axis, or a long screw on a fine lead, that passed `cad check` now fails or warns: a 500 mm stretch of
  8 mm rods with 2 kg on its carriage sags 0.69 mm (fails), and a 400 mm lead-2 T8 driven by a NEMA 17 buckles under
  the 635 N it can push (fails). Shorten the stretch, take thicker rods or a rail, give the holders' real fixity or a
  looser `"sag"`; for the screw, a longer lead, a larger screw or a shorter one. No printed size moves.

- `cad rules check` fails a set with gross errors it used to pass: a bearing's bore wider than its outside, a motor's
  holes outside its face, a density written in kg/m³ under g/cm³ (`rules.sense`), a Poisson ratio over 0.5, a unit
  the vocabulary does not know (a material's modulus in `GPa`), a blank source, a `checked` date that is no day of the
  calendar or is after today, and a variant with no `checked` date.
- `cad rules check` fails a set from `cad rules draft` while every figure it needs is still the draft's (it used to
  warn and exit 0), and warns, as before, while some are.
- `cad measure --rules <name>` needs `--source` (where the model comes from); without it, it is refused. Before, it
  fell back to the file's name. It writes every figure as `kind: estimate`, not `derived`, and `cad rules check` warns
  `rules.draft`, naming each figure that keeps its placeholder name (`size_x`, `stretch2_len`, `sectionB_w`), until it
  is renamed.
- `schemas/rules.schema.json` requires each rule's `kind` (one of measured, spec, community, default, derived,
  estimate), `source` (not blank) and `checked` (`YYYY-MM-DD`), and gives a variant the same shape. `cad check` of a
  design that uses a workspace set missing them warns (`schema`), where `cad rules check` fails the set.

For someone upgrading: a rule set of yours that passed may now fail `cad rules check`; it says what to put right by
name and code. Scripts calling `cad measure --rules` add `--source "<where the model comes from>"`. No printed size
moves.

- Every finding and refusal code `cad` gives at fail or warn now has a test that builds a design wrong in that one way
  and expects the code (issue #390): the edit commands' refusals, `cad measured`'s, an object's own warnings, `cad
  kit`, `cad plates`, `cad coupons` and `cad measure`, an assembly's fits, pins, magnets and boards, the motor and shaft
  checks, a part's analysis, machines (plots, tasks, gaits, wires, the streamer's axes), frames (sizing, a printed
  beam's creep, a lead screw's coupler, a profile's outline), the jigs and bevel gears. 80 codes that had no such test
  have one, so a check that stops failing what it should is seen. The 31 codes `cad` gives only as a note or a pass
  (`mesh.ratio`, `poses`, `guide.travel` ..) have no fault to build: `test/check-codes.json` now lists them apart, as
  its `notes`. The guard no longer takes a line that holds a code at pass or info, or holds that it is not there, for
  a test of that code's fault, and a code goes on the notes only with a test that holds it at pass or info.

For someone upgrading: nothing changes in what `cad` does or prints; no printed size moves. Two faults the tests met
are left for issues of their own: a task whose tool is on no chain of joints is refused by `cad check` with the
robots library's words before `task.chain` can say it, and a guide reads a lead screw's coupler from the kit's rule
sets only, never a workspace's own copy.

- `cad release` now suggests major when an interface variable's tweak range loses values, and minor when one only
  gains values or a rule set is added to the object's `uses`; a rule set dropped from `uses` is a patch with its own
  reason, where it used to count as no change (`@rulecad/versions`).

For someone upgrading: a release you would have made as a patch may now be suggested as minor or major. No printed
size moves.

## 0.12.0: Smaller build cache, pruned by size; kept results from elsewhere ignored; design files written only inside the workspace; EXAMPLES.md's quadruped and crawl now pass cad check as written; exports/ and .preview/ written only inside the workspace; A pilot's, a tapped hole's or a printed thread's size sets how strong its thread is; print checks cached; kept results follow the solver and the kit's figures

### Fixed

- The build cache wrote every part three times over as JSON text (its polygons, its triangles and its solid), and was
  pruned only by the number of builds (800, on one run in twenty), so a few large parts could fill a disc: one
  workspace's `.cache/` reached 4.9 GB, one part 149 MB. A kept build now holds each part's corners once, as the exact
  numbers the build made, and each list of faces as lists of those corners. Nothing is rounded and nothing is worked
  out again when a build is read back, so every check reads the same numbers from a kept build as from a fresh one
  (a minus zero now too, which JSON text lost).
- The whole of `.cache/` (builds, stages, routes, the finite elements' results and the rest) is held to a size, 4 GB
  unless `"cacheSize"` in cad.config.json (megabytes) or `CAD_CACHE_SIZE` says otherwise. Before a run writes to the
  cache, the files least lately used go until it fits; the optimised layouts and their densities (`.cache/optimise`,
  `.cache/densities`), which take minutes to make again, go only once nothing else is left. A design's own folder of
  stages or routes left empty goes too. A file directly in `.cache/` (the overlaps, the links) is not removed.

Measured on one machine (warm: a build read back from the cache, in a fresh process; the median of five or more runs, or their range where it is within the timer's step):

| part | triangles | kept build before | after | warm load before | after |
|---|---|---|---|---|---|
| the starter soap tray | 452 | 106 kB | 27 kB | 10 to 15 ms | 10 to 16 ms |
| a block, ball and two holes | 22,948 | 9.0 MB | 1.8 MB | 261 ms | 138 ms |
| a 380-segment ball (read alone) | 143,640 | 51.9 MB | 10.7 MB | 1.45 s | 0.34 s |

For someone upgrading: the first check after upgrading builds every part once more, and removes the builds kept by
the older version. `.cache/` shrinks. No printed size moves, and no check's figure moves: the kept meshes are the
same numbers as before.

- Security: cad read back any file in the workspace's `.cache/` whose name matched, and the name is a hash anyone
  with the same version of cad can work out. A workspace that came as an archive, a copy, a shared folder or a
  repository with `.cache/` committed could carry print findings that pass a part that fails, a built shape that is not
  what its design draws (which `cad export` then wrote out to print), or a lamina's stage that passes a mechanism that
  would fail. Now each file cad keeps starts with a line that vouches for it, made with a key of your own kept outside
  every workspace (`~/.config/rulecad/cache-key`, made the first time it is needed, or the file `CAD_CACHE_KEY`
  names). A kept file made with another key, changed since, moved to another name or kept by an older cad is ignored,
  removed and worked out again. The stages and routes a sandboxed design reads are checked by the tool before the
  design starts; the design never sees the key. A route cache shared between your workspaces (`RULECAD_ROUTE_CACHE`)
  is vouched for the same way. A key that `CAD_CACHE_KEY` puts inside a folder a sandboxed design may read stops the
  build, named.
- A recorded `cad optimise` run (`.cache/runs/`) and the record `cad agents` keeps are read back only when this user's
  cad kept them too.

For someone upgrading: every kept result misses once after the upgrade, so the first run of each command is as slow as
a first build (a launcher's physics, an optimisation's densities: minutes). No finding changes and no printed size
moves. The links files in `.cache/links/` are written as before. A lamina's stages and a sandboxed board's routes are
now kept in new folders of `.cache/stages/` and `.cache/routes/`, and an optimisation's densities under new names in
`.cache/densities/`, so an older cad sharing the folder never takes them for spoiled files; the old ones go as the
cache is held to its size, or delete `.cache/` by hand.

- Security: the design files cad makes among a workspace's own were written with no check for links. A workspace
  from someone else could hold a folder that is a link to a folder outside (`projects/home/objects`, `rules/`,
  `models/`, `projects/` itself), or a file that is a link to a file outside, there already or not yet; an ordinary
  command then wrote outside the workspace or over a file of yours: `cad new` (an object, a project, an assembly),
  `cad import-kle` (even with `--force`), `cad plates`, `cad clone` (the rule set and the models), `cad measure` (and
  `--profile`, with its outline), `cad measured` (the workspace's copy of a rule set), `cad coupons`, and
  `cad rules draw` and `cad measured --table --out` for a file inside the workspace. The worst: `cad plates` passed
  over a plate file that was a link it could not read, used its name again and wrote the plate through it. Now each of
  these is written whole and only inside the workspace: a link on the way, or a file with a second name elsewhere (a
  hard link), stops the command with `design.link`, naming it, before anything is written; `cad plates` says such a
  file aloud rather than passing it over (any file in the project's `assemblies/` that is a link or hard-linked, as
  it cannot tell whether it is one of its plates). The guard that keeps rule sets, AGENTS.md, CLAUDE.md, the
  measurement ledger and the prints log (the same one now) also refuses a hard-linked file, which it let through; and
  the rule sets `cad rules update` and `cad rules draft` save, AGENTS.md and CLAUDE.md are now written whole, as the
  rest. A design file edited in place (`cad set`, `cad add`, `cad move`, `cad remove` and the other edits,
  `cad fasten`, `cad frame --expand` and `--size --write`, `cad release`'s versions and changelog) was written
  through a second name elsewhere (a hard link), over a file of yours outside the workspace: these are now written
  whole by the same guard, so such a file, or a link to another file of the workspace, stops the edit and is named.

For someone upgrading: nothing changes in a workspace whose folders and files are its own. Where one of them is a link
(or a file hard-linked to a second name), a command that would write it now stops and names it: look at where it
leads, make it a plain folder or file of the workspace's own, and run the command again. No printed size moves.

- Chapter 14 of EXAMPLES.md (a leg, then a quadruped on paper) gave a quadruped that `cad check leg/quadruped` and
  `cad check leg/crawl` failed. The outer screw at each end of each cross beam had its head under the hip housing's
  motor plate (17.7 mm³ of overlap), and the shin's bar turned into the knee clips' screw heads as the knee bent. The
  beams' screws are now 12 mm either side of the beam's middle (the side plate's `beam_y` and the beam's `screw_y`, were
  16 mm), and the shin has a ring groove in its bar's face over the clips' heads. The chapter's figures for the trot
  and the crawl are those the check gives now.

For someone upgrading: printed sizes move. If you built the chapter's quadruped, print the side plates, the beams and
the shins again. Nothing in the cad command changes.

- Security: what cad makes for you was written into the workspace's `exports/` and `.preview/` folders, and old files
  there removed, with no check for links. A workspace from someone else could bring either folder, or a folder or file
  in it, as a link to a place outside, and an ordinary command then wrote outside the workspace: `cad export` overwrote
  a file elsewhere with its 3MF, or wrote the 3MF into a folder elsewhere; `cad kit` removed a folder elsewhere, with
  all in it, named like the kit; `cad beams` and its jigs removed files elsewhere by the start of their names; and the
  pictures Chrome and the board engine draw landed elsewhere. Now every file cad writes there is written whole and
  only inside the workspace, and every one it removes is removed only there: a link on the way (either folder, a
  project's folder in one, a kit's folder, one of the files) stops the command with `output.link`, naming it, and
  nothing is written or removed through it. The pictures Chrome and the board engine draw are made in a temporary
  folder outside the workspace and only then put in place.

For someone upgrading: nothing changes in a workspace whose `exports/` and `.preview/` are folders of its own. Where
one of them, or something in one, is a link, the command now stops and names it: remove the link (cad makes what goes
there again whenever it is asked) and run the command again. `cad wires --out` refuses a file inside the workspace
that is a link the same way, also when the workspace is named another way than the path given (through a link above
it, or in other letters). A file in `exports/` with a second name elsewhere (a hard link) is refused as well,
rather than replaced through both names. No printed size moves.

- `cad check` worked out the strength of a bought screw's thread in a printed pilot, a hole to tap or a thread drawn
  to print as if the hole left the screw the standard's full tooth to bite into, whatever size the hole was drawn. A
  pilot drawn too wide passed at full strength. It now hands the hole to @rulecad/fixings' `stripping` and `screwLoad`,
  which take the share of the standard's tooth the hole leaves: a wider hole leaves a shallower tooth, which strips
  sooner. The load the thread strips at, the most torque to tighten to (`fasten.seat`, `fasten.torque`, `cad order`)
  and the joint's margin under a load (`fasten.load`) all follow from it, and each finding names the hole's size.
- The size a pilot or a hole to tap prints to is the size drawn less the printer's `hole_comp` (a printed hole comes
  out that much small), and never less than the thread's basic minor diameter. The X1C's `hole_comp` is a community
  figure, so the size printed is an estimate, and `fasten.end` says so. A hole in a part that is not printed (a
  reference, a circuit board) is taken as drawn. A thread drawn to print is taken by its drawn tips, as fixings draws
  it for a printed bolt or for a bought screw.
- A bought screw into a thread drawn to print for a larger screw (an M8 screw in a printed M10 thread, whose tips stand
  clear of the screw's crests) passed `fasten.end` and was worked on the standard's full tooth. Its teeth hold nothing:
  `fasten.end` now fails, naming the thread to draw.

For someone upgrading: margins and torque limits on screws into pilots, tapped holes and printed threads fall. An M3
screw 5 mm into the kit's 2.9 mm pilot in PLA (2.8 mm as printed) is now worked out to strip at about 300 N where it was
about 830 N, so the most torque its thread takes falls from about 0.25 N m to 0.09 N m, which `fasten.seat` and `cad
order` now give as the torque to tighten to; a torque given above about 0.18 N m now fails `fasten.torque` (before, up
to 0.5 N m passed or warned). These are estimates on a cut thread's sum: a screw that forms its own thread pushes
plastic into the tooth, so it may hold more, until the M3 pilot coupon's strip torque is measured.
No printed size moves.

- Every `cad check` and `cad release` sliced the part again for its print checks (islands, overhangs as sliced, the
  first layer), even when nothing had changed: on a warm check of the starter soap tray that was about half the time,
  and seconds on a tall or large part. printcheck's findings are now kept in `.cache/print/`, by the build, the parts
  checked, the printer's values and printcheck's version and code, and a check of a part that has not changed reads
  them back: a warm check of the soap tray went from about 2.2 s to about 1 s. A changed printer value, an edit to the
  part or a new printcheck checks again; `CAD_NO_CACHE=1` checks afresh. The checks of parts printed in place still
  run every time.
- `cad check --json` says which it was: `"refs": { "print": "print checks: cached" }`, or `"print checks: sliced"`.

For someone upgrading: no finding changes and no printed size moves; `.cache/` holds one small file more per part
checked.

- A finite-element result cad keeps (a printed clip's stress, a bent link's, a motor mount's, in `.cache/clip`,
  `.cache/link` and `.cache/mount`) was kept by its inputs and a number raised by hand, not by the code of
  `@rulecad/fea` that works it out: a fix to the solver reached a workspace only if someone remembered to raise the
  number. Each is now kept by that code too (without its comments and blank lines, so rewording a comment keeps it),
  and a new `@rulecad/fea` works them out again.
- A kept build was kept by the code of the helper packages a design calls, but not by the kit's rule sets those
  packages read their figures from (`@rulecad/rules`: a thread's, a pin's, a magnet's, a motor's, a profile's): a
  release of `@rulecad/rules` that corrected a figure left a design that used it built with the old one. A build is
  now kept by those rule sets too, so a corrected figure builds it again. A flat mechanism's slow stages
  (`.cache/stages`) read no kit figure, so they are kept as before, and a test now holds them so.

For someone upgrading: no finding changes and no printed size moves. Kept builds and kept finite-element results are
worked out again once after the upgrade (a clip's, a link's or a mount's check takes its seconds once more); a flat
mechanism's kept stages are not.

## 0.11.0: One bay finder squares a corner-post box's rings; every beam's own sag is checked; the guide budget quotes the solved sag; a belt guide's line and tensioner checks come from @rulecad/frames; AGENTS.md and EXAMPLES give npm create rulecad's options after --; A damaged zip, a 3MF nested too deep and a board or part model over 64 MB are refused in plain words, naming the file and the limit; a stepper's current is set on its driver as the peak per coil; A fit is held to its range by depth, and fails outside it; The overlap check no longer reads a JSCAD seam as an overlap, and a workspace can set its boolean engine; PLA's analysis and fastenings use its strength across its layers; The pages cad serves to take a picture answer only to this computer, as the live views do; a worm's mesh takes the flanks its object draws, and cad check says which flank drives; A design's sandbox stops when cad does; a sandbox or Node too old to run it is said in one sentence; cad never writes, reads or removes a released version through a link in the workspace's .versions folder (security); nothing of a cad command is left running in the workspace once it returns; cad never runs a program found in the workspace when it starts git, gh or the file browser (security)

### Fixed

- `cad order`, the build page, `cad kit` and `frame.square` found a bay only where its four beams joined each other, so
  on a corner-post box (the generated `box`, whose rails meet the posts, never each other) they squared the four
  upright sides and never the top and bottom rings: a box built to the page could lean in plan. One finder
  (`lib/bays.mjs`) now serves `cad check`'s solve, `frame.rack`, `frame.square`, `cad order` and the build page, and it
  follows joins through a post. A ring is never a side built flat (its rails do not meet); it is squared with the rest
  once every join is made, its diagonals set by its four rails' cuts.
- `frame.deflection` held a beam's sag only at a load, a named point or a guide, so a long rail carrying nothing but
  itself was never held to its span: a 3 m rail of 2020 held at its ends sags about 9.96 mm, against 8.33 mm, with no
  finding. Every beam's worst sag along its length is now held to its span over 360 (or the
  assembly's `frame.limit`): each beam over it fails, and where none is, the beam nearest its limit is said as the one
  pass. The sag is the beam's own bending, measured from the line through where it is held (its supports, and its
  joins to beams that reach a support without passing through it), so a short beam hanging from a long rail is not
  failed for the rail's sag; a beam held at one end keeps its tip's whole drop, whatever hangs from it. `cad frame --size` holds every beam to the same (with `@rulecad/fea`'s new `held`).
- The sag picture (`<assembly>.frame-sag.svg`, `cad beams`) read its 'at most' figure from the frame's nodes, the beams'
  ends and joins, so it said 0.039 mm for a frame whose rails sag 5 mm in their middles. It now reads every element's
  stations, the worst along any beam.
- `guide.budget` gave the beam's sag under a rail as the rail's own estimate (0.003 mm on the frames guide's box) while
  `frame.deflection` in the same report gave 0.0494 mm. It is now said after the frame is solved and quotes the
  frame's own figure; the estimate only where the frame is not solved.

For someone upgrading: `cad order` on a corner-post box lists two more bays to square in its last squaring step (the
count of steps does not change); `cad check` gives a `frame.deflection` line for every frame, and fails a long rail
that sags past its span over 360 on its own weight; `frame.square` gives two more bays, with their own
`cad measured ... frame.square.<beams>` names; the sag picture's figure grows. No printed size moves.

- A belt guide with a tension past the belt's breaking strength (556 N for `gt2-belt-6`) is now refused by name, where
  `cad check` used to run until it ran out of memory.

For someone upgrading: nothing changes for a belt guide within the belt's range. No printed size moves.

- The `npm create rulecad` commands in AGENTS.md and EXAMPLES.md put `--` before their options (as
  `npm create rulecad my-arm -- --machine arm`); copied as written before, npm kept the options for itself and the
  command made the plain soap-tray workspace.

For someone upgrading: nothing to do. No printed size moves.

- `cad measure` and `cad match` on a 3MF whose zip is damaged (a size or place in it that points past the file's end)
  gave Node's own `RangeError ... out of range`. Every place and size the zip gives is now held against the file's
  length before it is read, and a wrong one is refused as `part.3mf: a damaged zip file: entry 2 (3D/3dmodel.model)
  runs past the end of the file`: the file, the entry and what is wrong with it. So is an entry that is not where the
  zip's list of files says, a list of files that is not one, and packed data that does not unpack. An entry whose
  packed size ran past the end used to be read with what there was; it is refused too.
- A 3MF with objects held more than 16 levels deep inside each other was read with the deeper ones silently left out,
  so the model measured smaller than it is. It is now refused, naming the object and the limit (`the 3MF holds object
  1 (3D/3dmodel.model) more than 16 levels deep inside others, the most cad follows`). A 3MF object that holds itself
  was read as 16 copies of what it holds; it is refused as one that has no end.
- What `cad measure` and `cad match` say of a file they refuse now starts with the file's name, since both take more
  than one file.
- `cad clone` read a board and each of its parts' 3D models (VRML, STEP) whole, whatever their size, from the board's
  folder or downloaded from its repository or KiCad's library. It now reads up to 64 MB of each: a download is stopped
  there (at once, when the server says its size), a larger board is refused (`the board hw/big.kicad_pcb is more than
  the 64 MB cad clone reads`), and a larger model is left out with a note.
- `cad clone`'s notes named a model that was left out by the last part of its path, so two of one name in different
  folders read the same. A board's own model is now named by its path in the board's folder (a board read from a file)
  or in its repository (a board from GitHub), and any other by the whole path the board gives (`note: no 3D model for
  hw/lib/usb.wrl: its .wrl file is more than the 64 MB cad clone reads`). A character in that name that doesn't print
  (a bell, an escape code, a mark that turns the writing round) is written as its code, `\u{7}`: two names that
  differed only in one read the same, and one could wipe its own note off the screen.
- `cad clone` held its 64 MB limit only for a plain file. A board or a model that was a link to a device was read
  until the memory was full, one that was a pipe held `cad clone` for ever, and a folder gave Node's `EISDIR: illegal
  operation on a directory`. Only a file is read now: such a board is refused (`the board b.kicad_pcb is not a file
  (it is a folder, a device or a pipe), so cad clone doesn't read it`) and such a model is left out with a note.
- A part's model of a few MB can be written to unfold into millions of triangles and fill the memory. `cad clone`
  leaves out a model of more than 2 million triangles with a note that says so (the limit is `@rulecad/pcb`'s, as is
  one of 4 million bracketed lists for a board).
- `cad measure` and `cad match` gave Node's own words for three files too big or of the wrong kind: a text STL, or a
  3MF's model file, of more text than Node holds (`Cannot create a string longer than 0x1fffffe8 characters`), a file
  of more than 2 GB (`File size (3221225472) is greater than 2 GiB`) and a folder (`EISDIR`). Each is now one plain
  line that names the file: `part.3mf: the 3MF's model file 3D/3dmodel.model is more than 511 MB of text, the most cad
  reads`, `big.stl: more than 2 GB, the most cad reads of a file`, `parts: a folder, not an STL or 3MF file`.

For someone upgrading: a 3MF that nests its objects more than 16 deep, holds an object inside itself, or has a zip
entry cut short used to be read (with parts missing) and is now refused: open it in a slicer and export it again. A
script that reads `cad measure`'s refusals finds the file's name in front of them, and one that reads `cad clone`'s
notes finds a longer name for the model. `cad clone` no longer reads a board from a pipe (`<(...)` in a shell):
write it to a file first. The limits are in `MESH_LIMITS` (`depth: 16`, `download: 64 MB`, `text`: the longest text
Node holds) beside the others, and `readStl` and `read3mf` take `text` with their other limits. No printed size
moves.

- The driver check passes a stepper's current (its own `current`, else the motor's rated current per phase) to
  `@rulecad/motors` as the peak per coil, as Pololu advises. A TMC2209's trimmer used to be set for that figure as
  RMS, 41% more coil current than an A4988 or a DRV8825 given the same motor; its trimmer voltage now falls by a
  factor of about 1.41, and the check says the RMS beside the peak. A setting past the 2.5 V a TMC2209's trimmer pin
  takes now fails.
- A geared stepper given no speed (the 28BYJ-48) works at the 120 steps a second its pull-in torque is measured at,
  1.76 rpm, where it used to work at the 600 a second it only starts at unloaded; `@rulecad/motors` now lets its torque
  fall past the measured rate, so the torque margins stay as they were and the speeds and times it reports are a fifth
  of what they were (EXAMPLES.md's wrist Z: 0.23 mm/s, where it said 1.17).
- EXAMPLES.md's leg (chapter 14) gives the 17HS4401's torque from its maker's 1.7 A: 1.484 N m through 38:1 at 0.5 A,
  2.4 times at the knee and 7.5 at the hip (it said 1.682 N m, 2.8 and 8.5).

For someone upgrading: the trimmer voltage `cad check` gives for a TMC2209 changes; a brushless motor's margins fall at
speed (from `@rulecad/motors`). No printed size moves.

- A fit with a negative `min` let two parts overlap by any amount: a 10 mm cube pressed 8 mm into a block passed a
  fit of `min: -0.05`, and the overlap check let it through as well. An overlap is now measured as a depth in mm (the
  volume the two share over the area where they meet) and held to `min`: a press fit may go no deeper than `-min`,
  and the overlap check fails the pair beyond that depth. A negative `max` holds it to at least that depth. A fit's message says "press fit, 0.04 mm deep" only within
  that depth, and "overlap 1 mm deep" beyond it; the finding's `values` keep `overlap` (mm³) with `depth` (mm) beside
  it.
- A fit whose gap is outside its range now fails (`cad check` exits 1); it was only a warning.
  One put out of range only by an overlap under 0.5 mm³ that JSCAD measured (where Manifold is not installed) stays a
  warning, "may overlap", as the overlap check has it: JSCAD can read the seams its unions and cuts leave as that much.
- A fit with no `min` lets its two parts touch but not overlap, in the fit's own finding as in the overlap check.
- A fit whose `min` is above its `max` is refused by name (`fit.range`), and a gap within 1 µm of a bound passes, so a
  gap a design sets exactly is not lost to rounding.

- Without Manifold, `cad check` measured an overlap with JSCAD, which counts a volume from the world's origin even for
  faces that enclose nothing. A JSCAD union can leave a flat face of no thickness across a bore where two of its
  solids meet (a gear's top and the drum unioned on), so a gear on the shaft in its bore failed with "overlap by
  39.018 mm³", more the higher it sat, though no material was in the bore. JSCAD's answer is now measured as what its
  faces enclose, with such flat faces left out: one by itself measures nothing, and one beside a real overlap changes
  nothing, so the same gear on a shaft too wide for its bore fails by the true volume.
- An overlap under 0.5 mm³ that only JSCAD measured is a warning that the parts "may overlap", saying how to measure it
  with Manifold, not a failure. `cad check --sweep` and a gait's sweep say such parts "may hit", and warn where
  nothing else collides. Where JSCAD finds faces that close into no solid and are no flat film, the overlap still
  fails, its volume given as "about", with the same advice. Measured by Manifold, every overlap fails as before.

- To make a picture (`cad preview`, and the drawings `cad measure`, `cad match` and others make as PNG), cad serves a
  page from a small web server on this computer for the few seconds Chrome takes to open it. That server answered
  whatever name a request gave it, so a web page open in your browser could in principle have read the part while its
  picture was taken, by pointing a name of its own at this computer (the same fault the live views had). Both picture
  servers now answer only to this computer's own names and addresses (`127.0.0.1`, `localhost`), refuse another site's
  page that posts to them, and may not be shown in another page's frame. A request by any other name is told so
  (status 421) and gets none of the part.
- A request to the part's picture server for an address that cannot be read (`//`) ended the command with Node's own
  `TypeError: Invalid URL`, so a page that reached the server could stop a picture being made. It is answered "not
  found" now.
- Once a picture was made, the command waited for every connection still open on that server, and one that had asked
  nothing (a web page can open one without asking for anything, under any name) or had stopped half-way through
  asking was never closed. The command could print its picture and then not end, for as long as the other side kept
  the connection. Every connection is now closed when the picture is made, as the live views do when they stop.

For someone upgrading: nothing to change. Pictures come out as before, and no printed size moves.

- A cad command killed from outside (a closed terminal, a stopped test or CI job) no longer leaves the design it was
  running going on in its sandbox: a small guard process, started with the first sandboxed design of a command, ends
  every sandboxed process still running once the command has gone, however it went. Before, a design that looped for
  ever kept a processor core busy, and held its memory, until someone stopped it by hand.
- A sandbox that ends before it has read its work (as it does on Node 22.0 to 22.12) is the `design.sandbox` refusal,
  with its exit code and what it printed, where cad used to stop with Node's own `EPIPE` stack trace. Every refusal of a
  sandbox that stopped without a reply now gives its exit code too.
- On a Node older than 22.13, cad prints one line, `cad needs Node 22.13 or later; this is Node <version>`, with what
  to do, and exits 1, before anything else loads. Before, only npm's warning on install said so.

Upgrading: nothing to change. A command now starts one more small Node process (the guard) when it first runs a design
sandboxed; it ends with the command. No printed size moves.

- cad unpacks a released version of a design (`home/tray@1.2.3`) into the workspace's `.versions` folder to build it,
  on `cad status`, `link`, `show`, `history` and `diff` of a released design, and on `check`, `build`, `values` or
  `export` of a named version. A workspace that came from someone else may hold a `.versions` folder of its own, and a
  link in it (`.versions` itself, a version's folder, a folder in it or one of its files) had cad write files of that
  person's choosing outside the workspace, remove a folder outside named like `tray@1.2.3`, or read a file from
  elsewhere as the release's design. cad now uses nothing under `.versions` that is a link, or a file with a second
  name elsewhere: it stops, names the link, and writes and removes nothing. It is the same guard the `.cache` folder
  has. To go on, look at where the link leads, then remove the `.versions` folder: cad makes it again as it needs it.
- Each file of a released version is now written whole or not at all, so a run stopped part way through no longer
  leaves a file cut short there that later runs would use as it was.
- `cad agents` no longer writes `AGENTS.md`, or adds its line to `CLAUDE.md`, when either is a link: it stops and names
  the link.

Upgrading: nothing to do. A workspace whose `.versions` holds a link now stops with a message naming it. No printed
size moves.

- On Windows, a workspace's folder can be moved or removed as soon as a cad command returns. A command that built a
  design in the sandbox now waits, before it returns, until the design's process and the small guard process started
  with it have gone, whether it passes, fails or stops on a refusal; and the guard, and each look at a design's
  memory, no longer sit in the workspace's folder at all. Before, the guard ended a moment after its command, and
  Windows refuses to move or remove a folder while a process sits in it: a script that ran `cad check` and removed the
  folder straight after was refused now and then (`EPERM`). A script of your own that builds a design through the
  library waits the same way when it comes to its end.

Upgrading: nothing to change. A command that ran a design in the sandbox returns about 7 ms later (measured on a Mac):
the time its guard takes to go. A command killed from outside is as it was: its guard ends the design's process. No
printed size moves.

- cad started git, `gh` and the file browser (`open`, `explorer`, `xdg-open`) by their names alone, with the workspace
  as their folder. On Windows a program named that way is looked for in that folder before PATH, and on every system a
  PATH with `.` or an empty entry in it looks there too, so a `git.exe` (or `git`) in a workspace that came from someone
  else ran with your full rights, outside the design sandbox, on `cad status`, `link`, `show`, `history`, `diff`,
  `compare`, `release`, or `check` and `build` of a release (`home/tray@1.2.3`). cad now finds each program itself in
  PATH's folders, passing over entries that are not full paths and any folder inside the workspace (npm puts the
  workspace's `node_modules/.bin` on PATH), and starts it by the full path found, never through a shell. When git is
  not found, cad says so in plain words, rather than `spawnSync git ENOENT`.
- A workspace that comes with its `.git` folder brings git's settings and hooks with it. The `git status` and
  `git write-tree` cad runs before a release (`cad release <project> --all --dry-run` too) started the file system
  monitor, the clean filter and the post-index-change hook that the workspace's `.git/config` and `.git/hooks` named.
  Every git command cad runs to read a workspace now has those switched off (the monitor, hooks, the pager, and each
  filter and diff program git's settings name), and git no longer looks inside a submodule, whose own settings are
  not switched off: edits not committed inside a submodule no longer stop a release, one moved to another commit still
  does. cad refuses to run git, saying why, when it cannot read git's settings in full, or when a filter or diff
  program is named under a name that is not plain UTF-8 text (it could not switch that one off). A release's own commit, tag and push still run as they do by hand,
  with the repository's hooks, filters and signing: the cad README (Programs cad starts) and SECURITY.md say so, and
  what to look at before releasing in a workspace that came from someone else.

For someone upgrading: nothing to change, unless git, `gh` or your file browser is only in a folder inside your
workspace or reached by a relative PATH entry: put it in a folder on PATH outside the workspace. A repository's own
filters no longer run when cad looks for uncommitted shared code before a release. No printed size moves.

### Changed

- `belt.line` and `belt.tensioner` are now the checks `@rulecad/frames`'s `beltLayout` makes itself, reported as
  they were, with the same words and verdicts; `belt.tension` stays cad's own, with the carriage's push and weight on
  the belt.

- A fit's `min` below -1 mm is refused (`fit.range`), saying to write `"overlap": "allowed"` in its place: a large
  negative `min` was the old way to let two parts overlap. This holds on a fit of any kind (one that measures a gap,
  an `engage`, a `seat` or a `shaft`), since on each a `min` says how deep the two may overlap.

For someone upgrading: a fit that only warned now fails `cad check`; replace a `min` below -1 (-2, -30, -100, -1000)
with `"overlap": "allowed"`; a press fit deeper than its `min` now fails. Fit messages change wording. No printed size
moves. Round a pin pressed into its hole, the depth reads a little more than the interference (0.33 mm for 0.3 mm round
a 3 mm pin): a fit drawn exactly at its bound there may need its `min` a little lower. The kit's examples moved with it:
the arm's servo fits allow its overlap (its model runs about 1.5 mm into the gripper's palm, to be checked), the
gripper check's horn tips allow theirs and are held to touch, and the launcher's barrel pins are held to their lip.

- With the kit's `pla` set now giving its strength across the layers (35 MPa, @rulecad/rules), `cad analyse` and a
  design's analysis read a PLA part against it, the weaker of its two strengths: a safety factor that read 2.6 now reads
  2.33. `fasten` checks and `cad order` torques for screws in PLA fall by about 10% (an M3 cap on a PLA seat: 0.11 N m,
  was 0.12), and a printed M8 bolt in a printed PLA thread breaks at 1014 N, was 1130 N. `cad measured`'s pull bolt
  is predicted at 35 MPa. Printed PLA parts weigh about 1.6% less.

Upgrading: a workspace keeps its own copy of `pla.json` until `cad rules update pla` takes the kit's; a PLA part near
its margin may now warn. No printed size moves.

### Added

- `"overlap": "allowed"` on a fit: the two parts may overlap by any amount (a rod through a part, an end cap's pegs in
  a beam, a reference part drawn into another). The kit's own generators (guides, motor shafts, seats) use it.
  `cad add fasten --from-fits` keeps it on the fit that fastens, as it keeps a range.

- `"engine"` in cad.config.json: `"manifold"` builds every design whose object names no engine with Manifold
  (`"jscad"`, the default, with JSCAD). Without `manifold-3d` installed, designs are built with JSCAD and cad says once
  how to install it. An object's `"engine": "jscad"` keeps it on JSCAD; `CAD_ENGINE` still sets every design for one run.
  Any other value is refused (`engine.unknown`). AGENTS.md says so, in place of "the workspace can switch them to
  Manifold without touching the design".

For someone upgrading: in a workspace without Manifold, an overlap under 0.5 mm³ is now a warning in place of a
failure (in the check and in a sweep), and an overlap measured through a part with a seam face in it reports its true
volume; the overlap cache is measured again once. Nothing changes where Manifold measures. No printed size moves.

- A mesh's `"worm"` takes `"flanks"` (`"printed"` or `"standard"`) and `"overhang"` beside `"diameter"` and `"hand"`:
  the thread as the worm's object gives it to `v.gears.worm`. `@rulecad/gears` now draws a worm to print standing,
  the flank of its thread that faces down laid back to 45°, and `cad check` says which flank then drives and its
  contact ratio (`worm.flanks`, a note; a warning under 1.2). A worm drawn with `flanks: 'standard'` or its own
  `overhang` needs the same in its mesh, or the check speaks of the default thread.

For someone upgrading: `cad check` on an assembly with a worm gains the `worm.flanks` line. Nothing is said in an
assembly of the pose a motor's mount prints in (`mount.printable` in `@rulecad/motors`): that is about the solid
`v.motors.mount` cuts, and the part's own shape is what the print checks read. No printed size moves through `cad`
itself; the worm, helical gear and motor mount shapes move with `@rulecad/gears` and `@rulecad/motors`.

The worked examples' shoulder (EXAMPLES.md, chapter 11) has stouter posts: each is 2 mm longer outward than it's wide
(`post_back` in `joint-housing`), over the foot it stands on, 1 g more. With the mount's cone open through its 5 mm
plate, the round posts left `cad check home/shoulder` reading the motor on its housing 1.9 times inside the fit, under
the 2 it asks; it reads 2.7 now. If you built that housing from the chapter, take its new listing with the new mount.

### Already published

- `cad new --frame` refusing frames the kit cannot build, `--estimate`, and `cad frame`'s line with the whole
  frame's size (Hardening 2.43) went out in 0.10.0, but their note was filed late, after that release was made, so
  they are listed under 0.10.0 below. A workspace already on 0.10.0 has them; nothing changes in this release.

## 0.10.0: a build follows the files its design imports; slow caches follow their code and libraries, not their comments; the cache is written whole, and only inside the workspace; cad coupons puts the kit's coupons in your workspace, cad measured takes a coupon's figure with no assembly, and --export sends what you measured to the kit; cut lists name each bar's material where a profile comes in more than one, and short ones may buy less; cad fasten's seat check reads the head's bearing face; clip and link stresses follow every edit; the README says snap_clearance is measured; cad measured lists what truly moved, refuses slips, strikes a ledger row, and tables every unsettled figure; releases work below the git root, recover from a failed commit, and keep cad set working; releases record and rebuild from everything a design reads; a corrected kit rule is offered to workspaces holding an older copy; the sandbox's documents say what a design can do on each Node, and cad warns where the network is open; a design can no longer reach Node's own modules through the CommonJS loader (security); object checks report every estimate, shaft seats included, and a reference's holes get no hole compensation; cad applies --set to assemblies, reads the project's printer for minutes, and keeps text as typed; cad new --frame refuses frames the kit cannot build, takes --estimate, and cad frame says the whole frame's size

### Fixed

- A design may import files of its own project (the starter template's `lid.js` imports `./box.js`), but the build
  cache knew only the design's own file: after a helper was edited, `cad check`, `cad export` and every other command
  used the part as it was before, from `.cache/builds/`, without a word, until that folder was deleted by hand. A kept
  build now lists the files of the project its design imported (and the files those import), with a hash of each, and
  is used only while each reads the same; an edit to any of them rebuilds the design. A design run in the tool's own
  process (a trusted workspace) is loaded afresh when one of its helpers changes, where a program that keeps running
  and builds again (one using the library, an editor's server say) used to keep the helper as it first read.
  `build()` now returns `imports`: those files, as paths inside the workspace.
- A trusted design that imports a file the tool cannot read as one of the workspace's (a file outside the workspace,
  or one reached through a link that leads out of it) is built afresh each time rather than kept, so it is never
  served stale.

For someone upgrading: the first build of each design after the upgrade is made afresh (the cache's format moved on),
and designs that share a helper rebuild after it is edited. No printed size moves, except where a part was stale.

- A lamina's slow stages (its physics, the flood's probe, its frame's finite elements, kept in `.cache/stages`) were
  kept by the code of `@rulecad/flexures` and `@rulecad/fea` only. An upgrade of manifold-3d or `@jscad/modeling`, or
  a change to `@rulecad/fixings` or `@rulecad/gears`, which flexures calls, read results the old code had made. They
  are now kept by those packages' code too (and `@rulecad/shapes`, which fixings calls), and by the installed versions
  of manifold-3d and `@jscad/modeling`.
- An optimisation's densities (`.cache/densities`) were kept by topopt's code down to its "shapes from results" line,
  but the virtual temperature, which decides every result with `voids: 'prevented'`, was below that line, so a change
  to it kept the old densities. It is now above the line (in `@rulecad/topopt`), and a test holds every function the
  solver calls above it.
- The same key was a hash of the code with its comments, so rewording a comment threw away minutes of solving. The
  code is now hashed without its comment lines and blank lines (`lib/code-text.mjs`): a comment edit keeps the
  densities, and any change to the code optimises again.
- A printed fitting's finite-element results (`.cache/fitting`) are kept by all of `@rulecad/fea`'s code as well as
  by `@rulecad/frames`' own key, which now carries a hash of its code in place of a number written by hand.

For someone upgrading: the first build of a lamina, the first optimisation of each problem and the first check of
each printed fitting work their results out again, once, so they are slower. No printed size moves.

- Only the build, stage and route caches checked that a file of the workspace's `.cache/` folder really lay inside the
  workspace before writing it. The rest (the remembered overlaps, the gears' contact, the finite elements' results for
  fittings, clips, links and motor mounts, assembly orders, optimised shapes and their densities, recorded runs,
  `links.json` and the links files, the record of `AGENTS.md`) were written through whatever was there: a workspace
  cloned from someone else with `.cache/overlaps.json` as a link to a file elsewhere on your computer had that file
  overwritten by the first `cad check` that found an overlap. Every cache file is now written only where it, and each
  folder on its way down from the workspace, is a plain file and plain folders; where one is a link the result is
  simply not kept (that work is done again next time). `cad link` prints the links where it can't keep them in
  `.cache/links/`.
- A cache file was written in place, so a run stopped part way through (Ctrl-C, a time limit, a full disc) left it cut
  short, and every later build of that part failed with "Unexpected end of JSON input" until the file was found and
  deleted by hand. Each is now written to a new file beside it and renamed over it, so it is there whole or not at
  all; and a kept file that does not read as JSON is counted as not kept, removed, and made again.

For someone upgrading: nothing to do. A workspace whose `.cache/` holds a file cut short by an earlier version mends
itself on the next run. Each optimised problem (`cad optimise`) is worked out once again after the upgrade, as the code
that reads and keeps its results is part of what its densities are kept by. No printed size moves.

- Where a frame has one profile in two materials (an aluminium and a steel tube of one section), `@rulecad/frames` now
  lists their bars apart. The buy list, the build page and the frame's build steps name each by its profile and
  material, so the two lines can be told apart.

- `cad check`'s `fasten.seat` pressure under a head takes the ring out to the head's bearing face (dw, from its
  thread's rule set) that `@rulecad/fixings`' `seating` reads, not its outline or flats. A metric cap, button or hexagon
  head's seat now takes 25 to 55% less, so the most it may be tightened to falls and some seats that passed warn.
  The shelf in EXAMPLES.md's chapter on fixings now tightens its M3 cap screws to 0.12 N m, where it was 0.16.

Upgrading: re-check designs whose screws sit on printed seats near their limit. No printed size moves.

- `cad check` keeps the finite-element results for a joint's printed clips and for a bent link in `.cache`, as they
  are slow to work out. They were kept under the part's number of triangles and its first one or four triangles, and
  left out the material's Poisson's ratio, so a clip edited without changing those (a thinner neck, a taller tip) was
  given the old clip's stress: a clip made four times thinner kept its pass, where worked out afresh it fails. Each
  result is now kept under a hash of every triangle of the part, the material (stiffness and Poisson's ratio), the
  loads, the cell size and a version, as a motor mount's already was; the three share one way of naming them
  (`lib/fe-key.mjs`).

For someone upgrading: the first `cad check` after the upgrade works out each clip, link and motor mount again, once,
so it is slower. A clip or link that passed from a stale result may now fail or warn; that is its real margin. No
printed size moves.

- `cad measured` paired the findings before and after a measurement by their code and every one of their refs, and a
  fasten's list of screws comes out in another order once its holes change size. On the starter template,
  `cad measured home/lidded-box x1c.hole_comp=0.15` said "nothing the checks say has moved" while the lid's hole had
  gone from 3.5 to 3.55 mm; and where several findings shared a code (a fasten's hole and its slot), one was compared
  with another, so the joint rig's drop listed seven findings that had not moved. Findings are now paired by their code
  and what they are about (the fasten, the fit's two parts, the join, the beam, one screw of several), in the order
  the checks give them.
- An empty figure (`x1c.fit=`) was written as 0 mm, measured. It is refused.

- In a workspace in a folder below its git repository's root (as `examples/bench` is), every release command after
  the first (`cad status`, `history`, `diff`, `link --md`, `release --dry-run`, `export <ref>@<version>`) failed with
  git's "exists, but not" error, because a release's files were read from the repository's root. They are now read
  from the workspace. The check that stops a release past uncommitted shared code (`lib/`, `bin/`) now works there
  too: it never saw those files before.
- A release whose commit or tag git refused (a pre-commit hook that fails, a tag that can't be signed) left the bumped
  version and changelog entry behind, and running it again wrote the changelog entry twice. Now the version, the
  changelog, what was staged and any commit already made are put back as they were, and the message says, in plain
  words, that nothing was released and what git said. A changelog entry for the same name and version that was
  never committed (left by such a release) is replaced, never repeated; a committed one (an object named as its
  project, released at the same version as the project) is kept.
- After `cad release <project>` (or `--all`), `cad set <project>` was refused for ever ("version: not allowed here"):
  the release wrote `version` and `release` into `project.json`, which the project schema did not allow. The schema
  now has both fields, and the release writes them into the file as it is laid out, changing nothing else. `cad set
  <project>` leaves them to `cad release` and says so.
- On Windows (where git writes files with Windows line endings), every design showed as "changed since" its last
  release straight after it was released, and a project release refused to go ahead ("has changes since"): the
  design's code was compared with the release's line by line, endings included. Line endings are no longer counted
  as a change.

- A release could not be rebuilt when its design imports a file of its project: after `cad release home/lid` in the
  starter template, `cad check home/lid@0.1.0` (and export, diff and status) failed with "Cannot find module
  .../box.js". A release's folder in `.versions/` now holds its files at the paths they have in the workspace, with the
  files its code imports, so it builds as it did.
- A release was rebuilt with today's rule sets: `loadRuleSet(name, dir)` read the workspace's copy whatever folder it
  was given, so `cad values home/box@0.1.0` gave the wall from a line width measured since, and `cad diff` and
  `cad status` never saw a rule change. A release now reads its own rule sets, as its tag holds them, for its "uses",
  for `v.fixings` and for `v.frames`, and the project's material and printer as they were.
- A changed helper, thread set or object read through "uses" left a released part "up to date". `cad status`,
  `cad diff` and `cad release` now compare every file the release read besides the design's own: an edit to one is a
  patch (`projects/home/objects/box.js changed`, `rules/m3.json changed`, `now reads rules/m3.json`), and an object
  read through "uses" is rebuilt for the release as its tag holds it, so a box released wider since asks the lid for a
  release. A design drawn with `v.fixings` reads every rule set in `rules/` (any of them may hold its threads or
  material) and the project's material and printer, so an edit to any of those asks for its release too.

- Security: a CommonJS file in a design's project (a `.cjs` file, or a `.js` file Node reads as CommonJS) could load
  Node's own modules past the sandbox's import hook, through `module.constructor._load` or `require.cache`, on every
  Node: it could read every file of the workspace and, before Node 25, send what it read over the network. A design
  added to your workspace from elsewhere could have read your other designs and sent them away when you ran
  `cad check`. Now:
  - No CommonJS file of a design's project is loaded in the sandbox, on any Node. Such a design stops with `designs
    can't load …: it is a CommonJS file (require and module.exports), and a design's files are ES modules (import and
    export)`. A copy of an allowed package kept in the project's own `node_modules` is held the same way.
  - The sandbox's runner shuts the CommonJS loader to Node's own modules before the design loads: a request from a
    file of the design's project, or from code with no file (`eval`, `new Function`, a callback queued onto the
    loader), is refused whatever parent module it names; the tool's own packages still load what they need.
    `module.register` and `module.registerHooks` are taken away, so no import hook can be added past the sandbox's.
  - Node's own modules that reach the network, other programs or workers (`net`, `http`, `https`, `http2`, `tls`,
    `dns`, `dgram`, `tty`, `child_process`, `worker_threads`, `vm`, `inspector` and the rest outside a short list of
    quiet ones such as `fs`, `path`, `url` and `crypto`) are now refused to every caller in the sandbox, the tool's own
    code included, by the import hook and by the CommonJS loader: a design can take the CommonJS loader from an
    allowed package's own CommonJS code, hand it to a package's function as a callback or compile code under a tool
    file's name, and could then load any of them. What it can still load that way reads only what the permission model
    lets the sandbox read. The hook and the loader's lock also no longer read with `String.prototype.startsWith` and
    the like, which a design can change for everyone where the hook runs in its own thread (Node 22.15 on): changing
    them let a design import `node:net` past the hook.
  - `process.loadEnvFile`, `process.execve`, `process.kill` and `process.openStdin` are taken away too.
  - The design's `process.stdout`, `process.stderr`, `process.stdin` and `console` are plain streams: before Node 25
    the real ones are sockets, whose class could connect anywhere. The runner reads its request and writes its reply
    by file descriptor. What a design prints still comes out as before.
- The sandbox may now read, of the workspace, only the design's own project, the workspace's `package.json` and the
  design's own cache folders: another project's files are out of its reach under Node's permission model too.
- Before Node 25 a plain design, with no CommonJS anywhere, could reach the network through Node's own web client:
  touching `Headers`, `FormData`, `WebSocket` and the like loads it, and it leaves an agent on `globalThis` that
  connects anywhere. The runner now holds that agent's place before the design loads, with one that refuses, and
  takes those classes away.
- Node's permission model follows a link wherever it leads, so a link in a design's project could hand it a file of
  another project or of yours elsewhere (one in the project's `node_modules` was not even looked at). Now a link
  anywhere in the project that leads anywhere the sandbox does not read stops the design before it runs, with
  `workspace.outside` and the link's name; a cache folder that holds a link is not read (each kept stage is made
  afresh), and the workspace's `package.json` is not read where it is a link.
- Before Node 25, cad's note once a run now reads `designs are kept off the network on Node 24 by rulecad alone, not
  by Node itself: use Node 25 or above for designs you did not write`: no way round the tests know of reaches the
  network, but Node's permission model covers it only from Node 25.
- The README's Sandbox table says the new truth for each Node, and `test/sandbox-loader.test.mjs` tries each way
  round on the Node it runs on.

Upgrading: a design whose project holds a CommonJS helper file must rewrite it with `import` and `export` (a `.mjs`
file, or a `.js` file in a workspace whose `package.json` says `"type": "module"`, as every workspace `npm create
rulecad` makes does). Nothing else changes; no printed size moves.

- `cad check` (and `preview`, `export`, `show`, `link`) on an assembly ignored `--set` without a word, even for names
  that do not exist, so a size tried in an assembly seemed to pass when the check had used the old one. `--set
  <item>.<variable>=<value>` now builds that object item at the value, held to the variable's tweak range as an
  object's `--set` is, and the title says what was set. A name that is not an object item of the assembly, or not one
  of that object's variables, is refused by name (`--set a.nonsense=1: item a (tray) has no variable "nonsense"`).
  `cad list`, `wires`, `beams` and `animate` take `--set` the same way, and an assembly's link says what was set, as an
  object's does (its downloads are named with it). `cad kit`, `plates`, `order`, `frame`, `machine`, `plot` and
  `measured` build the assembly as its file says: they now refuse `--set` by name instead of passing it over.
- `cad list` (and the kit's README, the plates' and the motors' grams and minutes) estimated print time from the X1C's
  flow whatever printer the project names. It now reads the `print_flow` of the printer the project names
  (`project.json`'s `printer`, else `cad.config.json`'s), as `cad check` does. The total says whose flow it used,
  and says so when it assumed one (12 mm³/s, for a printer whose rule set gives none) or assumed the material's
  density (PLA's 1.25 g/cm³). `--json` adds `totals.printer`, `totals.flow` and, where assumed, `flowAssumed` and
  `totals.density`.
- `cad set` turned a text variable's value into a number when it looked like one: a keycap legend `007` was saved as
  `7`, and `1e3` was read as 1000. A text, anchor, layout or problem variable now keeps the text as typed; a choice
  keeps the option named (text for a choice of strings, a number for a choice of numbers). `cad add item --object …
  --set` reads the object's variables the same way.

For someone upgrading: print-time minutes change for projects on a printer other than the X1C (and the kit's README
with them); `--set` on an assembly now changes what is built, or is refused. No printed size moves.

- `cad new --frame ... --inside abc` was refused as "needs at least 2 entries"; a size that is not numbers is now
  refused saying it is numbers in mm, as 300,300,350.
- A generated frame (`"frame": { "kind": ... }`) follows `@rulecad/frames`' generators: an `outside` is the whole
  frame's, its feet and end caps with it, so the beams come out smaller; a cube join, or a bracket, gusset, hidden or
  anchor join with no fitting, a slot join on a profile with no slot, and an inside too narrow for a blind or end-tap
  join's taps are refused by name before anything is written, as is a blind join whose hex key cannot reach its head
  (OpenBeam's 1515, which cad check failed at a corner). Frame sizing asks that last question through
  `@rulecad/frames`' `blindKeyBlocked`, the same as before.

### Added

- `cad coupons` adds `projects/coupons` to a workspace: the fixings coupon, the holds coupon and the slot coupon, two
  assemblies that lay them out (`coupons/fixings-test`, `coupons/slot-test`), and a `MEASURE.md` that says how to
  print and read each row and the command that writes the figure back. The coupons lived only in the repository's
  bench example, so the guide's `cad measured benchmarks/fixings-test` failed in a workspace made by
  `npm create rulecad`. A workspace that has `projects/coupons` already keeps it as it is.
- `cad measured <name>=<value>` with no assembly (`cad measured x1c.pilot_m3=2.9`) writes a figure measured on a
  coupon the same way as with one, into the workspace's copy of the rule set, marked measured with the date. Its row
  goes in the workspace's own ledger, `ledger.jsonl`, with nothing said to have moved, since there are no checks to run
  either side. `cad history` with no argument lists those rows, and `cad measured --strike <date> <name>` takes one out.
- `cad measured --export` prints every figure measured in the workspace that the kit does not hold yet as a unified
  diff of the kit's rule sets (`packages/rules/<set>.json`), to send to the kit or apply to a copy of the repository;
  `--json` gives the same as data. A set the kit has no file for is listed apart.

- A typed figure of the other sign from the one it replaces, or under half or over twice it (a tenth to ten times, for
  an estimate), is refused as a likely slip of the pen before anything is written; `--force` writes it as it is. A fit
  the coupon bounds by what a fit of its kind can be is held to that bound instead, as before, and a 0 for a figure a
  coupon in the kit measures goes in as typed (the fixings coupon's nut slots start at 0).
- `cad measured <project>/<assembly> --strike <date> <name>` (or `<name>=<figure>`) takes a row out of the ledger,
  and says what the rule set it went into still holds, since that is a file of its own.
- `--table` lists every rule the assembly reads that is an estimate, a community figure or a default (it listed
  estimates only, so on the starter template it was empty), with the coupon in the kit that measures each, marked
  where this assembly is that coupon, and the figures a coupon in the assembly measures that the rule set has no
  figure for yet. It has a "Measured by" column, and `--json` gives its rows as data. `assumptions(ref)` in
  `lib/measured.mjs` returns them.

For someone upgrading: a figure far from the one it replaces now needs `--force`; the moved list and the table are
longer. No printed size moves.

- A release commits, and its tag names (a line `reads: {…}`), what its build read besides the design's own files: the
  files its code imported, whether it drew with `v.fixings` or `v.frames` (then the workspace's own rule sets those
  read, and the project's `project.json`, are committed with it), and the files of the objects it reads.
- `build()` returns `reads`, that record; `readTexts(d, reads)` gives the text of each of those files; `inRelease()`
  in `lib/versions.mjs` gives another object as a release has it. `framesContext()` and `fixingsContext()` also return
  the files they read. The build cache's format moved on (a build says whether it used `v.frames`).

For someone upgrading: `cad status` may report released parts as changed for the first time, where a helper, a rule
set or an object they read changed since; release them, or put the file back. A release made before this is rebuilt
with the files its code imports by a path and with its own rule sets, so an old release exports its own geometry,
not today's: an exported size moves where a rule was measured again since. The first build of each design after the
upgrade is made afresh. A release's folder in `.versions/` has a new layout: one written by an earlier version, or from a tag since made
again, is made afresh.

- `cad rules update <set>` brings a workspace's copy of a kit rule set (`rules/<set>.json`) up to the kit's: it takes
  each figure the kit checked after the copy's was, the kit's new rules, and the same figure where the kit says more of
  it (a range, a newer source), and keeps every `measured` figure, every figure checked on or after the kit's date and
  every rule the kit has none of. It prints each change (`cutout: 13.8 → 14`) and what it kept; `--dry-run` writes
  nothing, `--json` gives it as data.
- `cad rules check` notes `rules.changed` where the kit has a different figure, checked after the copy's, for a rule
  whose copy is not `measured` (before, a corrected kit figure never reached a workspace that had used the set, and the
  check said nothing of it), and `rules.same` where a copy is the kit's set word for word. Notes never fail a set.

- Before Node 25, cad says once a run, on stderr, as it runs the first design in the sandbox, that designs are kept
  off the network on your Node by rulecad alone, not by Node itself, and to use Node 25 or above for designs you did
  not write (its words are under Fixed above). Node's permission model covers the network only from Node 25. Nothing
  is said from Node 25 on, nor for a trusted workspace, whose designs run in the tool's own process.

- `cad check` now reports each seat a design draws with `v.shapes` for a bought part (`shaftBore`, `bearingSeat`,
  `plainBearing`, `pulleyBore`) as it reports `v.fixings`'s holes: a `seat.drawn` finding saying what the seat was
  drawn to, the fit it rests on and how far that fit is trusted (its kind). A press-fit bore for a 5 mm shaft, drawn
  5.06 mm, rests on `SHAFT_FITS.press`, an estimate nobody has pressed a shaft into yet, and now says so. The findings
  are kept with the build, so a check that reuses a kept build says them too. `@rulecad/shapes` is unchanged.
- An object's own check now warns when it rests on estimates (`rules.estimate`), as an assembly's check always has:
  the rule-set entries it reads that are estimates, and the seats drawn to an estimated fit. Before, only an assembly
  that held the object said so, although `AGENTS.md` promises that the check flags an estimate. An assembly's warning
  names those seats too: a seat drawn to an estimated printer rule (a bearing pocket on `x1c.press`) is named as that
  rule, to settle with `cad measured`, and one drawn to `SHAFT_FITS.press` by giving the fit that works.

- `cad new --frame ... --join cube --estimate` (and `"join": { "kind": "cube", "estimate": true }` in an assembly):
  a frame whose join the kit cannot build yet, made all the same and checked by its estimate.
- `cad frame` adds a line with the whole frame's size, its feet and end caps fitted, where it is more than the beams'.

For someone upgrading: a generated frame asked for by `outside` has shorter uprights (by its feet's and caps' height)
and, on levelling feet, beams 4 mm shorter across; an assembly whose frame joins cube, or bracket, gusset, hidden or
anchor with no fitting, is refused until its join says `"estimate": true`. Frames asked for by `inside` keep every size.

### Changed

- The source a coupon's figure is written with names the coupon's `MEASURE.md` in your workspace
  (`the fixings coupon (projects/coupons/MEASURE.md)`), or says how to get it, never the repository's
  `examples/bench/...` path. A pilot or insert hole measured with no project names "the plastic it was printed in"
  where it said "THE PROJECT'S PLASTIC".

For someone upgrading: nothing you have changes until you run `cad coupons` or measure with no assembly. No printed
size moves.

- The cut lists of short frames may buy fewer or shorter bars, as `@rulecad/frames` now packs a list of up to 20 beams
  exactly: the worked example's box (EXAMPLES.md) now buys three 1000 mm bars, 3000 mm of metal, where it bought one
  4000 mm bar.

For someone upgrading: bars and their numbering in a cut list may change. No printed size moves.

- The README's section on pins and magnets says that `x1c.snap_clearance` is now measured (on the launcher's fit test
  plate) and the other fits remain estimates until the holds coupon measures them. No command changed.

For someone upgrading: nothing to do. Snap pin sockets in your checks move with `@rulecad/rules` and
`@rulecad/fixings`: see their notes.

- A release outside a git repository, or where git has no name and email address to commit under, is refused before
  anything is written, saying what to run (`git init`; `git config user.name` and `user.email`), instead of git's own
  error after the version was bumped. `--dry-run` still works without a repository.
- With `--push`, a push that fails now says the release was made and tagged here and how to push it later.
- What changes when you upgrade: nothing to do. A project released with an earlier version can be changed with
  `cad set` again. No printed size moves.

- The `rules.new` note now points at `cad rules update` rather than at deleting the copy.

For someone upgrading: `cad rules check` may show new notes in an older workspace. Run `cad rules update <set>` to take
the kit's corrections, then check the designs that use the set: a figure the update changes can move a printed size.
To keep a correction of your own, give it `"kind": "measured"` (or the date you checked it). The kit's own examples
were brought up to date (their copies identical to the kit's deleted, the rest updated); no printed size in them moved,
since no figure they share with the kit differed: the bench's printer now has its own `thread_gap`, so its fixings
coupons no longer note that the X1C's was borrowed.

- The README's Sandbox paragraph is now a table of what a design can read, write, import, start and send on Node
  22.13 to 22.14 (where the import hook runs in a worker, so a CommonJS file's `require()` passes it by), Node 22.15
  to 24, and from Node 25, and what holds each. Each row is tried on the Node the tests run on. It says plainly what
  the old paragraph did not: on every Node, a CommonJS file in a design's project can load Node's own modules past
  the import hook and read any file in the folders the sandbox may read (the workspace among them); only Node's
  permission model stops it writing, starting programs and, from Node 25, sending.
- The list of packages a design may import is the hook's own, `ALLOWED` in `lib/sandbox-hooks.mjs`, everywhere: the
  README, AGENTS.md (which had left out `@rulecad/frames`) and the sandbox's own list of what it may read follow it,
  and a test holds the documents to it.

Upgrading: nothing to change. On Node before 25 you see the one-line note on commands that build a design; use Node
25 or above to run designs you did not write. No printed size moves.

- An object that is not printed (`"role": "reference"` or `"board"`: a bought circuit board, drilled by its maker) has
  its `v.fixings` holes drawn to the rule's figure as it stands, with no printer hole compensation: a reference
  board's M2.5 holes are now drawn 2.9 mm (`m2_5.clearance`), where they were 3.0 mm (with `x1c.hole_comp`). The
  fasten check holds a reference's holes to the clearance figure as drilled, as it does a board's.
- The cad README lists `estimate` and `derived` among the kinds a rule carries.

For someone upgrading: object checks may now show a new warning, `uses estimates, not measurements`, and seat
findings; neither fails a check. Each design is built afresh once after the upgrade (the build cache's format moved
on). No printed part's size moves: only a reference's holes, which are never printed, are drawn smaller.

## 0.9.0: belt spans shared by their lengths; two joins at one end add their springs; generated frames on castors build, with the castors' bolts on the list; unused names and silent error handling tidied, with no change in behaviour; a design that runs for ever or fills memory is stopped, with design.time or design.memory; a fasten fails across air between its parts, warns on thin walls round its far hole, and holds a slot nut's whole length in its slot; feet are checked at the load the frame puts on them; a flat part's analysis reads box, polygon and part supports and loads as cad optimise does; the kit's code is laid out by a formatter, so cached builds are made again once; frame sizing solves each profile it tries on that profile's own join springs; frame.size says which members its stress limit could not check; cad frame --size --write checks the design it would write, and writes nothing that fails; frame.tip, a frame that would tip over; a gear mesh fails when the two gears' teeth sit at different heights along their axes; gear meshes in an assembly are judged where their axes are, with the room under their tips; meshes, zips and board models from elsewhere are limited, and malformed ones refused in plain words; join.drop predicts from the real frame, and skips beams held elsewhere; cad link refuses a model the page would turn away, using model-link's own checks; live views answer only to this computer's own names, and only their own page can stop a run; the motor checks count the weight of the parts a motor moves, and work for slides; needs Node 22.13 or later, the version the kit is tested on; cad check shows printcheck's overhang and hole findings; printed beams are checked for real buckling, sag after creep and softening; what a sandboxed design hands back for the caches is capped, and kept apart from other designs' results; a screw's tightening limit follows one rule with a load and without, a torque given is held against a plastic thread, and screws sharing a load are reckoned at the torque they are all tightened to; strength checks read the stress at a part's surface; links out of the workspace are refused, for designs, rule sets, project files and targets

### Fixed

- `belt.tension` shared the carriage's push half and half between the belt's two spans, which holds only with the
  carriage in the middle. The motor holds the pulley, so each span is as stiff as one over its length and the short
  one takes the most: near the travel's start, by the motor, span a takes about 90% of the push. The check now walks
  the travel for the worst place and fails a belt whose slack span falls below its least static tension there,
  saying where the carriage is, which span it is, both lengths and its share. Its findings carry `values.at` (the
  carriage's middle, mm along the beam), `span`, `a`, `b` and `share` beside `slack` and `tight`.
- What changes when you upgrade: every belt's slack and tight figures move apart (the bench's X axis from 24.2 to
  25.8 N to 23.46 to 26.54 N), and a fast or heavy belt axis near its limit now fails and asks for more tension or
  less acceleration. No printed size moves.

- Where two joins hold one beam end at the same place (a printed brace bracket beside the blind join asked for), the
  frame model put two rigid links between the same points, which left the solve with a freedom nothing held, and
  kept only one of the two springs. It now puts one link and holds that end by both springs side by side, their
  stiffnesses added, in frame checks and in frame sizing alike.
- A generated frame's `frame.generated` says how many corners are braced: "16 joins (blind), 8 braced with printed
  brackets", or, on printed bracket joins, how many of them are drawn braced.

For someone upgrading: a generated frame with `braces` now keeps its asked joins (see @rulecad/frames), so its
frame.rack figure for a braced side rises instead of falling (the default box braced on all four sides: 68 N/mm, where
it was 5.34 N/mm and warned); its order, shopping list and cut sheet carry both joins' screws, nuts and holes. No
printed size moves.

- A generated frame with `"feet": "castor"` stopped every build with "holes is the castor's hole spacing ... (got
  nothing)". `"feet"` now takes `{ "kind": "castor", "holes": [100, 40], "thread": "M6" }` (and `"top"`, the castor's
  top plate's thickness), which the castor plates are drawn from; `"castor"` alone is refused, naming holes and thread.

- `cad check` judged every printed foot, levelling foot, castor plate and stacking foot at a fixed 250 N, a quarter
  of a 100 kg machine, whatever the frame carried: a box carrying 400 kg passed feet that bend 1.56 times under their
  plastic's strength at their real load, short of the 2 times asked. Each foot under a frame the check solves is now
  judged at the largest downward reaction at its beam's end over the frame's load cases, and its `fitting.margin`
  names it ("the frame's largest reaction at z1.a"); its `refs` carry `support` and `reaction`. A load given in the
  item's fitting is kept where it is the larger. A castor plate drawn for less than its reaction says to give its
  fitting that load, so its thickness is sized for it. Where no frame is solved, the margin says its load is "the
  default 250 N for one foot, not the frame's load".

For someone upgrading: feet under heavy frames now fail where they are short of the margin asked; feet under light
frames are judged at their own, smaller load, and their margins rise. The feet's bearing stresses roughly treble (the
change to @rulecad/frames). No printed size moves unless you give a foot a larger load.

- `cad check`'s analysis of a flat part (an `analysis` entry on a 2D problem) now holds and pushes the part over the
  whole of each support and load region, as `cad optimise` does: a box (`size`), a polygon (`points`) or another
  design's part, each found the same way the optimiser finds it. It used to read every region as a single point and a
  radius, so a box clamping a plate along an edge held it at one point, and the plate came out about nine times too
  soft, with its stress and safety factor wrong too; a polygon or part stopped the check with "Cannot read properties
  of undefined". A support or load given as a point and a radius is read as before.
- If you upgrade: deflection, stiffness, peak stress and safety factors reported for flat parts held by a box, polygon
  or part region change, by up to ten times, and a part that failed its `max_deflection` or `min_safety` may now pass.
  Point-and-radius supports and loads give the same numbers as before. No printed size moves.

- `cad frame --size` (and the `frame.size` finding of `cad check`) solved every profile it tried on the springs of
  the joins as drawn. A join's stiffness grows as the cube of its beam's width, so a cantilever drawn in 4040 sized
  down to 2020 on the 4040's join, eight times too stiff: sizing promised it 1.48 times inside its sag limit, and once
  written in, `cad check` failed its sag. The other way round, a frame drawn in 2020 was refused every heavier
  profile, each solved on the 2020's soft join. Now each join's spring is worked out for each pair of profiles
  tried, as the check works it out: the kind's estimate scaled to the profile, a bought fitting's own figures, or a
  printed fitting drawn again for the new profiles and its stiffness by finite elements. A printed fitting that
  cannot be drawn for a pair of profiles is a join that does not go together, and is said as what set the group.

Upgrading: sizing now picks heavier profiles for frames whose sag rests on their joins (most open frames, every
cantilever), and the margins it prints change; racking, where it is a limit, now also counts the stiffer joins of
a deeper profile. Size again and write it in with `--size --write` to take up the new choice. A printed size moves
only where you write a new sizing in.

- `frame.size` held the frame's members to the stress limit, but passed over, without a word, those with no strength
  or no section modulus: each join's rigid link, each panel, a beam whose alloy gives no strength. Its finding read as
  if every member's stress had been checked. `cad check` now says them once, as `frame.size.unchecked` (info): "the
  stress limit does not reach 12 join links (no strength and no section modulus): their stress is not checked by the
  sizing". `cad frame --size` prints the same under its limits, and `--json` lists them as `unchecked`, each
  `{ member, why }`.

Upgrading: a check of a frame with `frame.size` gives one more information finding; nothing fails or warns that did
not before, and no printed size moves.

- Frame sizing no longer chooses a profile whose blind joins cannot be tightened. A blind join's hex key comes in
  through the access hole across the beam it meets, and the sizing now holds it to reach the head, as
  `fasten.access` does. In OpenBeam's 1515 the slot's floor slants down to a narrow groove past the access hole, so a
  2 mm key cannot reach an M3 button head there; MakerBeam's 1010 stops it the same way. So an M3 blind join into
  either is no longer chosen. The frames guide's box was sized to 1515 everywhere and then failed
  `fasten.access` and `assembly.order`; it now stays in 2020, each group set by a join.
- A printed foot written in by `--size --write` takes the new profile's screw and tapped end. Before, a box drawn in
  2020 and written in 1515 kept its feet's M5 cap screws and M5 taps in the 1515's M3 bore, and `cad check` failed
  `fasten.clearance` and `overlap` at every foot.
- `--size --write` now checks the design it would write, as `cad check` does, before writing it. Where any check
  would fail, it writes nothing and names the failing checks, the first of them in full (`--dry-run` says the same).
  Where every beam already has the profile chosen for it, it writes nothing and says so, so a generated frame stays
  generated.

Upgrading: `cad frame --size --write` refuses some writes it made before, each a design `cad check` would have failed.
`cad frame --size` may choose a heavier profile than before where a lighter one's blind joins cannot be tightened. No
printed size moves.

- `cad check` measured a spur, internal or rack mesh only across the axes, so a gear anchored at the wrong height (the
  wrong face, a missing spacer, the wrong step of a compound gear) still got a full contact ratio and a clean sweep
  although its teeth never touched the other gear's. It now finds each gear's teeth in its drawn parts (the points on
  its tip circle, or a rack's tip line) and says how much of the faces meet, as `mesh.face`: "faces overlap X of Y mm",
  Y the narrower face. 80 % of the narrower face or more passes, 50 to 80 % warns, less fails. A gear whose teeth are
  not found where its mesh says (drawn with another module, tooth count or shift) gets a warning that the overlap is
  unchecked. Worm, bevel and planetary meshes are unchanged.

Upgrading: a drawn gear train whose faces only partly overlap now warns or fails where it passed before: move the gear
along its axis until the faces line up. No printed size moves.

- `cad measure` and `cad match` read STL and 3MF files from anywhere as data, with limits: up to 2,000,000 triangles,
  a 3MF's zip unpacked to at most 512 MB, and its objects placed at most 100,000 times. Past a limit the file is
  refused with the limit named ("the 3MF places 10,000,000 triangles, more than the 2,000,000 cad reads"), before it
  is unpacked or placed. Before, a 3MF of under half a kilobyte whose objects held each other ten times over could
  place millions of triangles and run the command out of memory, and a zip entry could unpack to any size. Build
  items, components and corners are counted as they are read too (corners up to three for each triangle cad reads),
  so a small file naming millions of them is refused before it fills memory, and objects never closed no longer hold
  the reading for minutes.
- A corner that is not three numbers (a word in an ASCII STL, a binary STL's NaN, a 3MF vertex with a missing or
  non-numeric coordinate), a 3MF triangle that names a corner its object hasn't got, and a 3MF transform that is not
  twelve numbers are refused, naming the corner, as is an object placed so far out (transforms of 1e200 inside one
  another) that its corners are past what a number holds. Before, they gave sizes that were not numbers.
- `bounds` and `volume` refuse an empty mesh ("no triangles") instead of giving Infinity and NaN. `cad list` counts a
  part drawn empty as no plastic, and `cad match` on a design that draws nothing says so.
- `cad clone` on a board read from a file no longer follows a `${KIPRJMOD}` model path that leaves the board's folder
  (`../`, a path from the top of the disc, or a link in the folder that leads out of it): it notes "its path leaves
  the board's folder" and copies nothing. Before, a board from elsewhere could have any `.wrl` or `.step` file on
  the computer copied into the workspace. A board from GitHub keeps its paths inside its repository, and a KiCad
  library path inside KiCad's library, however the path is spelt (`%2e%2e` and backslashes are read as a web
  address reads them), so no other repository's file is copied in under the board's or KiCad's licence.

Upgrading: a model past the limits, or one with a broken corner, that used to be read is now refused, and names
what to fix. No printed size moves.

- `join.drop` (#365) took the beam a join hangs from as rigid on every frame, so on a real one its drop was out by
  a factor of two or more (an arm on a 400 mm post: 1.517 mm said, 2.933 mm in the frame's own solve), and writing the
  measured drop back stored a wrong join spring, marked measured, that then changed every join of that kind. Where
  the frame is solved on supports it is given, the drop is now the frame's own (the same figure `frame.deflection`
  gives for that load alone), and `cad measured` finds the spring from the same solve, by a bounded search that
  solves the frame again at each step, moving every join whose spring is the same rule (as the figure written back
  moves them all, so the next prediction is the drop read); a reading no spring can give is refused, saying why.
  Where no supports are said, the closed form is kept only where the beam the join hangs from lies along the bench, as on the joint rig,
  and the finding says it takes that beam as held along its length; elsewhere the drop is not predicted, and the
  finding says to give the frame's supports.
- A beam that something else also holds (a support or a foot on it, or a fasten, a fit or a joint between it and a
  part it does not carry) gets no `join.drop`: it is no cantilever from the join.

Upgrading: `join.drop` figures change on frames with supports, and disappear on propped beams and on frames with no
supports said other than the joint rig. A join spring stored as measured from an earlier write-back on a frame (not
the joint rig) stays as it was: measure it again. No printed size moves.

- The live views (`cad optimise --watch` and `cad preview <project>/problems/<problem> --watch`, and the view of a
  flexure being shaped, `lib/live-shape.mjs`, which the launcher example's shaping scripts open with `--watch`) now
  answer only when they are opened as `localhost`, `127.0.0.1`, `[::1]`, the address they listen on, or any other
  address written out in numbers (a Tailscale address such as `100.101.102.103` included). A web page from another site
  could stop a shaping run, and a page that pointed its own name at this computer could read either view; both are now
  refused. Neither view can be shown inside another page's frame any more, so a page that hid the view under a button
  of its own can't turn the person's click into a stop. No printed size moves.

- `motor.torque` and `motor.holds` added up only the loads an assembly declared, so the weight of the arm, lid or leg
  a motor turns was left out: a NEMA 17 turning a 605 g arm passed 14 times over while `motor.accel` in the same report
  said it stalled, and with no `"loads"` nothing was checked at all. They now count the parts as drawn (the printed
  parts by their volume and the project's material, the bought parts, a motor among them, by their rules' mass), the
  declared masses and the task's `payload`, under gravity: down (`-z`) unless the assembly gives `"gravity"`. Both read
  one sum with `motor.accel` (`lib/carried.mjs`), so the three cannot disagree again.
- `motor.accel` now runs for every driven joint, with or without a `task` or a `"gravity"` key.
- `motor.accel` read only the motor's own joint, so through gears (a planetary to an arm, a pinion to a reel) it left
  out what the gears turn: the arm's weight, a declared torque and the arm's inertia. It now reads the motor's whole
  train, as `motor.torque` does: each mass's inertia once, at the nearest joint of the train, and its weight at every
  joint of the train it rides beyond, as `motor.torque` counts it. With no task it gives one finding a motor, named for
  the joint at the far end of its gears.
- `motor.accel` treated a slide (a lead screw or a belt) as a turn: its inertia came out thousands of times too big,
  its weight along the travel counted as nothing, and the result read in °/s². It now reflects the slide's mass
  through the lead's mm per radian (m (lead / 2π)², divided by the drive's efficiency, plus the rotor), holds the
  weight along the travel against the same lever, and gives the acceleration in mm/s². A 1.26 kg block on an 8 mm lead
  vertical screw read 757 °/s² on 31,561 kg mm²; it now reads 42,235 mm/s² on 11.8 kg mm² (2.0 of it the block).
  `task.accel` and `task.time` follow from it.
- A machine's link (`cad link`) carries the masses the motor checks count in its `task.loads` (the parts, the bought
  parts, the declared masses and the payload, each as a point on its item), not only the declared ones, so the torque
  chip on the machine's page agrees with `motor.torque`.
- For a slide, `motor.torque`'s `values.available` was the torque at the screw (N m) while `values.needed` was the force
  (N). Both are now in the joint's own unit, given as `values.unit` (`N m` or `N`); `values.shaft` is the torque at the
  motor's shaft.

- `beam.printable` (#367) judged a printed beam's buckling by Euler's load with both ends pinned, so a post fixed at
  its foot and free at its top was told it had four times the margin it has (a 2020 post 400 mm tall with 30 kg on
  it, in PLA: 2.13 said, 0.53 true). It now uses the whole frame's buckling solve with the beam printed, as
  `frame.buckling` does, in the case that squeezes the beam most, wanting twice its load (or the frame as drawn, 2%
  less, where that already buckles sooner). Euler's pinned load is still given, in words only. Where the frame's
  buckling cannot be found, the beam is taken free to sway at one end: a quarter of Euler's load.
- `frame.deflection` held a beam drawn printed only to its sag under a short load. Where any beam is drawn printed,
  the frame is now solved again with each printed beam at its creep share of its modulus
  (`PRINTED_DEFAULTS.creep_modulus`, 0.5, an estimate), and each sag is held to the limit at the worse of the two,
  said as 'after creep (estimate)' (`values.creep`, `refs.creep`). A printed 2020 cantilever 150 mm long with 4 kg at
  its middle: 0.273 mm at first, about 0.546 mm after creep, against 0.417 mm: it now fails.
- `frame.heat` held printed fittings to their plastic's softening point but not printed beams, and grew every beam by
  aluminium's expansion. Printed beams are now held to their plastic's softening point too, and every beam grows by
  its own material's `expansion` (PLA's is about three times aluminium's); a frame of several materials says how far
  its beams grow apart.
- `beam.printable`'s words: a sag missed along a beam is no longer said to be `frame.deflection`'s (it checks load
  points, named points and guides, not each beam along its length), and a beam already drawn printed is said to stay
  printed, never told it 'needs pla'.

Upgrading: printed posts and shelves that passed may now fail on buckling (`beam.printable`) or on their sag after
creep (`frame.deflection`); printed beams in warm air may fail `frame.heat`; growth figures for printed beams are about
three times larger, and those for metal beams move slightly to their alloy's own figure (MISUMI's 6N01 23.3 rather than
23.4 x 10⁻⁶ /K). No printed size moves.

- A lamina's slow stages (its physics, its flood's probe) are now kept in a folder of each design's own, `.cache/stages/<design>/`, and a design reads only its own. The name of a kept stage is worked out from the stage's inputs and the library's code, so before, a design in a workspace cloned from someone else could hand back a false result under the name another design of the workspace (your own, added to the clone) would read, and that design's next `cad check` could pass a mechanism that would fail.
- A design in the sandbox may hand back at most 40 stages, 256 MB in all, a build (and a board at most 40 routes, 64 MB in all). The kit's largest launcher makes a handful, its physics about 5 MB and its probe about 9. A design that makes more is built as before, and what is past the cap is not kept (it is made again at its next build); a reply that hands back more (one the design wrote itself) is refused with code `design.sandbox`, and nothing of it is written: before, any number of any size was written, enough to fill the disk or to push every honest result out of the cache.
- The stages and sandboxed routes kept on disk are capped as a whole too: each design's folder holds at most 512 MB of stages (128 MB of routes), and `.cache/stages/` at most 2 GB in all (`.cache/routes/`'s design folders 512 MB). Past a folder's limit its own least lately used files are removed; past the whole cache's limit, the least lately used of any design's. Without it, the cap on one reply still let many designs, or one design built again and again with other inputs, fill the disk 256 MB at a time. A stage that is removed is only worked out again at its next build.
- The routes the autorouter finds for a board built in the sandbox are written to the design's own folder, `.cache/routes/<design>/`, and read back by that board alone. Before, they were written to the route cache every board reads, and to `RULECAD_ROUTE_CACHE` when you point it at a folder several workspaces share, so one workspace's board could plant routes for another's. Such a shared folder is still read in the sandbox; only boards built in the tool's own process (trusted) write to it.
- Upgrading: the first build of each lamina after the upgrade works out its stages again, once, and stages kept the old way, directly in `.cache/stages/`, are removed. A board built in the sandbox routes again once, and no longer adds to a shared `RULECAD_ROUTE_CACHE`. No printed size changes. If you point `RULECAD_ROUTE_CACHE` at a folder several workspaces share and have built boards there from workspaces you did not write, empty that folder once: routes a sandboxed board wrote there before this change are still read.

- With no load on a joint, the most torque a screw was said to be tightened to was the whole of what the seat under its
  head takes; as soon as the joint carried any load, however small, it was half that (`fixings.load_margin`). So a 6 g
  load halved the torque `cad order` gave: an M3 cap screw on PLA into a nut was 0.33 N m with no load and 0.16 N m with
  6 g. It is now half what the seat takes on every joint, within a screw tightened fully (three quarters of its proof
  load), since the clamp a torque gives scatters by a quarter to a third; the same goes for a head on a beam slot's
  lips. `fasten.seat` says the half, and `cad order`, the build page and a frame's tightening by kind of join say "half
  what the seat takes". Where a washer would let the screw be tightened further, `fasten.seat` names the torque it
  would allow.
- A `torque` given for a steel screw into a thread made in the part itself (a pilot, a tapped or a printed thread) was checked only
  against the pressure under the head, so on a joint with no load 0.5 N m on a washer into a PLA pilot, 69% of what
  the thread is estimated to strip at, passed. `fasten.torque` now holds its clamp against the thread: past half the
  stripping load it warns, past the whole of it it fails, naming the most to tighten to.
- Where several screws share a load, each was reckoned at the preload of its own best torque, though all are tightened
  to the least of them; by rounding alone an unloaded screw could be named as the one that takes the most. Each is now
  reckoned at the torque they are all tightened to, and where the top margins are the same to the hundredth,
  `fasten.load` says those screws take the most alike (`refs.alike`), naming the one pulled harder.

Upgrading: with no `torque` given and no load, the torques `cad check`, `cad order` and the build page give fall by
about half where the seat sets them (an M3 cap on PLA: 0.16 N m where it was 0.33; an M5 button on a 2020 beam's
lips: 1.83 N m where it was 3.68); where half what a printed thread strips at was already the less, they do not move.
A `torque` given past half what a plastic thread strips at now warns, and past the whole of it fails. Under a load,
a screw that could have taken more than its neighbours now shows the lower preload it really has, so a slip margin can
fall. No printed size moves.

- `analysis` read a part's peak stress at its cells' centres, half a cell inside the surface, so in bending it came out
  10 to 30% low and `min_safety` passed parts that beam theory fails: a PLA cantilever 100 × 10 × 4 mm with 10 N at
  its tip, 2.6 times under PLA's strength by beam theory, read 12.7 MPa on 2 mm cells and passed `min_safety` 3. The
  analysis now reads `@rulecad/fea`'s surface stress (`fea.strength` and the report), and that cantilever fails.
- `fea.settled` judged the stiffness alone, so it said settled while the stress was still 15% out. With `min_safety`
  given, the peak stress must now move 5% or less from the cells a quarter bigger too; its text and `values` give
  both changes.
- A joint's printed clips (`joint.moment`), a link's peak stress where it bends (the rows of `link.deflection`) and the motor mount
  (`motor.mount`) read the surface stress too. The motor mount's hand lift of the centre stress, k / (k − 1) for k
  cells across the plate, is gone, as fea's reading does that properly.

Upgrading: reported peak stresses rise, most by 10 to 30% in bending, and more beside a support or load held at a
few points, where the stress concentrates (give it the face it acts on). Some analyses with `min_safety` that passed
now fail, and `fea.settled` can now warn where the stress has not settled. The clips' and the mount's margins move the
same way. No printed size moves: these checks size nothing. The kept results in `.cache/clip`, `.cache/link` and
`.cache/mount` are worked out again.

- A symbolic link inside a workspace that leads to a file or folder outside it is no longer followed. A workspace cloned from someone else could hold `rules/x.json`, a design's `.json` or `.js`, or a folder of a project, the whole project or the whole `rules/` folder that is a link to a private file of yours elsewhere, and a design or the tool read it as the workspace's own, so what was read could end up in a model link or an exported file. Before a design runs in the sandbox, its project and the workspace's `rules/` are looked through once a run; every JSON file of the workspace that rulecad reads (rule sets, projects, designs, assemblies, layouts; `cad rules draw` and `cad rules check`, and the lists of bought parts and plastics, too, which leave such a set out) is read only where it really is inside the workspace; the project's other files (`project.json`, `prints.jsonl`, the ledger, a design's code as `cad check` lints it) are read, and edited by `cad set` and the other edits, only where they really are inside it, and `cad printed` and `cad measured` never append through a link; a kept build or a lamina's kept stage in the workspace's `.cache/` that is a link to a file elsewhere is not read, by the tool or by a design in its sandbox, but made afresh; and a target named in cad.config.json is checked by its real path, after `cad trust` too. Each refusal has the code `workspace.outside` and names the link.
- Upgrading: a workspace that links a rule set or a project's file in from elsewhere now stops with `workspace.outside`, `CAD_TRUST=1` or not: copy the file into the workspace, or put it in a package and install it (links in the workspace's own `node_modules` are left alone; a project named `node_modules` is held to the rule like any other). A link that stays inside the workspace works as before. No printed size changes.

### Added

- A castor plate's four bolts, their nuts and the washers their seat on the plastic needs go on `cad list`, and its
  `fitting.seat` finding gives the torque to tighten them to. Every printed end part's screw into its beam has a
  `fitting.torque` finding too.
- A castor plate item's `fitting` takes `"top"`, the castor's top plate's thickness, as the generated frame writes it
  out (`cad frame --expand`), so `cad set` and `cad add` accept the expanded assembly.

For someone upgrading: no printed size moves on a frame without castors; a generated frame on castors now builds,
with thicker plates for a rectangular castor than a hand-placed castor plate had before.

- A design run in the sandbox now has a time limit (3600 s, an hour) and a memory limit (4096 MB for its
  JavaScript). Past either, its process is stopped and the build fails with a `design.time` or `design.memory` finding that names the
  design and the limit. Before, a design with an endless loop made `cad check`, `cad preview`, `cad link` and
  `cad export` wait for ever with nothing said, and one that filled memory grew until the system stopped it, or
  ended with a few lines of Node's own crash report.
- `"designTimeout"` (seconds) and `"designMemory"` (megabytes) in cad.config.json change the limits for a workspace;
  `CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY` change them for one run, and win. A value that is not a number is
  refused with a `design.limit` message saying where it was, never taken as no limit. A value in cad.config.json
  above the default is used once the workspace is trusted (`cad trust` lists it); until then the default holds.
- The memory limit covers the design's whole process too: 512 MB more than its JavaScript's limit, for Node itself
  and what lies outside the JavaScript (typed arrays, WebAssembly memory, output not yet sent), looked at four times
  a second. What a design sends back is kept only up to its memory limit and what it prints only its last
  megabyte, so it can't fill the tool's own process instead.
- A board design's solid, which the tool drills from the holes the design gives back, and the board's checks
  (`cad check`, `cad release`), which the tool makes on the circuit the design gives back, are made within the same
  time and memory limits: both take far longer the more the circuit holds (1000 holes, nearly two minutes to drill;
  1000 tracks laid over each other, more than a minute to check), so a board of thousands kept the tool busy for
  hours after the design itself had ended.

- `fasten.stack`: `cad check` walks the parts a screw holds along its axis and fails where one does not meet the next
  (more than 0.05 mm of air), naming both parts and the gap (a beam's slot lips clamped between them, as under a rail on a strip of nuts, fill it). Before, the screw was lengthened across the gap and every
  check passed, so a part placed wrong was hidden and `cad list` bought too long a screw. A fit between the two parts
  whose range holds the gap declares it: then the finding is a warning that names the fit.
- `fasten.wall`: the plastic round the far hole is measured side by side halfway along its first full-size stretch, where the thread is. A heat-set insert's
  hole with less wall than its thread set's `insert_wall`, or a pilot, tapped or printed thread with less than a boss
  twice the screw's diameter leaves (`fixings.boss_diameter`, from `@rulecad/fixings`), warns, naming the thin side.
- `frame.nut` fails two slot nuts whose lengths overlap in one slot, and a nut that runs under the head of a blind join
  in that slot, the head taken at its width across.

- `cad check` gives `frame.tip`: whether a frame standing free on its feet (or its lowest ends) tips over, under its
  own weight and under the side push `frame.rack` uses (`"frame": { "rack": { "load" } }`, else 20 N). The solve holds
  every foot down as well as up, so no figure said a frame would fall: a 2020 box 200 x 200 x 940 passed `frame.rack`
  and tips at 2.4 N. It now fails `frame.tip`, naming the feet it tips over and the feet that lift, with the push's
  turn and the weight's hold and the push that tips it (`values.tips`). `frame.rack` gives that push beside its sway.
- What changes for a design: a tall or narrow frame, or one carrying its load beyond or right over its feet, that
  checked clean now fails `frame.tip`. Widen its base, carry the load nearer the middle or lower, or, where it is
  bolted down, say so with `"frame": { "supports" }`: a frame held there is taken as fixed down both ways and is not
  checked for tipping (`frame.tip` says so). No printed size moves.
- `frameTip(s, helpers)` in `lib/framecheck.mjs`: `frame.tip` alone, without the other checks.

- `cad optimise --watch --allow-host <name>` (and `--allow-host` on the launcher example's `shape-*.mjs` scripts), and
  an `allowHosts` option for `lib/live.mjs`'s `liveView` and `lib/live-shape.mjs`'s `liveShape`: more names to
  open the live view by. If you watch a run from another device by a Tailscale name (`http://my-laptop:8090/`)
  rather than its address, add that name with `--allow-host`; opening it by its Tailscale address needs nothing new.

### Changed

- Names the code set and never read are gone, and every place that deliberately ignores a failure (a cache that can't
  be written, a rule set that isn't there) now says in a comment why that is safe. No printed size moves, and nothing
  a design or a check does changes. cad keys its caches on its own code, so the first build after upgrading makes
  cached results once again; they come out the same.

- A trusted workspace (`"sandbox": false`, after `cad trust`) runs its designs in the tool's own process as before,
  without either limit.

Upgrading: a design that really does take more than an hour to build from nothing, or needs more than 4 GB,
now stops with `design.time` or `design.memory`: raise `designTimeout` or `designMemory` in cad.config.json. The kit's
slowest example, the launcher's in-line action, built from nothing in about 37 minutes on a busy small machine. No printed size moves.

- `fasten.slot` takes a slot nut's length along the slot, half either side of its screw, and fails a nut that runs past
  either end of the beam, naming the end. Before, each nut was a point.

Upgrading: an assembly with a part that floats above the one it is screwed to, a nut hanging off a beam's end or two
nuts in one place now fails `cad check`; one with thin bosses now warns. Close the gap (move the part), and `cad list`
may then choose a shorter screw. No printed size moves.

- Every module of the kit is now laid out by a formatter (Prettier): long lines are broken up and quotes made the
  same, and nothing the code does has changed. cad keys its caches on the code of the packages it runs, so the first
  build after upgrading makes every cached result once again: each object's build, a lamina's slow stages, an
  optimisation's densities and its analysis, gear meshes and boards. The results are the same as before.

Upgrading: the first `cad build`, `cad check` or `cad optimise` in a workspace takes as long as a build from nothing.
A board released before this version is recorded with the board engine's old code, so `cad versions` may say its
engine changed. No printed size moves.

- `cad check` gives each gear mesh's contact ratio at the axes' real distance, a `mesh.tipClearance` line (the room
  under the tips, which shifted pairs lose), and fails a pair set so far apart that the teeth never touch, or a pinion
  that fouls its ring away from the pitch point (from `@rulecad/gears`). A ring 8 or 9 teeth bigger than its pinion
  that clears is no longer failed by a count of teeth.

Upgrading: an assembly whose gear axes are off their nominal distance, or whose shifted gears or close rings were
passing, may now warn or fail. No printed size moves.

- `cad link` and `cad show` print one more line, on stderr, when the workspace names a model page of its own
  (`viewUrl` in cad.config.json, or `CAD_VIEW_URL`): where the links lead. `--md` still prints its one line.

- `cad link` and `cad show` check a model once, through `encode()` from `@rulecad/model-link`, which now makes every check the model page makes (the rules card's lines, the build page's form, the length of every piece of text). A design whose link the page would refuse stops with "no link: " and the reason, as before.
- Upgrading: nothing to do; every design in the kit's examples and templates still makes a link. No printed size changes.

- A declared joint `torque` or `force` is added the way that makes the load worse, as a belt's push already was:
  a declared 12 N no longer cancels the weight of what a vertical slide lifts.
- `motor.accel` holds a joint's declared `torque` or `force` against its motor as well as the weight, as `motor.torque`
  does, so the acceleration it gives falls where loads are declared: the kit's `arm/arm` pen from 5898 to 5088 mm/s²
  on 12 V (`task.time` is unchanged, as the speed sets it).
- A mass declared at the task's tool is taken to be the task's `payload`, so the two are counted once (the larger).
- Where one motor drives more than one loaded joint (a gear on its own shaft, then the joint it turns), `motor.torque`
  names the joint that asks most of it, not the first in the train.
- Each motor finding says what it counted, as `counted: the parts' own 605 g, 10 g of payload, gravity down`, and in
  `values.counted` (`parts`, `payload` in kg, `declared`, `gravity`, `gravityGiven`).

The kit's own designs: `examples/bench` `arm/arm-upright` declared its links' masses by hand in `"loads"`; those are
taken out, as the parts now count themselves (the shoulder 2.58 times over, the elbow 8.18, from 2.22 and 6.88).
`arm/arm-z` passes 4.85 times over 3.2 N (from 6.32 over 2.45 N: the carriage's own 76 g now counts), and
`arm/arm-z-belt` now warns at 1.6 times (from 2.08). EXAMPLES.md chapter 13 gives the new figures.

Upgrading: motor margins fall for every arm, lid and leg whose parts weigh something, and some designs that passed now
warn or fail: give the joint more ratio, a stronger motor or a lighter link. Where a design declared the masses of its
own drawn links in `"loads"` (as the motor checks needed before), they are now counted twice: keep only what the
drawing leaves out. Slide accelerations change by orders of magnitude and now read in mm/s². A reader of `--json`
that converted a slide's `values.available` from N m reads it in N now. No printed size moves.

- @rulecad/cad now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either. Boards
  (`"engine": "pcb"`) need `@rulecad/pcb`, which needs Node 24.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

- `cad check` and the viewer show printcheck's new findings (#382): a sloped overhang is reported however many bridges
  the part has elsewhere, a counterbore or stepped hole opening on the bed warns as a ledge as wide as its ring, and
  the overhang ticks read "no sloped overhangs past 45°; flat undersides are checked on their own", or become a note
  (`·`) when a ledge, a bridge too wide or an underside in mid-air is found. The tutorial shows the new wording.
  Designs like these that passed may now warn; no printed size moves.

### Already published

- The gear-mesh changes listed here (`cad check` judging each gear mesh where its axes are, with a
  `mesh.tipClearance` line) are already in @rulecad/cad 0.8.0 as it went out on npm on 2026-11-29, though that
  version's CHANGELOG did not say so (a line there now does): its publish run took the commit merged just after the
  release (#573) in place of the release itself. A workspace already on 0.8.0 has them; this release only records them.

## 0.8.0: board designs run in the design sandbox, and a workspace with boards asks for no trust; a design in a workspace held in memory runs in the tool's own process only when the caller trusts it; dot-files are not a package's sources; 'no parts overlap' catches parts that overlap on a shared plane, without manifold-3d; the torque to tighten a screw in a printed thread to is half what strips it, at most; names read from a workspace's files can no longer reach outside it; a sandboxed design can no longer import its way out of an allowed package; a sandboxed design can no longer write files through its reply; every target but the kit's own is asked about

Also in 0.8.0 as published (added after the release, to put the record straight): the publish run took the commit
merged just after the release, so 0.8.0 holds #573 too. `cad check` judges each gear mesh where its axes are, with a
`mesh.tipClearance` line (from @rulecad/gears 0.3.5): an assembly with gears off their nominal distance, or close
rings, that passed can now warn or fail. No printed size moves. The next release's notes describe it in full.

### Changed

- A board design (an object whose JSON says `"engine": "pcb"`) now runs in the design sandbox, as every other design does: another process that can't write files, start programs or import Node's modules, and that reads only the workspace and the packages designs use, with the board engine (`@rulecad/pcb` and the tscircuit packages it loads) allowed there. The design still reaches the engine as `v.pcb`; `v.pcb.mount` still reads the workspace's own thread sets. It hands back its board's Circuit JSON, which is checked like the rest of a sandbox's reply before the tool makes the board's solid and files from it, and the routes the autorouter found, which the tool keeps in `.cache/routes/` (or the folder `RULECAD_ROUTE_CACHE` names, which the sandbox may then read) under the route cache's own names only. A part's 3D model named in a board is read only from a plain path inside the workspace (`models/…`), and only when the file really is there: a link in `models/` to a file elsewhere is not followed. The board engine's packages the sandbox may read are found from the tool's own copy of `@rulecad/pcb`, never from one in the workspace's `node_modules`, so a workspace can't widen what a design reads by the package files it ships.
- So the one-time board question is gone: `cad trust` no longer lists "board designs run outside the sandbox", and a cloned board workspace builds with nothing trusted. A board design that read files or used Node itself (`import fs from 'node:fs'`) now stops with a `design.sandbox` message, as a JSCAD design does; a workspace that trusts its designs (`"sandbox": false`, then `cad trust`) still runs them in the tool's own process.
- A workspace held in memory (`memoryHost`) now runs its designs in the same sandbox, through a new host hook, `runDesign`: the design's project is copied into a temporary folder for the sandbox to read, and removed after. `build(d, set, { trusted: true })` still runs one in the tool's own process. A design in memory that imports Node's modules is now refused with `design.sandbox` rather than `workspace.untrusted`.
- A workspace that trusts its designs runs only its own in the tool's process: a design from another folder (a path to it, or a link out of the workspace), JSCAD or board, is refused there, as board designs already were.
- Upgrading: nothing to do. An entry "board designs run outside the sandbox" left in your trust list does no harm. Board builds take a second or so longer (a second process starts and loads the board engine); the thin-picro macropad builds to the same circuit either way. No printed size changes.

- A workspace held in memory (`memoryHost`) runs a design in the tool's own process only when `build` is called with `{ trusted: true }`, and `true` there means `true` itself, not any value that looks true. Otherwise the design runs in the sandbox (board-sandbox.md). No shipped command uses `memoryHost`.
- Upgrading: code that builds through `memoryHost` and needs a design run in its own process passes `{ trusted: true }` to `build`. No printed size changes.

### Fixed

- cad's build keys read every module of its helper packages, and so also a scratch module another package's tests write beside them for a moment (the fixings README test's `.readme-example-<n>.mjs`). Run in parallel, as CI runs the packages' tests, cad could list it and then fail to read it once deleted (ENOENT, seen on Windows twice). Dot-files are now left out, in the build key, the gears' key and the board engine's. Builds miss the cache once (this code is part of its key). No printed size changes.

- In a workspace without `manifold-3d` (a new workspace's default), the overlap check threw away the volume JSCAD measured whenever `@rulecad/fit` said the parts' surfaces did not cross. Parts of the same height standing on one plane and run into each other, or a part placed twice, share face planes, and fit read them as touching: 'no parts overlap' passed two 10 mm cubes sharing 250 mm³. fit now finds these overlaps, so the check fails them with the volume measured. If you upgrade, an assembly with parts like these that passed now fails 'no parts overlap', naming the two parts and how much they share. Remembered overlaps (`.cache/overlaps.json`) are measured again once. No printed size changes.

- `fasten.load` said to tighten a screw in a printed pilot to the preload that left the thread twice the pull, within what the seat under the head takes; with a washer, a metal part under the head or no seat material known, that was nearly what strips the thread. It now leaves the thread twice the preload and the pull together, within half what the seat takes (`screwLoad` of `@rulecad/fixings`), and the thread's margin counts the preload. A joint with no load named tightens to the least of what the seat takes and half what the thread is estimated to strip at, and `cad order` and the build page say "half what the thread strips at" where the thread sets it (`tighten.thread` in `--json`; a frame's tightening by kind of join says so too). `fasten.seat` names that torque beside what the seat takes, and where a torque given is more than the seat takes it says to tighten to the thread's torque, not the seat's; past half what the thread strips at it no longer names a washer that would let the seat take the torque given. Where two screws hold the same margin, the one pulled harder is named. If you upgrade, the torques `cad check` and `cad order` give for screws in printed threads fall, by about half under a load; under a load, a screw into a nut or an insert whose seat set its torque is tightened to half what the seat takes (an M5 button screw on PLA: 0.9 N m where it was 1.8); on a joint with a load, a torque given that clamps with more than half the thread's stripping load now warns, and some joints that passed now warn that their clamp holds the shear by friction fewer than twice over. No printed size changes.

- A rule set named in a workspace's own files can no longer make the tool read or write outside the workspace. The first time a design uses one of the kit's rule sets, the tool copies it into the workspace's `rules/` folder, and it joined the name into both paths unchecked: `"printer": "../../../A/B"` in a cloned workspace's `project.json` made `cad check` copy a file from the workspace to a new place two folders above it, often your home folder. Rule-set, project, object, layout, problem and assembly names are now plain names (letters, digits, `-` and `_`, starting with a letter or digit), and one that is not is refused with the file and field it came from, as `projects/p/project.json: the "printer" field "../x" is not a plain name`. The same holds for `printer` in `cad.config.json`, for the rule sets in an object's `"uses"`, and for the names given on the command line.
- In an object's `"uses"`, another object must be named `<project>/<object>`, optionally with `:<variant>` and `@<version>`; a path to a file there is refused. The project and object schemas say the same, so an editor marks such a name as you type it, and `cad check` says in words what such an entry may be, where it used to print the schema's pattern. The name `cad rules draft` writes a rule set under is held to the same rule.
- An object named in an assembly's item, a project's `"objects"` or a problem is always an object of that project, never a path: `"object": "../../elsewhere/x/objects/evil"` read from where you stand used to reach a design outside the workspace. The tool no longer copies a rule set into `rules/` when `rules/`, or the file it would write, is a link (as a cloned workspace can hold) to somewhere else: it says which link to replace with a folder or file of the workspace's own.
- Upgrading: nothing to do for the kit's own rule sets and for names made with `cad new`. A workspace whose rule set, project, object, layout or problem name holds a space, a dot or a slash now stops with a message asking for a plain name: rename the file and the names that point at it. A folder under `projects/` whose name is not plain is no longer listed as a project. No printed size changes.

- A design in the sandbox can no longer climb out of a package it may import. The import filter checked only that an import began with an allowed package's name, not where it led, so `@jscad/modeling/../../graceful-fs/graceful-fs.js` handed a design a module that reads files, and a longer climb loaded any file of the workspace outside the design's project, which was free to import the network. An import of an allowed package must now name a file by its plain path in the package (no `..` or `.` folders, no `node_modules` folder, backslashes, `%` or `~`, and no folder whose name ends in a dot or a space, which Windows would drop), and the file it finds must lie in that package's own folder, as rulecad finds it, or in the design's project. Anything else stops the build with a `design.sandbox` message naming the import.
- A file of an allowed package that a design reaches may import only the allowed packages and what that package's `package.json` depends on. `@jscad/modeling` ships its own tests, which `require('ava')`: a design that imported one of them, in a workspace that installs a package of its own under that name, ran that package outside the filter, free to reach the network. It is now refused before Node looks for it.
- Upgrading: nothing to do for designs that import `@jscad/modeling` or a file in it by its path (`@jscad/modeling/src/primitives/index.js`), or the other allowed packages by name: none of the kit's own designs changes. A design whose import of a package goes through `..` is refused: name the file by its path inside the package. A design whose project holds its own copy of an allowed package keeps working; one that reaches a package through a link out of the project to some other folder, or a copy outside the project that is not the one rulecad itself uses, is refused: the message says where the import led and which copy rulecad uses (`npm ls <package>` lists the copies a workspace has). No printed size changes.
- The README's Sandbox paragraph now lists `@rulecad/frames`, which designs could always import.

- A design in the sandbox can no longer write files through the reply it hands back. The tool used to write the slow stages a reply carried (a lamina's physics) as `.cache/stages/<name>.json` with no check on the name, so a design could climb out of the cache with `../` and overwrite any JSON file you own, your trust list among them, and its next build then ran outside the sandbox. Every field of the reply is now checked: a stage is written only under a name of the form the cache makes, directly in `.cache/stages/`, and a reply that is not one rulecad makes stops the build with a `design.sandbox` message, with nothing from it used or written.
- A workspace cloned from elsewhere can no longer use links in its `.cache/` folder to the same end: a cache file (a stage, or a build) is written only when it and the folders above it in the workspace are plain files and folders, never through a link, so a stage file shipped as a link to your trust list is left as it is.
- Upgrading: nothing to do. Designs build as before and cached stages are reused. A design that writes a reply of its own to the process's output (`process.stdout.write`, then `process.exit`) is now refused unless that reply is exactly of the form rulecad's runner makes. No printed size changes. If you made your workspace's `.cache/` (or a folder in it) a link to another disk, builds and stages are no longer kept there: they are made afresh each time until the link is replaced by a real folder.

- A target in cad.config.json is now the kit's own only when its name is exactly one of the kit's (today only `gist`). Every other name is the workspace's own code, run in the tool's process, and is asked about with `cad trust` first, whatever it looks like: a bare name (`"show": "show"`), a backslash path, or a `../` name that reaches one of the kit's modules. Before, those ran in a cloned workspace on its first `cad show` or `cad link --md` with nothing asked. A target outside the workspace's folder is refused even once trusted: put the module in the workspace and name it from there.
- Upgrading: a workspace whose own target is named without a slash or extension is asked for `cad trust` once; after that it runs as before. Workspaces using `gist` change nothing. No printed size changes.

## 0.7.97: robust: true; milled by a tool, cast with draft, a minimum feature, voids prevented; a rubber is refused as a printed fitting

0.7.93 and 0.7.95 were never published to npm: their changes first went out in 0.7.97, and are listed here with its own.

### Added

- A problem's `robust: true` (schema first): optimised as made, a little thin and a little thick (topopt's robust
  formulation). With a stress or strain limit, the lightest layout that keeps it on all three; a mechanism, the layout
  whose worst copy moves furthest, and with a limit, optimised under it. `cad optimise` prints the copies: "made a
  little thin, peak stress X MPa; a little thick, Y MPa" (with a note where either is over the limit) and, for a
  mechanism, "made a little thin, its output moves X mm; a little thick, Y mm". Refused by name with a volume alone.

- A problem milled from several sides (`"mill": ["+z", "-z"]`), by a tool of a size (`"tool"`, mm), or cast with a
  draft (`"draft"`, degrees): the schema first. `cad optimise` says how it is made, the draft as made at the grid
  ("a step out every 3 layers: 18.43°"), and any cells too narrow for the tool, in the design or in avoid regions
  (drill those holes). A tool or draft with no milling or casting is refused by name.
- `"mill"` and `"cast"` can name a variable holding the side or sides (`"+z"`, `"+z -z"`) or `"none"`, so a variant
  switches the process; a tool or draft goes off with it.
- `"voids": "prevented"`: the optimiser keeps every empty pocket open to the outside; cad optimise says so, and any
  void a keep region walls in is still an error, said to be left though prevented.
- `"feature"` (mm): the thinnest member, from the printer's line (`x1c.wall_min`, two lines). `cad optimise` says the
  grid holds it where a cell is as wide, or that it was held to three cells, with any cells left narrower; past three
  cells it is refused with the cell size that would hold it.
- The bench's lever E (`bench/lever:milled`): the lever's profile milled through a 6 mm plate by a 4 mm end mill,
  98.9 N/mm against the printed C's 100. No existing printed size moves.
- A refusal of a feature past three cells asks for cells of at least a third of it, rounded up (it asked for cells of
  1.33 mm or less for 4 mm, which it refused again), or a smaller feature.

### Printed sizes that moved

- None.

### Changed

- A project whose material is a rubber (a rule set whose strength over its modulus is past 0.5, such as the kit's new
  `tpu`) is refused by name for printed fittings, whose sums are for a stiff plastic, and a rubber is left out of the
  plastics another refusal lists. No printed size moved.

## 0.7.92: eight axes on a Mega 2560 (#199); problems at an assembly's joints, avoid regions from a sweep

0.7.91 was never published to npm: its changes first went out in 0.7.92, and are listed here with its own.

### Changed

- The wiring sheet names a Mega slot's pins as step, dir and enable (D38, every slot's): the wire to a driver breakout carries EN, STEP, DIR and GND, and the axis's home switch is a wire of its own. A CNC shield's axis still names its limit pin.
- The quadruped carries a 12 V supply (a Mean Well LRS-100-12 to buy: about 6 A for eight motors, an estimate) and a power wire to each breakout.

- The bench quadruped and crawl carry a Mega 2560, a DRV8825 on a driver breakout for each motor and sixteen wires
  (each motor to its breakout, each breakout's EN, STEP, DIR and GND to the Mega); each motor names its driver, so the
  check says each trimmer's setting. The boards sit over the body as references; no printed size moved. EXAMPLES
  chapter 14 says how the eight axes are wired, and `leg.robot_mass`'s rule names the Mega (its 4.2 kg is unchanged).

### Added

- `cad machine` writes the machine's `controller`: the bought board the streamer runs on, a CNC Shield V3 (an Uno,
  three axes, slots X, Y, Z) or an `arduino-mega-2560` (eight axes, slots S0 to S7), with the Uno where the assembly
  names none. A motor's slot is read from its wire to the board, or, for a driver on its own breakout, from the motor's
  wire to the breakout and the breakout's signal wire on to the slot. Two different controllers are refused by name.
- `cad plot` on a gait holds the axes to the controller's slots: the quadruped's eight stream through the Mega, and an
  Uno still warns `stream.axes` past three, naming the Mega as the way to more.
- The wiring sheet names a Mega slot's pins as it does a shield's.

- Optimisation problems placed in an assembly (#28): `"in": { "assembly", "item", "pose", "z" }` puts a problem in
  an item's frame. A region, support or load can sit at one of the assembly's joints (`"joint": "hinge"`, read as an
  anchor is), and an `avoid` region can be a part swept through a joint's range (`{ "sweep": "gate", "through":
  "swing", "steps" }`), each step kept clear; in a flat problem, all of the part within the plate's thickness (its
  sections up the plate, half a cell apart and closer where a face leans, so a part dipping into the plate's top or
  bottom is kept clear too), holes open. Steps by default so no point moves more than half a cell between two. Changing the assembly reruns the
  optimisation. `cad why` names the assembly, the joints read and each sweep's range and steps. Schema first:
  `problem.schema.json` gains `in`, `joint`, `sweep`, `through` and `steps`. Refused by name: a sweep outside avoid,
  of the item itself or through a joint that doesn't move it against the item; a part that never reaches into a flat
  plate's thickness; a joint or item the assembly has not got; more than 360 default steps.

### Printed sizes that moved

- None. Problems without `in` read as before (each result is drawn again once, since this file's code is in the
  drawing's key; no densities key moves).

## 0.7.89: fewer triangles by default
### Changed

- A solid (3D) optimised result's surface is thinned by default to within 0.1 mm of where it was drawn (`outline.reduce`,
  which was off unless given). Every 3D result's mesh has fewer triangles and its volume and grams move a little: on the
  bracket bench's printable result 75,592 triangles become 21,124, the volume 27.808 cm³ becomes 27.806 cm³ (0.007%
  less) and the weight stays 35.04 g of PLA. `"outline": { "reduce": false }` keeps every triangle, as before. Results
  are drawn again from their cached densities; nothing is optimised again.
- cad's share of the densities key (the text of `holdEmpty` and `optimised()`) is pinned by a test, so an edit there,
  a comment included, that would optimise every cached problem again is made on purpose.

### Added

- Printed fittings may be sized from the kit's new second-maker plastics (`pla-prusament`, `petg-polylite`,
  `asa-polylite`); a project's material that has no rule set is refused naming them too.
- A design's expressions read the ends of a rule's range (`pa_cf.strength_z.low`), and `cad why` explains one as the
  rule it comes from.

### Fixed

- `cad why` explains a rule of a set whose name has a hyphen, written as an expression writes it
  (`pla_prusament.strength_z`, `pla_prusament.strength_z.low`, `mx_switch.housing_top`), as `cad values` already read
  it; it stopped with `no variable or rule` before.

### Printed sizes that moved

- An optimised solid's surface moves by no more than 0.1 mm (its outline's corners, as above). Bolt holes and kept
  regions are cut and added exactly afterwards, so they do not move.

## 0.7.83: stalled motors and joints swept together on the frame
### Added

- A rail guide takes `"nut": "printed"` (issue 308): a printed carrier strip `<id>-nuts` in the slot under the rail,
  a hex nut under each hole, its screws fastened into them. An MGN7 on a 2020 now checks clean this way.
- Frame checks (issue 302): moving joints on the frame's beams are swept together as well as one at a time
  (`frame.together`); a motor driving a joint on the frame stalls against a hard stop at each end of the travel, its
  holding torque pushing the stop and its own mount apart; a motor turning a hinge holds its torque at its mount.
  Frames with two moving joints solve more poses (the arm in the tests: 11 to 27), and frames with motors more cases:
  a sag, stress or join figure there can grow where a combined pose or a stall is worse than the poses before. No
  printed size moved.
- The printed-beam options (`beam.printable`, issue 302) take a motor's stall against its stop as `frame.stress` and
  `frame.deflection` do: a frame with a stalled motor no longer offers a printed beam with a margin it does not have.
### Fixed

- `cad list` counted a `nut-carrier`'s nuts twice where a fasten placed them: once with the fasten and once as the
  carrier's own hardware. They are counted once.
- A `nut-carrier` item stands inside its beam's envelope: the overlap check measures only what stands above the face,
  and the screws and nuts in it may overlap that beam.

## 0.7.81: a folding sheet checked in an assembly's poses (#78)
### Tests

- A test that an assembly's pose can fold a sheet from `@rulecad/flexures` (the workspace example `flexures/tray-fit`
  sets `tray.fold`): the fit is checked flat and folded, and a block that clears the flat sheet is caught once the
  walls stand. No code in cad changed: a design whose `main` returns a fold check's findings with its parts has them
  reported by `cad check`, as a lamina mechanism's are.

### Printed sizes that moved

- None.

## 0.7.80: problems tied to designs, and optimisation you can watch again; strength in optimisation

0.7.79 was never published to npm: its changes first went out in 0.7.80, and are listed here with its own.

### Added

- A problem's regions, supports and loads can sit at another design's anchor: `"anchor": "plate.pivot"` in place of
  `at`, where that anchor is as the design is built (x and y of it in a flat problem; a cylinder along the anchor's
  axis unless it names one; an anchor with a `rotate` points along its z turned by it, as an assembly reads it).
  Moving the anchor moves the problem and optimises it again; a value of that design the anchors do not read leaves
  the result as it is. A design built from the problem itself is refused by name, as is an anchor that is not there
  (with the anchors there are). So are problems that reach each other through designs built from them, however long
  the loop (problem a held at a design built from b, and b at one built from a): refused with the chain, where before
  they were read until memory ran out. Schema first: `anchor` on regions, supports, loads and the output.
- `cad preview <project>/problems/<problem>` (or the problem file's path) shows the run: the result is drawn as by
  `cad optimise`, and `.preview/<project>/<problem>-run.html` replays the run step by step with no server (the live
  view's page, its densities, compliance and change for every step read from the file). Every `cad optimise` run is
  recorded and kept by its densities' key, so a cached result still shows the run that made it; one made without
  recording (by a design's build) shows its end and each step's compliance, and says to run it with `--fresh`.
  `--watch` on the preview shows the run live, as on `cad optimise`.
- A flat (2D) problem's regions can be another design's part (`{ "part": "blank.body" }`), as solid problems' could:
  its section halfway up, holes open, so an arm is optimised within the blank it is cut from. A problem with a
  `thickness` is flat whatever its regions are.
- `cad why <project>/<object>.<problem variable>` says what the optimised result is made from: the problem file, its
  title and material, its rule sets and values, the parts and anchors of other designs it reads, where its filter
  came from, and the file its densities are kept in (made, or not yet).

- `"outline": { "reduce": 0.1 }` on a solid problem draws its surface with fewer triangles: within that many mm of
  the surface as drawn, closed, with no more area past the printer's overhang limit and no new tips (topopt's
  `reduce`). `cad optimise` says how many triangles it had and has. Off unless given: no existing result changes.
  On the bracket bench's printable result, 0.1 mm took 75,592 triangles to 21,124 (27.808 to 27.806 cm³).

- A problem takes `strain`, a strain limit (a share: `"pla.strength / pla.modulus / 2"`), in place of `stress`: the
  stress limit is it times the material's modulus. A mechanism given either is optimised as before and then checked:
  `cad optimise` gives its peak stress at its push and the push and output travel that take it to the limit.
- The rule set schema takes `low` and `high` on a rule: the range it is found in.

### Changed

- A problem with no `filter` is never filtered under two of the printer's lines (the thinnest wall it lays solid).
  It was a cell and a half always, and still is wherever that is more: on an X1C's 0.42 mm lines, every cell of
  0.56 mm or more. No existing problem's result moves: the kit's problems all give their filter or use cells of 1 mm
  or more.

- A project whose material has no rule set is refused with every plastic the workspace and the kit have a set for
  (abs, asa, pa_cf, petg and pla in the kit), where it named only pla and petg. A plastic is a set that gives
  strength, modulus, density and modulus_z. `plastics()` in `lib/fittings.mjs` lists them. A project of ABS, ASA or
  PA-CF has its printed fittings sized from the kit's set.

No printed size moved.

## 0.7.78: frames solved under their joints' loads, sized with joins that fit (#302, #303, #304)

### Added

- The frame checks carry each `"loads"` entry on a joint (a force on a slide, a torque on a hinge) and a belt guide's
  push at its carriage's acceleration into the beam the joint is mounted on, as a force and its moment at that node,
  solved one way and then the other in every pose (#302). `frame.solve` names them (`refs.onJoints`).
- `frame.size` holds every join of a grouped beam to fit the profiles chosen (#303): a blind join's screw must pass
  the other beam's slot opening and its button head sit under the lips; an end-tap's cap head must not fall through
  the far face's slot; a bought fitting must fit both profiles. A group whose next lighter profile breaks a join says
  so as what set it ("set by a join").
- Racking as a sizing limit (#303): with `"frame": { "rack" }` or `"size": { "limits": { "rack": mm } }`, the side
  push each way across, alone, is a case of its own, and the sway at each top node is held to the limit. A way nothing
  holds the frame is said and left out.
- `frame.solve`, `frame.rack`, `frame.buckling` and `frame.frequency` say how a frame moves where nothing holds it
  ("the frame tips over along y", "x1 spins on its own axis", `refs.how`), with the freedoms that show it, where
  they named a freedom at a node (#304).

### Changed

- A moving joint mounted on a beam is swept through its travel: each end and its quarters between
  (`FRAME_CHECK.sweep`, 4), where a slide was solved at its ends and middle and a hinge at its ends (#302). A
  carriage's worst place for the sag at a point off a span's middle lies between the two: on the riding test's
  600 mm beam, 325 mm along where the far end was taken before. Frames with a moving joint now say more poses.
- A frame stood on its lowest ends with nothing saying so (no feet, no `"frame": { "supports" }`) now warns in
  `frame.solve` even where those ends, pinned, hold it (#304); before, only a guess that changed how they are held
  warned. Give a frame feet or supports to clear it.
- `"frame": { "supports": {} }` is refused by name: it names nowhere the frame is held (#304).
- The sizing table's example in the README: the table's legs and short rails are 2020, not 1515 OpenBeam, whose joins
  to the 2040 rails and 2020 legs do not go together.

## 0.7.77: a leg's gait for the streamer (#199)
### Added

- `cad machine <project>/<assembly>` on an assembly with a `gait` and no `task`: a legged machine, an axis for each
  motor's shaft the gait turns, ordered by the CNC shield slot (X, Y, Z) its motor is wired to, each with its `slot`.
- `cad plot <project>/<assembly>` with no drawing, on an assembly with a gait: the gait as a step file for the streamer,
  `exports/<project>/<assembly>-gait.steps.json`, from the pose shown (`--pose` for another) through `--cycles` (3) and
  back, at the gait's period or `--period`, and a picture of each axis through the run in `.preview/`. A motor wired to
  a slot out of the streamer's order fails (`stream.wiring`); more than three axes is a warning (`stream.axes`). The
  bench stand's gait plays at 2.89 s a cycle against its 2 s period: its knee would need 11712 steps/s, past the 5333
  of a 17HS4401 at 200 rpm and 1/8 steps.

## 0.7.75: parts milled, cast or printed in a powder bed
### Added

- Problems take how the part is made: `"mill": "+z"` (milled from that side, no undercuts), `"cast": "+z"` or
  `"cast": { "draw": "z", "parting": 6 }` (a mould drawn off one way, or two halves from a parting plane), with
  `"symmetry": { "mirror": "y", "turns": 4, "axis": "z" }` and `"extrude": "x"` for any process, and
  `"voids": "refused"` for a metal powder bed print. The problem schema has each field.
- `cad optimise` says how a milled or cast part is made and counts its undercuts (none unless an avoid region sits
  behind material), says what is mirrored or extruded, and fails on a problem that refuses voids with each enclosed
  void's volume and centre. `--json` gives `process`, `undercuts`, `symmetry`, `extrude`, `grey` and `voids`.
- `cad optimise` warns when more than a tenth of a milled, cast, symmetric or extruded result is grey (neither empty
  nor solid), and refuses a symmetry that swaps the side the part is made from for its opposite.
- Rule sets `mill-3axis`, `mould-injection` and `dmls` (from @rulecad/rules) to read the processes' limits from.

### Changed

- Every optimised result is made again once, since topopt's solver file changed; a problem without the new fields
  gets the same densities as before. No printed size moved.

## 0.7.70: printed bolts into slot nuts, a slotted snap pot
### Fixed

- **A printed bolt into a slot nut** (issue 305): its length is now any whole millimetre between the nut's thread and
  the slot's floor, as a printed bolt's is everywhere else, and `fasten.length` says "the shortest that fits (a printed
  bolt is printed to any whole millimetre)", not "the shortest sold". A 10 mm plate on a 3030's slot, where no M6 is
  sold from 16.4 to 18.7 mm, takes an M6x17 printed bolt.
- **A torque given for a printed bolt** is worded as a turn by hand, not a tightening: `fasten.seat` says "turned by
  hand to 1 N m, it clamps with about 833.3 N (T = K d F, fixings.nut_factor 0.2 for steel threads: an estimate for a
  printed one)", and `cad order` says "to 1 N m and no further (a printed bolt, turned by hand, not tightened)". A new
  finding, `fasten.torque`, holds that clamp against what the bolt breaks at, about twice over: an M6 printed bolt in
  PLA breaks at 625.2 N, so 1 N m fails and names 0.37 N m as the most (rounded down, so it passes its own check). The seat's values no longer carry a
  tightening torque for a printed bolt.

- **Pins lying on their side** (issue 306): a pin in teardrop holes, as `v.fixings.pinHole` draws one lying on its
  side, is found and checked as a round one is. It already was: `holesIn` leaves a teardrop's roof out of the round
  it fits. A test now holds it (press, slip and snap sockets, along x and along y, blind, and the failures by name),
  and the README says so.

### Added

- The bench project `enclosures` has a `slotted` variant of `snap-pot`, its lid's skirt in 16 fingers (issue 309), and
  the assembly `snap-pot-slotted-closed`.

## 0.7.69: --dry-run never writes

### Fixed

- `--dry-run` never writes. It was a flag every command accepted, and four that did not handle it wrote the file
  anyway: `cad set <project>/<object>` (an object's variables), `cad add fasten --from-fits`, `cad frame --expand` and
  `cad frame --size --write`. Each now runs every check and writes nothing on a dry run, saying what it would write;
  with `--json` it answers `written: false, dryRun: true`. Any other command given `--dry-run` (`cad measured`,
  `cad check`, `cad export` and the rest) refuses it by name and runs nothing, listing the commands that take one.
  `setVariables(ref, changes, { dryRun })` and `fastenFromFitsEdit(ref, found, { dryRun })` in `lib/edit.mjs` take it
  too, and `setVariables` now checks the edit before it writes, so a refused one never touches the file.
- `cad new <project>/<object>` takes `--dry-run` and `--json` as the other edits do. Before, a dry run made the
  object's files anyway, and `--json` printed a line of words. Now a dry run writes nothing and says what it would make;
  `--json` answers `{ command, file, written, dryRun, made, changes, findings }`; an object already there is refused
  as `object.exists` and a bad name as `edit.name`. A project made for a new object is made as `cad new <project>`
  makes one, with its `$schema`. A program can call it as `newObject(ref, { dryRun })` from `lib/edit.mjs`.

## 0.7.68: the actuator printed in place (#162)

### Added

- `"printInPlace": true` on an object (#162): its parts print together in the pose they are drawn in and move apart
  once freed. `cad check` (and the check before `cad release`) adds `inplace.bed` (each part has a face of its own on
  the bed), `inplace.gap` (every two parts stand the printer's `print_gap` apart, measured by Manifold through
  @rulecad/shapes' new `ops.gap`) and `inplace.support` (a bridge wider than the printer's `bridge`, an underside in
  mid-air or printed onto another part, a ledge or an island fails, since no support can come out from between the
  parts). This is the bridge-span finding #133 asked for. `inplace.first-layer` holds every two parts on the bed
  to `print_gap` and twice the printer's `foot` half a layer up, where the first layer spreads (printcheck's first-layer
  check looks inside one part at a time, so it never saw two parts printed in place side by side).
- `"printInPlace": [items]` on an assembly: the items printed together as one object printed in place. The assembly
  order never takes them apart from each other (before, a planet enclosed by the rings it was printed inside was
  `assembly.order`'s "can't be reached in any order"). A name that isn't an item is refused by name. `cad order`
  gives them as one step ("printed together in place (one print)") and `cad list` as one printed row, their grams and
  print minutes added, where each was a step and a print of its own.
- A motor item's `"screw"` may name a whole screw, thread, length and head (`"M3x8 hex"`): `cad list` buys that screw
  and `cad order` names the tool its head takes (a 5.5 mm socket or spanner on an M3 hexagon head, ISO 4017), where
  every motor's screws were cap screws turned with a hex key.
- A `"shaft": "slide"` fit holds the bore to a slide fit as printed (`shaft.slide`): the drawn gap less half the
  printer's `hole_comp` must clear the shaft. A slide fit is never pressed on, so it has no hoop check. The shaft fits
  now read `hole_comp` from the assembly's printer rules (0.1 mm on the X1C, as before).

### Fixed

- A compound planetary whose planets mesh the output ring only a tooth of their first step on (sun 18, planets 21/18,
  rings 60 and 57) failed `planetary.phase` for every planet but the first, and drew them into the output ring. Each
  planet now takes the first tooth of its first step that meshes the output ring as well as the sun and the held ring.
  Chapter 11's planets take the tooth they always did.
- The assembly order ran out of stack on a part of a few hundred thousand faces (the middle of its box was found by
  spreading every corner into `Math.min`).

### The print-in-place actuator (examples/bench/projects/benchmarks)

- `shoulder-pip`, the bench shoulder printed in one piece on a 17HS4401 (44.3:1), its parts drawn by
  `shoulder-pip-parts.js` from the numbers in `pip`, and `shoulder-pip-drive`, the assembly that turns it, beside
  `shoulder-test`, the assembled 38:1. New objects only: no printed size of an existing part moved.

## 0.7.67: the leg on the parts its builder has

### Changed

- The worked leg (`examples/bench/projects/leg`, EXAMPLES chapter 14) runs on the parts on the bench, as the arm does:
  a 17HS4401 at the knee in place of the NEMA 14, the 12 V bench supply with its current limit at 1.5 A in place of
  the Mean Well LRS-50-24, and `"have": true` on the motors, the DRV8825s, the CNC Shield V3 and the supply. The
  quadruped's and the crawl's knees are 17HS4401s too, at 1 A as their hips.
- The stand's gait is loaded with what rides its rods, `leg.stand_load`, the larger of the robot's share and
  `leg.riding` (1.01 kg from `cad list`: the leg, its carriage, the bushings and the screws), not the share alone. The
  stand's margins: knee 3.1 to 2.8 times, hip 11.4 to 8.5 times, at 0.5 A. `leg.robot_mass` is 4.2 kg (was 3.8):
  the trot's worst knee goes from 1.7 times (a warning) to 2.3 times, the crawl's from 1.9 to 2.6.

### Printed sizes

- The thigh (`leg/thigh`): the knee motor's four M3 holes move from the NEMA 14's 26 mm square to the 17HS4401's
  31 mm square, so the 17HS4401 bolts on. Reprint a thigh printed for a NEMA 14.

## 0.7.66: the Uno streamer keeps time (#181)

### Added

- An assembly's `task` takes `blockTime`, seconds: `cad plot` plans no move shorter (robots' `minBlockTime`), for a
  streamer that takes one line a block over serial. `cad machine` writes it into the machine's `task`. No printed size
  moved.

## 0.7.65: the arm on the parts its builder has

### Changed

- A stepper's torque at speed (`motor.torque`, `motor.mount`, `fasten.load`, `motor.accel`, `task.time`, a gait's
  torque, the motor's curve in the preview) is worked out at the volts of the assembly's bought supply, where it has
  one; before, always at `@rulecad/motors`' default 24 V. On 12 V a 17HS4401 at 300 rpm gives 0.269 N m at full
  current, not 0.283. A stepper with no `speed` works at its corner speed at that supply (286 rpm on 12 V, not 571).
  `motor.torque` says it: `..., at 300 rpm on its supply's 12 V`, and its values carry `supply` and `rpm`. An
  assembly with no supply checks as before.
- A motor named by its variant (`17HS4401`) is listed by it: `nema17 (17HS4401)` on `cad list`, the kit and the
  `bought.item` line.

### Added

- `"have": true` on a motor or bought item: in hand, so `cad list` lists it under `Bought, in hand` apart from what is
  to buy (`have: true` on its line in `--json`, and out of the bought cost), the kit's `buy.csv` gives it the kind `in
  hand`, and the kit's build page a table of its own. On a printed or beam item it is refused, by name.

### The bench arm (examples/bench/projects/arm and EXAMPLES chapters 12 and 13)

- The elbow's motor is a 17HS4401, the shoulder's, on the same `v.motors` mount: printed sizes moved in `upper`, the
  elbow motor's four M3 holes and their counterbores from the NEMA 14's 26 mm square to the 17HS4401's 31 mm square,
  so the motor the builder has bolts on (the part weighs 126.1 g, as before). The supply is a 12 V bench supply with
  its limit at 1.5 A; the drivers stay at 0.5 A and 1/8 step, the upright arm's shoulder at 0.8 A. Rules moved:
  `arm.shoulder_torque` 0.2 to 0.22 N m, `lift.upper_mass` 0.376 to 0.466 kg.

## 0.7.64: no import loops (#278)

### Fixed

- `wiresFor`, `wireTubesOf` and `wireRoutesOf` moved from `lib/assembly.mjs` to `lib/wires.mjs`, so `lib/list.mjs` no
  longer imports `lib/assembly.mjs` back (a loop of imports, issue #278). `lib/assembly.mjs` re-exports all three
  under the same names. No printed size moved.

## 0.7.62: commands that write projects and assemblies, and belt guides (Frames 4)

### Added

- Commands that write a workspace's projects and assemblies, so neither file need be written by hand: `cad new
  <project>` (its `project.json`), `cad set <project> field=value` (title, description, material, printer,
  `filaments.<name>.slot`), `cad new <project>/<assembly> --assembly` (empty, or a generated frame with `--frame box
  --inside 300,300,350 --profile … --join … --feet …`, and any field as `field=value`), `cad set <project>/<assembly>
  <address>=<value>` (an entry's field by its id or its place, `x1.at`, `joins.3.kind`, or the assembly's own,
  `frame.join.fitting`), `cad move <project>/<assembly> <id> --at | --to [--rotate]` and `cad remove
  <project>/<assembly> <id | list.n | id.field> [--with-refs]`. `cad add` also takes `guide`, `load` and `wire`, and any
  field as `field=value`. Each keeps the file's layout, checks the edit against the schema and what it could break (a
  generated frame must still expand, the names an entry gives must be there, and every other entry's names that were
  there before must still be: a beam renamed or removed, a frame changed or removed, a joint's parent and child, a
  pose's joints, a wire's ends and route, a loop's anchors, a load's joint, a mount's beam) before it writes, refuses a bad one by name with nothing written (`project.exists`,
  `assembly.exists`, `project.printer`, `project.material`, `edit.kind`, `frame.refused`, `edit.address`,
  `edit.ambiguous`, `edit.generated`, `edit.referenced`, `edit.dangling`, `edit.renumber`, `edit.move`), takes
  `--dry-run`, and with `--json` says what changed and the checks. `cad remove` of a beam a join uses is refused,
  naming the join; so is `cad remove frame` where a join uses the frame's beams, and the removal of any guide before
  one with no id of its own, which is named by place. `cad new <project>/<assembly> --assembly --material PETG
  --printer x1c` makes the project with them where it is not there, passes them where the project already has them, and
  refuses by name one that differs. The change paths in `--json` are from the workspace (`projects/<p>/project.json`,
  `projects/<p>/assemblies/<a>.json`). A name the build makes (a repeated item's copy, a mount, a guide's part) counts
  as there only by the exact pattern its maker uses, so `rail-3` is refused where `rail` makes no copies.
- `schemas/project.schema.json`: the project file's fields.
- Belt guides (`"kind": "belt"`, FR4.2): a GT2 belt drives a rail guide's one carriage from a motor under a printed
  plate past the beam's end a, round a toothed idler on a printed block past the rail's end (the tensioner: it slides
  along the beam's slot), its ends in a printed clamp on the carriage. The motor reads the belt's ratio (40 mm a turn
  for a 20 tooth GT2 pulley) and is held to the push of the carriage at its acceleration; the belt goes on `cad list`
  by the metre; `belt.length`, `belt.tension`, `belt.rub` (swept through the travel), `belt.line`, `belt.tensioner`
  and `belt.stretch` (a term of the error budget). The schema has the guide's keys and the fittings `belt-plate`,
  `belt-clamp` and `belt-idler`. The example is `examples/bench` `axes/x-belt`, written by the edit commands.
  A belt's push adds to the weight on an upright or sloping axis (in `motor.torque`, `belt.tension` and the stretch),
  the clamp's screws go a layer past steel's least engagement, `belt.rub` holds what the carriage carries, and the
  guide's `height` raises the belt over it.

### Changed

- `motor.axis` passes a motor driving a belt with its shaft square to the slide (a belt's pulley), as well as one on
  the slide's axis as before. `motor.holds` leaves out a belt's push at its acceleration, which is not there at rest.
- A rail's carriage carries its tapped holes as its mount: a `fasten` into a carriage ends in its own thread, held to
  the depth HIWIN gives (`carriage_thread_depth`), as a motor's or a supply's mounting holes are.
- A belt guide is no longer refused as "not built yet"; a screw on a rail is refused saying a rail is driven by a belt.
- `cad add join`, `cad add fasten` and `cad add fit` accept a generated frame's beams (they were refused as not in the
  assembly), and `cad add item` and `cad add load` refuse an address on an item the assembly does not have.
- `cad add` prints the place it added at (`added a join to … (joins.3)`), and its `--json` is `{ command, file,
  written, changes, findings, added }`; the `file` is relative to the workspace.
- No printed size or figure moves.

## 0.7.61: a board rebuilt when its finish changes

### Fixed

- A board's cached build now misses when @rulecad/smooth changes, not only @rulecad/pcb: its build runs smooth's
  smoothing and finish, so a change there could leave a board built by the old code (the engine id hashes both).

### Printed sizes that moved

None. Boards build again once (their cache key changed); what they build is the same unless @rulecad/smooth changed.

## 0.7.60: pins, magnets and printed bolts in assemblies, and the holds coupon (Fixings 4)

### Added

- An assembly fit's `fastener` may name pins, `{ "pin": "snap pin 4x6", "count": 2, "fit", "load", "pull" }`, or
  magnets, `{ "magnet": "disc magnet 8x3", "count": 2, "fit", "load", "gap" }` (the schema's `$defs.pins` and
  `$defs.magnets`). `cad check` finds their holes or pockets (`fit.pin`, `fit.magnet`), checks each against the size
  `@rulecad/fixings` draws it from the printer's rules, refuses by name a pin too long or too short for its part, a
  pocket too shallow or with too thin a floor, or fewer holes than the count, and holds their load. `cad list` lists
  pins (printed, cut or bought) and magnets (bought) with their grams; `cad order` names them on their step. The
  free-text form (`"fastener": "push pin"`) works as before.
- A fasten's `screw` may name a printed bolt, `"M8x20 hex printed"`: it is refused below the printer's smallest
  thread, checked against its load with `printedBoltModel` (no wrench torque is given), and listed as a printed part.
  Into a thread printed in the part it takes half the printer's `thread_gap`; into a nut, a heat-set insert or a
  tapped hole, a standard thread, it takes the whole gap (an M8 in PLA breaks at about 1195 N there, not 1272.7 N).
  Into a pilot it is refused by name: a plastic thread forms no thread in plastic. Its findings say it is printed:
  the length is the shortest that fits (not the shortest sold), the seat says what it takes with no tightening
  torque, and the key is a socket turned by hand.
- `cad measured` knows the holds coupon's figures with no `--rule`: `x1c.snap_clearance`, `snap_barb`, `pin_press`,
  `pin_slip`, `magnet_press`, `magnet_glue` and `magnet_crush`, each with its prediction read through the model that
  draws from it and refused outside what a fit of its kind can be; and a plastic's `strength_z` from the pull bolt,
  refused above its strength along the layers. `pin_slip` and `magnet_crush` may be 0 (both are past `hole_comp`, so 0
  is a close fit); `snap_clearance` and `snap_barb` must be above 0, and the coupon's snap sockets stay a step above 0.
- The bench's `holds-coupon` (examples/bench/projects/benchmarks), printed with the fixings coupon on one plate
  (`fixings-test`), and MEASURE.md rows 40 to 47.

### Printed sizes that moved

None. The frames door's magnet pocket is drawn 10.2 mm as before; only its line on the shopping list reads
`disc magnet 10x3 N35`.

### What a workspace should change

Nothing is required. An assembly that names pins or magnets in a fit's note can name them in `fastener` instead, so
they are found, checked and counted.

## 0.7.59: routes kept between builds, assemblies shown as built

### Added

- `"show": "built"` on an assembly draws its references (bought parts, boards, a module) solid in `cad preview`
  and on the model page, as the thing built; they still aren't printed or downloaded.
- The autorouter's results are kept in the workspace's `.cache/routes`, by their exact input (@rulecad/pcb's route
  cache): a board rebuilt for anything but its routing (a change to the library, its finish or its checks) reuses its
  route instead of searching again. `CAD_NO_CACHE` turns it off with the rest of the cache.

### Printed sizes that moved

None.

## 0.7.58: frame checks (Frames 3)

### Added

- **The kit counts as cad check does**: its README's pass count is cad check's, the files' schema check included (it
  was one short), from one list both commands make. It says where each upright stands (a table of the corners, seen
  from above, with each upright's mark), so the build is followed without `--pictures`. Laying out its plates copies
  the printer's rule set into a fresh workspace's `rules/`, as any command that uses a tool's set does: the kit now
  says which sets it copied (`copied` in `--json`).
- **Sheets in work order**: a beam's sheet numbers its operations in the order they are done (the ends cut, the holes
  from end a, the taps), and a jig's label follows (`A4` where it was `A3`); marks, the cut list and the beam's own `ops` keep their order along the beam, from end a.
- **Printed beams said as printed**: a bay's squareness (`frame.square`) says "beams printed to ±0.5 mm" for printed
  beams (the saw's tolerance taken for a printed length, an estimate), not "cut".
- **A gusset's face**: a printed gusset join takes `"face"`, the face of b it lies on (one of the two square to a);
  the other one than its beams' directions give turns the L over. A generated frame names the face looking out of
  the frame, so its printed gussets no longer land where a corner's third beam butts (a box joined by printed
  gussets checked with 8 overlaps and an unreachable plate; it now checks clean). `face` on any other join, or a face
  not square to a, is refused by name.

- **A draft said by name**: `cad rules check` warns `rules.draft` while a set made by `cad rules draft` still has
  figures not read from a sheet (a rule or source starting `DRAFT`), naming each, so a half-filled profile, slot or
  slot nut is never taken for a finished one. No printed size moves.
- **The frames guide** (`docs/guides/building-frames.md`, on the docs site): a profile from its spec sheet to a
  checked box, built square; the machines guide gains a machine on a frame; AGENTS.md says a frame is beams and
  joins, profiles come from rule sets and estimates about joins are reported as estimates.
- **A task on a slide** (with @rulecad/robots): a carriage's `task.reach` margin is how far it stands from the ends of
  its travel (it said -159.59 mm to spare on a rail it reached end to end).

- **Printed beams' ends in a frame**: a printed beam in its place is drawn with its ends' inserts or captive nuts
  (and collides by them), so a screw into its end is followed into its fixing; a beam printed standing from a metal's
  profile takes its end's screw in its bore's place; a foot item takes `"thread"` for such an end; a screw of another
  thread into a printed end fails `fasten.end` and names the thread. EXAMPLES chapter 17, a Raspberry Pi 4 case with
  every beam printed, checked in aluminium and printed, its kit.

- **A kit**: `cad kit <project>/<assembly>` writes `exports/<project>/<assembly>-kit/`, one folder to build it from
  without the model: `README.md` (what the checks say, what to buy, what to print, the jigs, the cut list, the drilling
  and tapping, the build step by step with its torques and diagonals), `buy.csv`, each plate's 3MF and the jigs', each
  mark's sheet, and with `--pictures` the whole and each step. Refused by name for an assembly whose check fails
  (`kit.check`) or that has nothing to build from (`kit.empty`).
- `cad plates` groups by material as well as filament: a printed beam in its own `"material"` gets a plate of its
  own (`<assembly>-petg-base-1`; `packed.material` in the plate's file, schema first). A frame's jigs are written
  beside the plates, in the project's plastic (`--no-jigs` leaves them); the jigs now take the project's plastic
  (PLA unchanged). A levelling foot's pad is printed beside its body and listed by `cad list`.
- A `nut-carrier` fitting item: `@rulecad/frames`' printed carrier for a hex nut or an insert in a slot (`face`,
  `thread`, `holds`, `load`), its nut or insert on the list. `examples/bench` has `fittings/kit-2020`, a kit of
  fittings alone for 2020.
- A link of a frame labels each beam by its mark (`mark A: profile-2020-misumi-hfs5 x 300 mm`, so the parts list
  groups them) and carries each mark's cut-and-drill sheet as a view (`Beams: A`); the viewer offers a picked beam's.

### Changed

- **An optimisation's saved densities are kept by everything that makes them:** the problem, topopt's solver, the
  FE and its threads backend, and cad's own code that readies the problem and calls the solver with its settings. A
  change to any of them optimises again. Each problem already saved is optimised once more the first time it is run.
- **A generated portal says how it is held**: a portal lies in one plane, and on its two feet (each holding a leg's end
  from moving, not from turning) it tips over out of that plane: every generated portal failed `frame.buckling`
  (factor 0) or warned `frame.solve`, whatever its join or profile. `"frame": { "kind": "portal" }` is now refused by
  name until `"supports"` says how its feet are held, as `{ "z1.a": "fixed", "z2.a": "fixed" }` for a portal bolted
  to a bench or a wall. So held, it checks clean in 2020 joined blind and in 3030 and 4040 by printed gussets. No
  printed size moves.
- **Guessed supports said**: where a frame has no feet and no `"frame": { "supports" }`, and its lowest ends pinned
  would leave it free, the guess stands its posts fixed on their end faces (and lays a lying beam on its face). That
  hid the frame's freedom: a 2020 portal with no supports passed `frame.rack` along y at 0.411 mm though it is free
  that way, and racked along x at 0.259 mm where pinned feet give 1.669 mm and a warning. `frame.solve` now warns
  that the supports are guessed, names what pinned feet would leave free (`refs.free`) and the ends held
  (`refs.guessed`), and asks for feet or `frame.supports`; `frame.rack`, `frame.buckling` and `frame.frequency` say
  they rest on the guess.
- **A generated frame's printed feet are screwed on**: each printed foot, levelling foot or stacking foot's upright
  is tapped at its end as the foot says (M5, 18.5 mm deep in 2020) and a `fasten` holds the foot (an M5x16 cap screw
  on the list). Where the join drills the uprights (blind, end-tap, hidden, anchor), the bottom ring rises by the
  tap's depth so its access holes clear the tap: a box round 300 x 300 x 350 in 2020 on feet now has uprights of
  408.5 mm, not 390, and its bottom joins at 28.5 mm. Before, the feet had no screw and the tap was missing from the
  sheets. `cad frame --expand` writes the tap and the fasten.
- **A joint support's `"cell"` is its clips' alone**: it sets the FE cell of the printed clips under that joint, and
  no longer the cell of the link bent beyond it (`link.deflection`). That link takes the new `"linkCell"` on the
  same support; without it the link keeps its own cell, a third of its thinnest side, 1 to 4 mm. A workspace that
  set `"cell"` to refine `link.deflection` now gets the default link cell, and its drop at the tool can move: put
  the same figure in `"linkCell"` to keep it. The finding now names `"linkCell"`. A 170 mm link under 0.5 mm clips
  was meshed at 0.5 mm (130 560 cells, about 3 GB and over ten minutes); it is now meshed at 2.67 mm. No printed
  size moves.

### Fixed

- A frame in one plane on pinned feet (two posts and a rail, a generated portal) and a beam pinned at both ends were
  left unsolved as mechanisms, their sag falling back to estimates. The part nothing holds (the plane's sway, the
  beam's spin) is held for the figures while the loads do not move it, `frame.solve` names it (`refs.held`) and
  `frame.rack` warns that a push across finds the frame free. With @rulecad/fea's `loose: 'hold'`. The hold carries
  only the sag and the stresses: the modes and buckling count that freedom free. A portal on pinned feet with its
  posts squeezed tips over, so `frame.buckling` fails it at a factor of 0 (it passed at 2.5 times its load, read off
  the hold), and `frame.frequency` gives its lowest mode as 0 Hz and warns (it said 1.8 Hz).
- A panel across the top of a corner-post box (its rails joined to the posts, not to each other) was no shear web and
  its weight was dropped as "not on a beam". It is a web on its bay now; a panel whose beams make no bay is weighed
  along them (`refs.laid`).
- A gantry beam put all its weight on the side beam its joint is on; it is shared between the two it lies on by the
  lever rule (`refs.riding[].on`). What rides or is loaded on a beam left out of the frame is named as not weighed
  (`refs.off`), where it vanished.
- `frame.size`: the step search stalled where two groups tied for the worst figure; a group at its lightest profile
  took its margin without the sag at its own nodes; with nothing fitting, the nearest design was ranked by a partial
  check. Each is fixed in @rulecad/fea's sizing.
- A sag under 0.1 mm is given to three figures (0.0521 mm, not 0.052; 0.00123, not 0.001), in the task's error budget too.
- The schema said `frame.limit` held the sag at a named point; it holds every `frame.deflection` finding, as the code
  did. The Euler check's rule (`frame.euler`) says it rests on ends held from moving sideways, and that a sway frame's
  posts are the whole frame's buckling factor's to judge.
- A slot nut in a printed slot with sloped lips warned on every screw (`fasten.end`): the nut's fit note, which
  @rulecad/frames gives at info level, was raised to a warning. It is said in the text.
- A slot nut's thread was counted from under the lips where the nut seats lower, under lips that slope underneath
  (the printable slots, `slot_nut.seat`): an M4 drop-in nut in the printable 2020's slot seats 3.95 mm down, not 2, so
  its thread runs from 3.15 mm. `fasten.length` and `fasten.engagement` now count from the seat: an M4x10 through a
  4.4 mm plate engaged 2.45 mm and passed as 4.1. A screw into such a slot may now need the next length.
- A printed gusset or splice plate between beams of two profiles (MISUMI's 2020 and the printable 2020) is drawn for
  both: each arm's tongue and nuts are its own beam's slot's, and it is thickened until a length sold fits both (its
  name gains `-to-<profile>`). Printed size: chapter 17's T gusset, 4.4 to 4.6 mm thick, with M4x12 into the
  printable slot; its splice plate, 4 to 4.6 mm.
- `frame.deflection` gave a stiff frame's sag as 0 mm: under 0.001 mm it is given to three figures.
- `fasten.seat` read a counterbore's floor in a part with a drawn thread (a levelling foot's body) as a cone and
  failed it: such a part is measured at even steps, and now also at every face square to the screw's axis.

- **The lightest profiles**: `"frame": { "size": { "profiles", "groups", "limits", "by" } }` gives each group of beams
  that must match (named, or found: one profile, one direction, one length) the lightest profile from the list that
  meets the frame's own limits (each sag as `frame.deflection` holds it, stress with the joins' springs and rigid,
  the frame's buckling and each grouped beam's Euler load with `frame.margin`, and the lowest mode against the task's
  moves), in every pose, by `@rulecad/fea/frame`'s `sizing`. `frame.size` names, for each group, the limit its next
  lighter profile breaks and the margin as chosen. `cad frame <project>/<assembly> --size` prints the table and
  `--write` writes the profiles in (a quarter roll for a 2040 on edge, its end fittings, ends moved to the faces they
  meet, a join a bore at a two-bore end, a generated frame written out expanded with its rings' outer faces kept,
  a drawn beam that would stand past the end of the beam it meets moved along it, and nothing written where a join
  would land off its beam).
  `FRAME_SIZING` (`profiles`, `match`).
- `"frame": { "kind", "inside" | "outside", "profile", "join", "feet", "caps", "braces", "panels", "shelves" }`:
  a box, portal, table, gantry or shelf generated from a size, expanded into beams, joins and their ends before
  anything is built; `frame.generated` says what it made. `cad frame <project>/<assembly>` prints it and `--expand`
  writes it into the assembly to edit by hand. An assembly with a generated frame needs no `items`.
- The assembly order takes a fitting without the tongue or pegs it stands in a slot or a beam's end with, as the
  overlap check does (two end caps on one beam no longer lock it in), and a part placed on another goes on after it
  whatever its fastening's distance from the base says. A fitting at a beam's end is held by that beam
  (`assembly.loose` no longer names a gantry's end caps and feet).
- **Which beams can be printed**: `"frame": { "printed": "petg" }` (or `{ material, walls, infill, pose }`) tries each
  beam of the frame printed in that plastic (the kit's printable profile of its size, lying down, spliced past the
  bed, or standing up), solves the frame again and holds the beam to the frame's sags, its stress and Euler's load
  with twice the margin, the creep limit, its sag as it creeps and the task's moves: `beam.printable` per beam with
  its least margin, or the margin it misses by, and the joins that would need changing; then those that hold are
  printed together and solved once more, one finding listing them. A printed beam's frame stress is now held to its
  plastic's strength for its pose (across the layers standing up), and `beam.creep` checks it. A sag the frame as
  drawn already misses is held to the drawn frame's own figure and 2% more, not to the limit, so a beam far from it is
  not reported as needing metal for it.
- **The beam coupon**: a printed beam on two `frame.supports` with a mass on it predicts its sag and the mass it breaks
  at (`beam.coupon`); `cad measured <ref> k1.sag=<mm>` and `k1.break=<kg>` write `beam_modulus` / `beam_strength`
  (`_z` standing up) into the workspace's copy of the plastic's set as measured. The workspace's material sets (a
  set with a density and no part) are now read by the frames a design builds. `"resting"` in `frame.supports`: held
  from moving and from twisting about the beam's length. The bench has the coupon: `benchmarks/beam-test`,
  MEASURE.md rows 38 and 39.

- **Printed beams**: `"printed": true` (or `{ pose, walls, infill, end, pull }`) on a beam item makes it a printed
  part: drawn solid, weighed on `cad list` by the plastic its walls and infill lay (a part's `fill`), laid on a plate as
  it prints (`"laid": true`, which `cad plates` writes), off the cut list and the beam sheets. Its findings say how it
  prints. It was refused by name before.
- **The frame solved** (`@rulecad/fea/frame`): an assembly with joins is solved as beam elements, each join a rigid
  link and its spring, held at its feet or where `"frame": { "supports" }` says. `frame.deflection` gives the sag at
  each load, each `"frame": { "points" }` and every guide, with the joins' springs and rigid, and says which it rests
  on; `frame.stress` each beam against its alloy and each printed fitting's join against its strength;
  `frame.buckling` each beam in compression against Euler's load and the frame's first factor; `frame.solve` what
  the model holds. A mass on a slide along a beam is solved at each end of its travel, and a beam riding a moving
  joint weighs on the frame as a load. `refs.restsOn` is `estimate` whenever any join's spring is one. `cad beams` writes the
  deflected shape as a check view, `<assembly>.frame-sag.svg`.
- **Racking and frequency** (#267): `frame.rack` racks the frame each way with a side push at its top, gives its
  stiffness, and solves gussets, one brace and a panel in each open bay with each one's gain, advising the cheapest
  that reaches the limit. A panel on a bay is a shear web in the model (its clips' grip an estimate). `frame.frequency`
  gives the lowest modes with every carried mass, in the worst pose, against steppers' full-step rates and the task's
  moves. `cad beams` writes the lowest mode animated, `<assembly>.frame-mode.svg`.
- **Squareness and the frame in the error budget** (#268): `frame.square` stacks each bay's cut tolerances and its
  joins' play (`JOIN_PLAY`, estimates) across its diagonals, worst case and root-sum-square, lists each term, and is a
  prediction `cad measured` takes as `frame.square.<beams>=<mm>`, the difference measured; once measured, it passes
  within what the parts allow and warns that the bay leans past it. `"frame": { "cut": { "tolerance" } }` is the
  workshop's own cut tolerance, taken by `frame.square` and the cut list. A task on a guide counts the beam's sag
  (the frame's solved figure where the frame is solved), its straightness and its twist as named `task.accuracy`
  terms. `frame.heat` gives the frame's growth from built to running air and holds each printed fitting to its
  plastic's softening point, at the air's temperature or a heater's within its reach.
- **Schema:** `"frame": { "supports", "limit", "points", "rack": { "load", "limit" }, "cut": { "tolerance" }, "heat":
  { "air", "built", "heaters" } }` on an assembly.

### Changed

- Every assembly with joins now has these findings; a frame that fails `frame.deflection` or `frame.stress` makes
  `cad check` fail where it passed before. No printed size moves.
- `frame.square`'s difference to accept now counts only the beams whose cut lengths set the opening, and adds the
  joins' play: the 260 × 200 mm bay of a 2020 box with blind joins goes from 0.79 to 1.04 mm, its 220 × 260 mm bays
  from 0.76 to 0.95 mm (before, the longer side counted whichever beams set it). The build page's bays carry `rss`
  and `terms` too.
- A slide on a beam is solved at the middle of its travel too, so `frame.solve` counts one pose more for each slide not
  drawn there, and a carriage between two supports is solved where it bends its beam most.
- On a sliding joint, `task.accuracy` names its biggest term in mm alone, no longer with a degree sign.
- `frame.deflection` names a load hung on an item by that item and its point (`g1-carriage-1 at (0, 0, 13)`), where it
  said `[object Object]`.

### Fixed

- Two joins at one beam end's two bores (a 2040's `a.1` and `a.2`) now tap both: the second tap was taken for the
  first, and its screw met an untapped 4.2 mm bore (`fasten`: no hole for M5).

## 0.7.57: frames in assemblies (Frames 2)

### Added

- **Joins** (`"joins"`, `cad add join`): beam to beam by kind. A blind or end-tap join taps one beam's end, drills
  the access hole across the other and adds its screw to the fasten checks and `cad list`; a bracket, gusset, splice,
  cube, anchor or hinge join takes a printed fitting (`"fitting": "printed"`) or a bought one by its rule set's name.
  `join.geometry` fails a beam that stands off or runs into the face, with the gap; `join.stiffness` is an estimate
  until the joint rig measures it, and says so.
- **Screws into a slot:** a fasten `"into": "x1.top"` (or `x1.top.2`, `x1.top@120`) uses the slot nut `nutFor`
  picks, and `fasten.slot` holds the holes to the slot's centre line; a distance places the screws as a group.
  `frame.nut` fails slide-in nuts in a slot that joins close at both ends and names the nut that drops in;
  `frame.preload` lists nuts to load before a join closes their way.
- **Fittings:** printed brackets, gussets and splice plates; panels cut to their bay with clips; doors on printed
  hinges, swept, a latched door failing its sweep; end caps, feet and castors; mounts for boards and supplies read
  from their own rule sets, fans, drag chains, DIN rail, cable clips and runs along a slot; bought fittings with their
  price on `cad list`.
- **Guides:** linear rails with their screws and slot nuts at the rail's pitch, each carriage on a sliding joint and
  held to its ratings (`joint.moment`); V-wheel carriages seated from the profile's rules, the eccentrics' range
  checked; rods with their holders, a lead screw with its motor plate, coupler and endstop, placed by addresses.
- **Jigs** (`cad beams --jigs`): drill and tap guides, cut-length stops and squaring corners of both hands, from the
  assembly, laid out as one plate.
- **A frame's build** (`cad order`, the build page): from bars to a square frame in numbered steps, every screw head
  and slot nut given a way into its slot, joins left snug until squared; an order that would trap a nut is refused
  with the slot and the join. `frame.square` per bay.
- **`motor.heat`** reads the driver current the motor item sets; its case temperature is an estimate and says so.
- **`cad measured`** takes the joint rig's readings, a join's measured stiffness and a slot nut's hold along its
  slot, and checks every value before it writes any.
- EXAMPLES.md chapter 16, a frame with a moving axis.

### Changed

- A part fastened by a fit only to a part a joint moves, but placed where it stands, is said by name
  (`assembly.fastened`).
- A beam placed by its ends counts as held in the loose-part check.
- Printed fittings in a project of a plastic the kit has no set for are refused by name, where they were sized as PLA.

### Printed sizes that moved

None in the examples and templates that existed before. CI's dimension table compares every one.

## 0.7.56: screws through fixings, end to end (Fixings 3)

### What reads fixings now

- **Designs:** `v.fixings` (from `@rulecad/fixings`, bound to the project's printer, its material and the workspace's
  own thread sets) is how the worked examples, the tutorial, the starter project and the machine templates draw every
  screw hole, seat and nut pocket. None of them types a screw size any more.
- **Motors:** `motor.mount` checks a motor's screws as bought, through fixings: their engagement in the motor's tapped
  holes must be at least one diameter (`engagement.steel`), and a counterbored plate is read as one. `cad order`
  counts a motor's screws with the key that turns them, and `cad list` names their head.
- **Boards:** `v.pcb.mount('M2', x, y)` reads the workspace's thread sets before the kit's, and a build that uses it
  is cached by them, as a `v.fixings` build is. A `fasten` through a board's holes (`"holes": "pcb.board"`) holds them
  to the thread's clearance hole as the fab drills it, with nothing added for a printer.
- **Assemblies:** `fasten` is the one way to say a screwed joint. A fit with `"fastens": true` is for what holds parts
  without screws (pins, a press, a clip), with one exception for now: a NEMA motor's mounting screws stay on its
  `"fastens": true` fit, which counts them in `cad list`, because `fasten` and `motor.mount` still choose different
  lengths for the same screw.

### Added

- `fasten.suggest`: where a holes fit and a fit that fastens join the same two items, `cad check` notes the fasten that
  would stand for both, with the entry to paste. The screw is read from the fit's `fastener`, else from a thread set
  the holes fit's `depth` names, else from the board's holes as drawn.
- `cad add fasten <project>/<assembly> --from-fits` writes that fasten in their place: the holes fit goes, and the fit
  that fastens keeps only its gap range. The file's own layout is kept.
- A screw across a yoke or a split clamp: name the part under the head first in `through` and again as `into`, and
  place each screw with an anchor (`at`). Along the screw, the part's first stretch of material is the head's side
  and the rest is the far side.
- `cad rules check` gives notes, which never fail: each alias a set lists in `"interface"`, and, for a workspace's own
  copy of a kit set, what the kit's set has that the copy lacks. `--json` carries them as `notes`.
- The assembly schema takes a holes fit and a fasten's `holes`; editors get fasten snippets.

### Fixed

- A fasten's nut, washer and insert are the size of their own thread. Before, every nut in an assembly took the
  first one's size: a bench with M5 nuts on two bolts and an M4 nut on a third listed 3 M5 nuts and drew the M4 nut
  as an M5.
- Thread engagement is compared rounded to the micron, so "engages 4 mm where 4 mm is asked" passes.

### Printed sizes that moved: the worked examples (EXAMPLES.md) and the tutorial

The tutorial and chapters 1 to 11 and 15 move nothing: each hole that now comes from `v.fixings` comes out at the
size it was typed at (an M3 clearance hole 3.5 mm, an M3 pilot 2.9 mm, an M4 clearance hole 4.6 mm), and each part's
volume and outline are unchanged. Chapter 6 gains a part: a printed case for the four-key pad, with a heat-set
insert's boss under each of the board's M2 holes, and the board screwed into it with a fasten (new, so nothing in it
moved). Chapters 12 to 14 are the repository's bench arm and leg written out in full, and
move what the bench moved (volumes in mm3):

| Chapter | Part | What moved | Volume | Reason |
|---|---|---|---|---|
| 12 | arm/base | M5 bolt holes 5.5 to 5.6 mm; home switch M2 pilots 1.8 to 2.1 mm | 76200.62 to 76161.41 | The printer's hole compensation (0.1 mm) is now added to the M5 clearance hole, as to every other. The 1.8 mm pilot was the M2 clearance less 0.6 mm, which is no thread's figure; it is now the M2 pilot (a community figure) |
| 12 | arm/upper | home switch M2 pilots 1.8 to 2.1 mm | 100104.83 to 100088.32 | As the base |
| 12 | arm/holder | pen clamp pilot 2.8 to 2.9 mm | 25547.38 to 25546.69 | The M3 clearance less 0.6 mm, replaced by the M3 pilot measured on the X1C |
| 12 | arm/spindle | countersinks 5.5 to 6.82 mm across; disc 46 to 48 mm across | 5729.69 to 6119.54 | 5.5 mm was a cap head's diameter. An ISO 10642 M3 countersunk head needs 6.72 mm, so the heads stood about 0.6 mm proud under the bridge. The disc grew to keep 0.6 mm of edge beside the wider countersinks |
| 12 | arm/forearm | boss counterbores sunk 1.5 mm (was 0.2); yoke cheeks made parallel; yoke heads counterbored 3 mm | 25738.92 to 25907.74 | An M3x16 from the old depth ran 2.7 mm past the elbow output's flange into the planet gears. Sunk 1.5 mm, an M3x12 engages the whole 5 mm flange and stops at its face. The cheeks were tapered 3.6 degrees under the heads and nuts, so no head sat flat. The 28 mm yoke needs a 30.4 mm screw and nut, longer than the longest M3 cap screw sold (30 mm): the counterbore makes an M3x30 fit |
| 13 | arm/gripper | SG90 servo pilots 1.8 to 1.7 mm | 29345.82 to 29350.21 | The servo's own screws, sized from its tabs' holes by `v.motors`, as its mount already was |
| 13 | arm/zframe | 28BYJ-48 motor ear holes 4.2 to 4.6 mm | 42170.27 to 42111.32 | The motor's mount takes M4 screws (`cad list` buys M4x16): the M4 clearance hole with the printer's compensation |
| 14 | leg/spindle | as arm/spindle | 5729.69 to 6119.54 | As arm/spindle |
| 14 | leg/shin | boss counterbores sunk 1.5 mm (was 0.2) | 34176.92 to 34080.07 | As the forearm: the screws stop short of the knee's planet gears |
| 14 | leg/foot | M5 bolt holes 5.5 to 5.6 mm | 13379.21 to 13351.41 | As arm/base: hole compensation on the M5 clearance |
| 14 | leg/side | beam holes 2.9 mm pilot to 3.5 mm clearance | 66414.18 to 66341.87 | The screw passes through the side plate into the beam's pilot. With a pilot in both, the screw gripped both parts and could not clamp them together (`fasten.clearance`) |

Masses that follow: the arm prints 439.4 g (was 438.7 g), and `cad list arm/arm` now counts 30.4 g of fixings. The
quadruped in chapter 14 is 3474 g as a machine (was 3369 g), mostly its 105 g of screws, now counted.

### Printed sizes that moved: the repository's bench workspace

`examples/bench` is not published, but it holds printed references, so its moves are listed here too.
- `bench/arm` and `bench/leg` moved exactly as chapters 12 to 14 above (they are the same files).
- `benchmarks/shoulder-housing`: the counterbore for an M3 cap head went from 6.4 to 6 mm across (volume 27363.5 to
  27413.23 mm3). It is now the kit's counterbore: the M3 head 5.5 mm, plus the printer's fit 0.2 mm each side, plus
  its hole compensation 0.1 mm.
- `showcase/guitar`: the screw hole is expected to go from 4.5 to 4.6 mm, the M4 clearance hole (ISO 273, 4.5 mm)
  plus the printer's 0.1 mm. Its build runs a topology optimisation that takes over 30 minutes, so this one is left to
  the dimension table CI writes on the pull request.
- Every other bench, benchmark and showcase part keeps its sizes: the typed holes became the same figures from
  `v.fixings`. The bench's own copies of the M2 to M5 thread sets were made whole from the kit's; every value they
  held was already the kit's.

### Findings that changed

- `arm/arm-upright`: a new `fasten.load` warning, "a twist of 1.455 N m about the one screw is held by friction
  alone", on the upper arm's screw into the spindle. The spindle's hexagon carries that twist, which the check cannot
  see.
- `leg/stand`: two `fasten.access` warnings: the shin's screws 1 and 3 are reached only by a ball-end key in the
  stand's pose. Put the shin on before the leg goes on the stand.

### What a workspace should change

- Nothing breaks: an assembly without `fasten` checks as before, and typed holes keep working.
- Where parts screw together with a holes fit and a fit that `fastens`, run `npx cad check`: it notes the fasten
  that would replace them. `npx cad add fasten <project>/<assembly> --from-fits` writes it. Check again, and fix the
  part, never the fasten, where it fails.
- Draw screw holes with `v.fixings` (`v.fixings.hole('M3', { depth, at })`, `holeModel('M3', { kind: 'pilot' })`,
  `counterboreModel('M3 cap')`) instead of variables such as `m3.clearance + x1c.hole_comp`. The sizes stay the same
  where the old sum was the thread's figure plus the printer's compensation.
- A workspace with its own copies of thread sets (`rules/m3.json`): run `npx cad rules check` and copy across what
  the kit's set has that the copy lacks, or delete the copy, so pilots, clearances and sold lengths all come from one
  place.
- A fit's `"fastener"` and `"count"` are for what is not a screw (pins, a clip). Once a fasten holds a joint, the
  fasten counts its screws at the length it chose; `--from-fits` takes the old fields off the fit for you.
