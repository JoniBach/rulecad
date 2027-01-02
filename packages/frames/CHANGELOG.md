# Changelog: @rulecad/frames

What changed in each release, for someone upgrading a workspace.

## 0.13.0: The mixes of the loads on joints, as sums of a few loads; A frame with a panel lying on two of its beams is judged on buckling as a whole

### Added

- The frame model's `summed(cases)` gives its cases as sums of parts: each pose's weights, and each load on a joint
  once. `@rulecad/fea`'s `sizing` and `combine` take them so.

### Changed

- The model's `mixes` holds every mix of the loads on joints up to 256 a pose (eight loads), in place of 16 (four
  loads). Past that it still holds them all one way and all the other, and `mixesLeftOut` says so.

No printed size moves.

### Fixed

- `frame.buckling` finds the whole frame's own factor where a panel lies on beams that make no closed bay. The panel's
  weight is spread along those beams, and the solve for buckling did not find it there, so the factor was said not to be
  found. A frame that buckles under twice its load as drawn is now warned of, and one that buckles under its load fails.

No printed size moves.

## 0.12.0: A frame's sag, stress and buckling take each joint's load in its worst sense; PLA's printed fittings are sized on the newest edition of its maker's sheet; frame.tip finds joints' loads that tip a frame in opposite senses

### Added

- `worstOf(result, read)` of `@rulecad/frames/check` gives the largest a figure can be in a pose, over every mix of the
  ways its joints' loads may act, with the mix in words and its joints. Each of `results` with loads on joints has
  `senses` for it: the weights and each load, solved by themselves.
- The model `structuralModel` gives has `mixes` and `lastingMixes`: its load cases with every mix of the joints' loads,
  up to 16 a pose, for a program that solves a design anew. `mixesLeftOut` says, in words, where there were too many.
- The findings of `frame.deflection`, `frame.stress` and `frame.buckling` name the joints whose loads make the figure
  worst (`refs.joints`, and in words: "with the loads on a and b each the way that sags it most").
- `frame.buckling` for the whole frame gives `values.least` where its search stopped after 150 solves: the least factor
  any mix it did not solve could have. Where nothing bounds those mixes, it is for information and says so.

- The model `structuralModel` gives has `jointPushes(case)`: each joint's load of a load case by itself, as
  `{ on, load }`, brief or not. `briefPushes(case)` still gives the brief ones. Each case made of a joint's load says its
  pose by itself (`pose`), without the `joint loads +` or `-` of its label.
- `frame.tip` names the joints whose loads turn the frame over (`refs.joints`), and gives `values.lift` in N where the
  loads pull up with more than the frame weighs.

### Changed

- **A design can newly fail or be warned.** A joint's load (`onJoints`) may act either way, and the checks took them in
  the sense each joint's axis is written in, all one way and then all the other. So two loads on joints written in
  opposite senses cancelled, and a frame that they overload together passed. Now each sag, stress, push along a beam,
  join's moment and buckling factor takes every such load the way that makes it worst. `frame.tip` did so already.
- **One load on a joint is enough to newly fail `frame.buckling`.** The whole frame's factor took the loads only the way
  their axes are written, never the other way. A load written to pull on a post now also presses on it.
- Turning a joint's axis round changes no figure of the check, to the last digit. `frame.tip` sums the loads put on the
  frame in place of the solve's reactions, so that it holds there too.
- The reactions of one motor on several joints (the same `motor`) are not added up: the motor gives its most torque to
  one of them or shares it, so the largest is taken. Such a frame's figures may be smaller than before.
- `refs.pose` of these findings is the pose alone, where it had `, joint loads +` or `-`.
- `frame.solve` says that each load on a joint acts either way, and no longer counts the cases in words. `posesClause`
  takes the poses and the joints swept together alone.

Upgrading: a frame with loads on its joints may newly fail or be warned. Take a deeper profile, a shorter span or a
brace. A program that reads `refs.pose` gets the pose's label. A frame with no load on a joint keeps every figure. A
frame with many such loads takes longer to check: its buckling is solved for up to 8 mixes, or searched for past that,
or solved for up to 256 where a load by itself would tip the frame over. No printed size moves.

- **A design can newly fail or be warned.** A joint's load (`onJoints`) may act either way, and `frame.tip` now takes
  each the way that tips the frame, over each edge of its feet. It took them in the sense each joint's axis is written
  in, all one way and then all the other. So two loads on joints written in opposite senses, that tip the frame only
  together, passed. Now loads that last fail it, and a brief push that tips it is warned of. Turning an axis round no
  longer changes a finding of `frame.tip`. A frame with a load on one joint alone gets the same verdict as before.
- Two brief pushes written in opposite senses are now taken together and both named. One was taken by itself, and the
  other left out as steadying the frame.
- The reactions of one motor on several joints (the same `motor`) are not added up: the motor gives its most torque to
  one of them or shares it, so the largest is taken. A frame that only their sum tipped is no longer warned.
- A finding of `frame.tip` names its case by the pose, and says which joints' loads turn the frame ("as drawn, with the
  loads on a and b each the way that tips it"). `refs.case` is the pose alone, where it had `, joint loads +` or `-`.
- Where a brief push lifts the whole frame off its feet, that is the warning, and the side push over any other feet is
  read under the loads that last. The warning's advice no longer says to widen the base, which would not help.
- Two poses that differ only by the solve's rounding are a tie, and the first is named. Rounding is judged beside the
  moments on the frame, not beside the small difference left near its balance.
- `tipOf`'s cases give their readings in `over` alone, each with `joints`, `slack` (what is only rounding in its figure),
  and `up` where the net load is upward; `last` and `brief` are gone from each case.

Upgrading: a frame standing free with loads on two or more joints may newly fail or be warned. Widen its base, carry the
weight lower, or bolt it down and say so with its `supports`. A program that reads `refs.case` of a `frame.tip` finding
gets the pose's label. A frame with no load on a joint keeps every verdict. Its words differ only where two poses tip it
(the worst is given), or where two edges tip at the same push, as in a symmetrical box (the first is named). No printed
size moves.

- **A printed fitting in PLA near its limit may newly fail or be warned.** The `pla` set is 10% to 11% weaker and 4% to
  5% softer (see the note of `@rulecad/rules`), so a fitting's margin falls by as much. In PLA, the levelling foot under
  987 N holds 1.4 times where it held 1.56, a printed bracket on 2020 holds 2.7 times its 100 N where it held 3.1, and the
  torque each screw is tightened to on plastic falls with it (0.45 to 0.4 N m under an M5 cap head) (#1101).

### Printed sizes that moved

Where a fitting's size is worked out from its load, a PLA one comes out thicker:

- A castor plate on 2020 with M6 holes 100 by 40 mm apart: 11.4 mm thick (it was 11).
- An MGN12 rail jig on 2020: 41 mm long (it was 37).
- A bracket on 2020 sized for 300 N: 14.4 mm thick (it was 10.4). The default bracket, for 100 N, stays as it was.
- A hinge sized for 1,300 N, and a splice lap for a solid bar (56.8 mm, it was 56.4), grow a little.

Fittings in PETG, and those whose size comes from a screw, a nut or the slot, stay as they were.

Upgrading: check your frames again once you have taken the new `pla` set (`npx cad rules update pla`). If a fitting's
size moved and you already have it printed, compare the two before you print more: a matched set wants one size. If a
fitting newly fails, give it a lighter load, more screws where it takes them, or PETG.

### Fixed

- A failure of `frame.tip` gives the worst case over each edge of the feet. It gave the first that tipped the frame.
- Where the loads pull up with more than the frame weighs, `frame.tip` says by how much, and that nothing presses on the
  feet, in place of "0 N in all".

## 0.11.1: follows @rulecad/fixings 0.10.0

### Changed

- Takes @rulecad/fixings 0.10.0.

## 0.11.0: frame.tip warns on a brief push

### Changed

- `frame.tip` tells a push that lasts a moment from the loads that last (issue #646). A frame that tips only while a
  joint's load marked `brief: true` acts (a belt's push, or a motor's reaction, while it accelerates) now gets a
  warning where it got a failure: such a push may only rock it on its feet. The warning names each brief push that
  turns it over (`refs.brief`) and says what holds the frame once the push is over (`values.lastingHold` in N·mm, or
  under the side push `values.lastingTips` in N, with how many times the side push each is). The `frame.tip` code now
  lists `warn` among its levels.
- `frame.rack` says both pushes beside its sway: `values.tips` while a brief push acts, and a new `values.lastingTips`
  under the loads that last, given only where a brief push brings the figure down. Its `values.tips` can be lower than
  before, down to 0, where a brief push steadied the frame against another push in every case solved.
- A frame the loads that last tip still fails, as before. Where a case also has a brief push, the failure's figures
  are those without it, and the case is named with "its brief pushes left out".
- **A design can newly fail.** The loads that last are now read by themselves too. A frame they tip once a brief push
  is over fails, even where that brief push steadied it in every case solved, which used to pass. That is why this
  is a minor.
- **A design can newly be warned.** One brief push is not counted on to steady the frame against another, as nothing
  says they act at one time. A frame that one brief push tips and another steadied in every case solved, which used
  to pass in silence, now gets the warning, on the first by itself. A warning does not fail a design.
- A motor stalled against its stop pushes on the stop and back on its own mount, equal and opposite, so it tips
  nothing: its case is read on its weights, as before.
- The model `structuralModel` gives has `briefPushes(case)`: each brief push of a load case by itself, as
  `{ on, load }`. `tipOf` gives `rocks` (the cases only a brief push tips) beside `falls`, each case's readings edge by
  edge (`over`), and for each way `last` (the least push under the loads that last) and `briefly`. `pushes[].tips` is
  now the least push in any reading, so it can be lower than before where a brief push steadied the frame against
  another push. `tipsWay` gives `lastingTips`.

Upgrading: a frame standing free that stood only because a brief push steadied it against a load that lasts may now
fail `frame.tip`, and one that a second brief push steadied may now be warned. Widen its base, carry the weight lower,
or bolt it down and say so with its `supports`. A frame with no `brief` load gives every finding as before. No printed
size moves.

## 0.10.0: the angles among the working figures are in deg; a castor's top plate, and its bolts said by the generator; loads from CDNs; a printed beam's sag after creep is worked out under the loads that last; pointers to cad's frames page; every export described; homepage on the docs site; holes from two faces are checked where they meet; one way to find a part's rule set; rule sets load on demand; strained gaskets fail, and a wheel plate comes as it prints; an address past a beam's end is refused with its figures; a written stability policy; imports by topic, /guides, /panels and /joints

### Changed

- Three working figures, `BELT_DEFAULTS.line`, `DOOR_DEFAULTS.open` and `JIG_DEFAULTS.square`, give their unit as `deg`,
  as the rule sets write an angle; they gave `°`. The figures are the same.

Upgrading: nothing to change, unless a program of yours compares these units as text. No printed size moves.

- `checkFrame` and `frameChecks` solve a printed beam's sag after creep under the loads that last alone (issue #646). A
  joint's load can now say `brief: true` (a belt's push or a motor's reaction while it accelerates): it stays in every
  other check, and is left out of the sag after creep, as a motor's stall already was. The finding says so. A load that
  says nothing is taken to last, as before.
- Each load case of `structuralModel` says whether it is `held`, and `lasting` lists the cases creep is solved in.

Upgrading: nothing to change. Without `brief`, every figure is as before. No printed size moves.

- Two places in the README that sent you to the cad README for joins and for where a beam's addresses are taken now
  name the cad reference's frames page, where that text moved (#439).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/frames/) instead of its folder on GitHub (#441).
- The package's description, which npm shows, is shortened from 1,724 characters to under 300 and now names the
  joins, fittings and guides the package has had for some time.

Upgrading: nothing to change; no printed size moves and no finding changes.

- Two holes drilled into a beam from different faces that run into each other inside it now fail as `beam.op`: one
  down from the top and one in from the front at the same distance, or one from the top beside one from the bottom.
  Only holes on one face were compared before, so such a pair passed and the cut sheet went out with a thin or broken
  wall between them. Each hole is taken as the cylinder it cuts, to its own depth; the finding names both holes,
  where along the beam they meet and how far to move one. Holes that share space only where the section has no metal
  (in a tube's hollow, inside an end bore) pass, as does a hole wholly inside a wider one from the opposite face.

Upgrading: a beam whose own `ops` drill two faces at one place may now fail where it passed. Move one hole along the
beam by what the finding says, or give both `cross: true` if they are meant to meet. A hole of your own written at a
blind join's place (in place of the join's) needs `cross: true` where it crosses another join's. This is a minor, not
a patch, because it can newly fail a design. No printed size moves: nothing printed is drawn differently.

- The guides and drives (belts, rods and wheels) find a part's rule set through one function rather than three
  near-copies (#886). A V-wheel's name may now be written in any case, as a rod's or a belt's could, and a wheel set
  that names a bearing or an eccentric spacer the kit does not have is refused with the names it does have.
- The code that works out a beam's operations is cut into named steps, with the same answers.

Upgrading: nothing to change; no printed size moves and no finding changes.

- frames loads its rule sets when asked, not all as it starts. It imported all 243 of them (every profile, slot, slot
  nut, fitting, rail, wheel, thread and material), so a page that drew one slot nut fetched about 300 files, or a
  1.4 MB bundle. Now `await load(['slot-nut-6-misumi-m5-slide-in'])` loads that set and every set it names (its slot,
  its thread, here and in @rulecad/fixings), and the calls read it from then on as they always have, not async. A
  bundle of `{ slotNut }` is about 120 KB up front, each set a file of its own fetched when it is loaded.
- A call that reads a set not loaded yet is refused with the new code `rules.not-loaded`, naming the set and the load
  to make; a call that looks through every set of a part (`nutFor`, the generator's fittings) names the part
  (`load(['slot_nut'])`). Only the vocabulary, PLA and PETG and the one outline the kit draws itself load up front.
- Listing the sets (`profiles()`, `slotNuts()`, `ruleSets()`) reads the package's index and needs nothing loaded.

Upgrading: add `await load([...])` (or `await load()` once, where start-up time does not matter) before the calls, or
use @rulecad/cad, which loads every set before a design runs. The figures are the same, so no printed size moves.

- A printed gasket strip strained past its plastic's limit now fails `fitting.margin`, as every other printed part
  does. It only warned: a strip for a 2 mm gap, strained 7.6% against PETG's 1.9%, came back as a warning. A strip
  within the limit but short of the margin asked (from 1 to 2) still warns.
- A failing margin says it the right way round. A printed part past its strength read "0.27 times under PLA's 39
  MPa"; it now reads "3.78 times over" it (its stress over the strength). A margin of 1 or more still reads "times
  under". The figures in `values` are as they were.
- `wheelPlate(m)` gives the plate as it prints, upside down on the bed, as every other printed part's solid comes. It
  gave the plate fitted, 1.5 mm off the bed, so a print check of what it returned failed `print.off-bed`. Ask for
  the fitted plate by name: `wheelPlate(m, { pose: 'fit' })`. `@rulecad/cad` names the pose in every call, so an
  assembly's carriage and its plate on `cad plates` are as they were.
- `shelf({ shelves: 0 })` is refused, as the message always said (1 to 20). It was taken, and gave a box.

Upgrading: a gasket strip that warned may now fail (give a wider gap, or a smaller squeeze); code that drew
`wheelPlate(m)` in place adds `{ pose: 'fit' }`; a shelf asked for with `shelves: 0` is a `box`. This is a minor, not
a patch, because each of the three can fail or refuse what passed. No printed size moves: every part is drawn to the
same sizes, and the wheel plate's print pose is the one `pose: 'print'` already gave.

- `beamAnchor`'s refusal of an address past the beam's end carries `past: { address, beam, length }` beside its code
  (`frames.fit`), so a caller can say it its own way without taking the words apart.
- Three faults the frame check stops on (a load it finds no point of the frame for) carry the code `frames.fault`.

Upgrading: nothing to do. The words are as they were. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- `castorPlate(m, { part: 'castor' })` draws the top plate of the castor a castor plate carries, against the plate, as
  thick as the model's `top` and drilled for its four bolts: a stand-in for the bought part, for a check to follow the
  bolts through. `part: 'plate'`, the default, is the printed plate as before.
- A generated frame's `ends` on castors have `bolts`, `{ screw, count, washer }`: the bolts that hold each castor.

Upgrading: nothing to change. No printed size moves.

- `cross: true` on an `access`, `drill` or `counterbore` operation says the hole is meant to cross one from another
  face. Two holes that both say it pass; one that says it and one that does not still fail. A blind join's key hole
  says it, so two blind joins at one height on an upright (a beam across and a beam along, as in every generated box)
  pass as before.

- `load(names)`, `isLoaded(name)` and `ruleSets(part)`. `load()` with nothing loads every set; a part's name
  (`'profile'`, `'slot_nut'`) loads every set of that part. A name frames reads no set by (a path, an address,
  `'__proto__'`, a set of @rulecad/rules frames does not read) is refused with `rules.unknown`, and nothing is fetched:
  a set is found only as a key of the package's generated index (`rule-index.mjs`), never by a path made from a name.

- Three subpaths give frames' functions by topic, for a shorter list to find a part in (#491):
  `@rulecad/frames/guides` (rails, V-wheels and sliders, rods and their parts, a rod's sag and a screw's buckling and
  whip, a belt drive), `@rulecad/frames/panels` (panels, the parts that hold them, a door's parts) and
  `@rulecad/frames/joints` (joins and their stiffness, printed and bought fittings, slot nuts and carriers). Each gives
  the very functions `@rulecad/frames` gives.

Upgrading: nothing to change. `@rulecad/frames` still gives every name it gave; no printed size moves and no finding
changes.

### Fixed

- The package loads in a browser from esm.sh and jsDelivr. It read its figures from @rulecad/rules as JSON modules
  (`import … with { type: 'json' }`), which those CDNs cannot hand on, so the import failed ("Failed to fetch
  dynamically imported module"); it now imports the same sets as the modules @rulecad/rules publishes beside them
  (`m3.mjs`). A new guide, "Use it in a browser", gives the CDN addresses, the kit's import map and how to serve your
  own copy.

Upgrading: needs the @rulecad/rules release that has the modules (installed with it); nothing else to change. The
figures are the same, so no printed size moves.

- `codes`, the finding codes in `@rulecad/frames/codes`, says what it holds in its JSDoc. Every export now has a
  sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- Documents that disagreed with the code: a hinge's pin is M4 by default (its JSDoc said M3); the note on
  `GUIDE_KINDS` no longer says wheels, rods and belts are still to come; the belt drive example's masses are the
  ones the code gives (17.1, 4.5 and 18.3 g); `beltClampModel`'s types name `carriageDepth` and `rodsLayout`'s name
  `printer`, both of which the functions always took; and the README names the four levels a
  finding can have, `info` (a note) among them.

## 0.9.0: A mount's joint says whether it slides; Models and solids typed by name; Finding codes listed with their meaning and fix; The README opens on a contents list; A frame's structural check from plain data, with no `cad` command; printable(model, printer), as every library's; README examples run as written; The working-figure tables have plain types for TypeScript

### Changed

- `@rulecad/frames/check`'s `mountStation` (and the structural model's mounts) reads `joint.slides`, true where the
  joint moves the mount along its beam, in place of comparing the joint's `type` with `"prismatic"`: the caller, which
  knows the joint types (`@rulecad/cad`), says it, so this package needs no table of them (#474).

Upgrading: a program that builds the frame's input itself gives each mount's joint `slides: true` where it is a
sliding joint. `cad check` does this already, and its findings do not change. No printed size moves.

- The README opens on a contents list of its sections, each linked by the anchor GitHub and npm give its heading
  (#438). `node scripts/contents.mjs` keeps the list in step with the headings, and a test fails when it falls behind.
  On the docs site the same sections can be linked by the same anchors, and the page makes its own list.

Upgrading: nothing to do. Only the README changes; no code, and no printed size, moves.

- `printable(model, printer)` takes a printer second, as every library's `printable` does (#490). A printed beam's
  findings are still the ones its model was made with, so a printer given here is not read; one that is not an object
  is refused (code `frames.input`).

Upgrading: nothing to do. No printed size moves.

### Fixed

- The part functions that gave a bare `object` now name what they give: each `...Model` function a `FrameModel` (its
  kind, name, title, figures and findings, and the fields of its own its README entry names), each solid function a
  `Solid` (a JSCAD geom3, as `@jscad/modeling`'s types name it), and those that give a solid with its model beside it
  `Solid & { model: FrameModel }`. Both types are exported from `@rulecad/frames`.

Upgrading: nothing to do in JavaScript. TypeScript code that read these as `object` now sees their fields, and may see
new errors where it relied on `object`. No model, figure or finding changes, and no printed size moves.

- The README's JavaScript examples run as written, each copied into a file of its own. Each block imports what it uses;
  the two refusals are caught and their words printed. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

- The working-figure tables (`BELT_DEFAULTS`, `DOOR_DEFAULTS`, `END_DEFAULTS`, `LIFE_DEFAULTS`, `GUIDE_DEFAULTS`,
  `JIG_DEFAULTS`, `PANEL_DEFAULTS`, `SPAN_DEFAULTS`, `ROD_DEFAULTS`, `SERVICE_DEFAULTS` and `WHEEL_DEFAULTS`) are
  declared for TypeScript as what they are, a table of rules by name (`Record<string, Rule>`), not as namespaces of
  changeable values. The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are
  made, so a type that drifts from the code stops the release.

For someone upgrading: nothing changes in JavaScript, and no printed size moves. In TypeScript a table's entries are
now each a `Rule` (`value`, `unit`, `rule`, `kind`, `source`, `checked`), read by any name.

### Added

- `@rulecad/frames/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

- `@rulecad/frames/check`, a new subpath: `checkFrame(input, options)` solves a frame given as plain data (its beams
  placed, the joins between them with their springs, where it is held, its feet, and the items and loads it carries)
  and says what it finds, in the kit's finding shape: what it is solved as (`frame.solve`), the sag at each load,
  point, guide and along each beam (`frame.deflection`), the stress in each beam and at each join with a printed
  fitting (`frame.stress`), buckling (`frame.buckling`), tipping over on its feet (`frame.tip`), racking under a side
  push and what bracing would do (`frame.rack`), and its lowest modes (`frame.frequency`). It is the check the `cad`
  command runs on an assembly's frame, moved here from cad, so a web page or a program of your own gets the same
  findings. It imports nothing of Node's own, so it runs in a browser.
- The finer pieces it is made of: `structuralModel` (the frame's model for `@rulecad/fea/frame`) and its steps,
  `frameChecks`, `solveAll`, `rackOf`, `tipOf`, `frameMode` and `frameShape` with their pictures, `baysOf`, and
  `FRAME_CHECK` and `SHEET_STIFFNESS` (the working figures, each with its source). A frame that is no frame (a join to a beam
  it has not, or placed off its beam, a guide's travel not above 0 long), or an option that is not a number above 0,
  is refused with `frames.input`, naming the field.

Upgrading: nothing to do; nothing that was there changes. No printed size moves.

## 0.8.0: Every refusal carries a code, and null options are refused by name; A rail's findings work out their numbers, then a verdict, then the words

### Added

- Every error `@rulecad/frames` throws when it refuses input now carries a `code` (`frames.input`, `frames.name`,
  `frames.kind`, `frames.rule`, `frames.fit`, `frames.grid` or `frames.fault`), the `field` refused and the value it
  `got`, made by `@rulecad/fea`'s `refuse()`. A refusal frames passes on from a function it called (a profile read for
  a fitting, a screw from `@rulecad/fixings`) keeps that refusal's code, field and value. The codes are listed in the
  README (Refusal codes). The words of every refusal are as they were.

### Changed

- Where frames passed on a refusal under its own name it no longer rewrites the words by a regular expression; it
  takes off the refusing function's name with `reason()` and refuses again with the first refusal's code
  (`passOn()`), so the words read as before. An error with no code (a fault in the kit, not a refusal) is now thrown
  on as it is, without the caller's name in front.
- The magnet catch tells a magnet size the kit holds no seller's pull for by its code (`fixings.pull`), and
  `fittingFE`'s grid that finds nothing held or loaded by `frames.grid`, not by their words.

- `railModel`'s findings of a rail cut to length (`guide.holes`, `guide.end`, `guide.travel`) and `guideFit`'s where no
  slot nut is made for the rail's thread now work out their numbers first (the threads the slot's nuts are made in, a
  printed carrier that fits), then their level, then take their words from a small named helper. Their findings are
  held, word for word and figure for figure, to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.

### Fixed

- Every exported function refuses null, a name or a number where an object goes (options of null, a belt's layout,
  a cut list, a fitting's figures, a section's loops, `profileModel`'s change) by name, where about fifty of them
  threw a raw `TypeError`. That includes options of null given third (`lengthStopModel`, `squareCornerModel`,
  `drillGuideModel`, `tapGuideModel`, `guideFit`, `railTerms`).
- `beamSheet`, `boughtFitting`, `printedSection`, `section` and `profileFindings` refuse options that are not an object
  (null, a name, a list) by name, where options of null threw a raw `TypeError`. `slotNut` refuses a model of another
  kind (a beam's) and `bracket` a bought bracket's model (`boughtFitting` draws that), where they failed while drawing.
- `profileModel` and `slotModel` read the workspace's figures given as null as none, as `slotNutModel` always has,
  where they threw a raw `TypeError`.

Upgrading: a program that matched a refusal's words can match its `code` instead; the words have not changed. Options
of null, which threw a `TypeError` before, are now refused by name. No printed size moves.

## 0.7.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; frames takes its polygon geometry from @rulecad/fea/geom

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/frames').Finding` (or `import type { Finding } from '@rulecad/frames'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- Four copies of the even-odd point in a polygon test (a section's raster and its outlines' gap, a fitting's finite
  elements, the holes and pockets on a face, a printed section), the area of a loop, the distance between segments
  and the distance from a point to a segment are now the kit's shared ones (`@rulecad/fea/geom`), as is the turn
  anticlockwise of the free space cut for a V track along a beam and of a slot nut carrier's section. `signedArea` is
  still exported, as before. The answers are the same: a section's area, second moments and torsion constant, and a
  printed section's figures, are the same to the last digit on the kit's own profiles. A point exactly on a slanted
  edge may read the other way, a rounding apart.
- `fittingCode`, the code a fitting's kept results are keyed by, now holds the shared point in a polygon test in place
  of frames' own, so a fitting's results kept by an earlier release are worked out again once.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.

## 0.7.0: each beam operation is one table entry, and an access hole serves a set screw's key; frames takes its small helpers from @rulecad/fixings, so they no longer drift apart

### Changed

- Each of a beam's operations (`OPS`) now carries its work, the function that sizes it, writes its line on the cut
  sheet and its findings, so a new operation is one entry, and the holes across a beam (access, drill, counterbore) are
  sized from one table. An operation named as one of an object's own names (`op: 'constructor'`) is refused by name,
  "no operation", where it stopped with a JavaScript error. Every operation gives the sizes, lines and findings it did.
  `OPS` is frozen: a design that added an operation to it by hand now gets an error (none in the kit does).
- An access hole's head is read from @rulecad/fixings' `HEAD_KEYS`, where frames kept its own copy of the list, so a
  set screw (`head: 'set'`, sized for its `set_screw_key`) is now taken as well as cap, button and countersunk; the
  message refusing another head lists set with them.

**Upgrading:** nothing to do. No check's verdict and no cut or printed size moves.

- Frames' modules each kept their own copies of the small helpers (how a number or a value is said in a message, a
  finding, a rule, a step rounded up to, the printer's and a material's rule set): about ninety, some drifted apart. They
  now come from one module in @rulecad/fixings, which motors shares. Numbers are still said to two decimals (three in a
  frame generator's messages, as before), and no check's verdict or printed size moves. The longest messages in the rod,
  belt, printed-beam and wheel modules are put together from named parts, saying the same words.
- A value given as NaN or Infinity is said as itself in a message, where frames said `null` (what JSON writes for it):
  `beltLayout` given a rail length of NaN now ends "(got NaN)". A value over 80 characters is cut short with "..." in a
  profile's messages too, as everywhere else in frames, so a whole rule set handed in by mistake is not printed back.
- A fitting's, a panel's or a slot-nut carrier's material is read as fixings reads one: a name with spaces round it
  (`' PETG '`) is taken; a name frames does not know is refused by name, listing pla and petg and the figures a set of
  your own needs ("no material "abs". There are: pla, petg. For another, hand in its rule set ({ name, rules: {
  strength, modulus, density } })"), where it said "material is pla, petg or a material's rule set with ..."; and a set
  of your own whose figures are not all numbers above 0 (a strength of 0, a negative density) is refused, naming the
  figure, where it was used.
  **Upgrading:** nothing to do with the kit's materials. A rule set of your own with a figure of 0 or below now stops:
  give it its real value.

## 0.6.0: A rods guide, its drive, its endstop and a bought fitting read every rule set from given.sets before the kit's; A rods layout's screw carries its pitch diameter and flank angle; seatLimit keeps its own reading of whether a seat takes a full tightening, as fixings' seating() keeps a margin

### Fixed

- `rodsLayout` (and so `rodHolderModel` and `rodCarriageModel`) read the rod, the lead screw's nut, the screw's ball
  bearing, the coupler and the motor from the kit's sets only, whatever `given.sets` held; `motorPlateModel` read its
  motor, and its default coupler's figures, from the kit; `endstopMountModel` its switch. Each now reads `given.sets`,
  then `given.load`, before the kit's, as the linear bearing and the lead screw already did, so a copy of your own,
  measured and corrected, is the one used.
- Each of those models, and a bought fitting's (`boughtFittingModel`), now says whose figures it took: `own` lists the
  sets taken from `given` (a bought fitting's `own` is true or false), and the findings that rest on them name each
  `(your own set)`, as `two rod-8 (your own set) rods`. A set from the kit reads as before.
- A set of the wrong part is refused as before, its message now saying that a set of your own of that part will do.
- Upgrading: nothing changes where `given` holds none of these sets. Where it does, the parts are drawn from its
  figures, so a printed size moves wherever your set's figures differ from the kit's (a rod's diameter, a nut's
  flange, a bearing's outside diameter, a coupler's length or diameter, a motor's shaft, a switch's holes).

- `rodsLayout`'s `screw` now carries the screw's `pitch_diameter` (from its set) and `flank`, half its thread's angle in
  degrees (the set's `flank_angle`, else 15 for a trapezoidal thread named Tr..., else null), beside its outside
  diameter, lead and friction. `@rulecad/cad` works a lead screw's efficiency from them as the t8-screw set does,
  tan(a) / tan(a + atan(f / cos 15°)) at the pitch diameter: 66.1% for the T8 with an 8 mm lead at its friction of
  0.15, where it was given only the outside diameter and worked out 64.7%. Upgrading: nothing to do; the two new fields
  are added to what `rodsLayout` returns. No printed size moves.

### Changed

- `seatLimit`, which a castor plate and a fitting read for the most to tighten a screw to on the plastic, read
  `@rulecad/fixings`' `seating()` for whether the bare seat takes a screw tightened fully. `seating()` now holds that to
  half the strength (issue #751), and `seatLimit` already puts that margin on the torque it names, so it now asks
  whether what the seat takes at full strength covers a full tightening, as before.
- Upgrading: nothing moves: the torques it names, and the washer a castor plate is given, are as they were.

## 0.5.0: The README says feet are judged with the frame's side push, and how bought feet are judged; Guide margins refuse a load that is no load, and rail and rod guides give a rated life; Brackets, joins and section figures are worked out from the right quantities; Guide rods are checked for sag, and lead screws for buckling and whip

### Changed

- The README's account of `footAt` now says that cad's check judges each foot under a frame at the largest reaction
  over the frame's load cases with its side push included, matches a foot placed by a point to the support nearest it,
  and judges a bought levelling foot against its rule set's `allowable_load`. No code changes here.

For someone upgrading: nothing to do. No printed size moves.

### Fixed

- `rodMargin` passed a load that was no load: a NaN (a mass left out, times g), a string or an empty list gave a margin
  of Infinity and `'pass'`, and no load at all threw a TypeError. It now refuses such a load by name, as
  `carriageMargin` and `wheelMargin` do, and it refuses a model that is not a rod carriage's. All three share one
  guard, and each now refuses a rating missing or zero (its load over it came out as no number) instead of passing it.
- `rodMargin` read its bearing from the kit's sets only. It now reads the set the model was made from, else the sets
  given (`{ given: { sets } }`), else the kit's, and refuses an unknown one by name. `rodsLayout` and
  `rodCarriageModel` now read a bearing from `given.sets` too.

- A printed bracket's head bearing was checked only against the 100 N design load, and passed twelve times over a
  seat the slot nut maker's tightening torque crushes (`fitting.torque` above).
- `bracketModel(..., { load: 5000 })` and `plateModel(..., { load: 3000 })` stopped with an internal error ("the
  fitting is too small for it"); they now return the fitting as thick as it is wide with a `fitting.load` failure.
- A join on a larger profile was scaled by its longer side cubed on every axis, so a 2080 blind join (one M5 screw)
  counted 64 times a 2020's, 6.7 times its own beam's end. It is now scaled about each axis by the side across it,
  squared, and by its screw's stress area over an M5's, and never scaled past the beam's own 4EI/L, though never below the 20 mm figure (`JOIN_SCALE.size` is now
  2, an estimate until the joint rig measures a series of sizes). Blind joins at a 500 mm beam, N·m/mrad, about the
  section's x and y: 2040 1.5 and 6 (was 12 and 12), 2080 1.5 and 24 (was 96 and 96), 4040 item 8 15.5 and 15.5 (was
  12). `bending` is now the softer axis.
- A section modulus the sheet leaves out was the drawn outline's beside the sheet's second moment (80/20's 1515 read
  8.5% high, so its stress 8% low): it is now the sheet's second moment over the outline's farthest fibre.
- A slotted profile's torsion constant worked out from its drawn outline was marked `derived`, as if exact; it is now
  `estimate` (about 30% high on Bosch-like sections), and says where the outline's area already misses the sheet's.
- The torsion constant's raster put each wall half a cell from the last cell's centre, so thin walls came out 2 to 4%
  stiff (a 40 x 2 strip +2%, a 10 x 1 strip +3.7%). Each wall is now where the outline crosses: rectangles, thin strips
  among them, are within 0.1% of Timoshenko's series. Outline torsion constants move a little (HFS5 2020 809.3 to
  810.2 mm⁴; Bosch's 4080 outline 105 483 to 101 668).

For someone upgrading: frames of 2040, 2080 and other oblong profiles solve less stiff about their narrow side and
40 mm profiles with M8 or larger bores a little stiffer; generic and Bosch-like profiles keep their figures but say
their torsion constant is an estimate. A printed bracket or plate now fails `fitting.torque` until the torque its
screws are tightened to is given (`torque`), where its slot nut's set gives a maker's torque. No printed size moves at
the loads a fitting carries within its width; one that used to be sized thicker than it is wide now fails
`fitting.load` at its width (on a 2020: a bracket at 1000 N, once 24.4 mm thick, or a gusset at 1500 N, once 29.4 mm),
and one whose load used to stop with an error is now drawn as thick as it is wide, failing the same way.

### Added

- `carriageMargin` and `rodMargin` give `life_km`, the guide's rated life in km of travel: (C / (fw × P))³ × 50 km, C
  its dynamic rating, P the load it carries (a rail carriage's summed load as C0 × sum; a rod carriage's most loaded
  bearing) and fw the load factor, 1.5 unless `factor` is given (`GUIDE_DEFAULTS.life` and `GUIDE_DEFAULTS.factor`,
  estimates from HIWIN's catalogue). Each also gives `findings` with a `guide.life` finding: an info, or, with `duty`
  (the travel it must last, km), a warning under it and a pass over it. `wheelMargin` gives no life: a wheel's set has
  no dynamic rating.

Upgrading: a call that passed a NaN, string or empty load to `rodMargin` now throws: find where the load came from.
Both functions take a third, optional argument (`{ duty, factor }`, and `given` for `rodMargin`); the margins and
levels they gave before are unchanged. No printed size moves.

- A printed fitting's `fitting.torque`, one for each screw: the most it may be tightened to, half what the plastic
  under its head takes (`@rulecad/fixings`' `seating`), and a check of the torque against it. The torque is the one
  given with the new option `torque` (N·m, or `'seat'`: tightened to what the seat takes, as cad's fasten check
  tightens it) of `bracketModel` and `plateModel`, else the slot nut maker's figure. That
  figure is for a nut in aluminium: MISUMI's 6.8 N·m on an M5 slide-in nut clamps an M5 cap head on PLA at about
  260 MPa, so the default bracket and plate on a 2020 now fail it, saying to tighten to 0.45 N·m at most.
- `fitting.load`: a load no printed fitting carries at twice its strength on that profile fails, saying to use a
  bought fitting or a larger profile. Fittings are sized no thicker than they are wide (`FITTING_DEFAULTS.thickest`).
- `joinStiffness` gives each axis its own figure (`end.ry`, `end.rz`), `scales`, `capped` and the `thread` it was
  scaled by, and takes `thread`.

- `rodSag(layout, load, { span, fixity, limit, weight })`: how far each guide rod bends under a carriage's load, at
  the middle of its span, its worst place (Roark's Formulas for Stress and Strain, table 8.1: `P L³ / 48 E I` with the
  rod's ends free to tilt, `P L³ / 192 E I` with them held square). Its `rods.span` finding fails past the limit,
  0.1 mm unless given. The ends are taken as free to tilt (`fixity: 'pinned'`) unless said, as a rod pressed into a
  printed holder is not held square: never less sag than the rods give. A 500 mm pair of 8 mm rods under 50 N sags
  1.54 mm, which `rodMargin` passed sixteen times over.
- `screwBuckling(screw, { length, thrust, fixity })` and `screwWhip(screw, { length, rpm, fixity })`: a lead screw
  held to Euler's buckling load and to its first critical speed, both on its root diameter (`root_diameter` in its
  set), its ends as `fixity` says (a bearing at each unless said). `screw.buckling` and `screw.whip` fail past the
  critical load or speed and warn past 80% of it. A 400 mm T8 buckles at 582 N, which a NEMA 17 at its holding torque
  pushes through a 2 mm lead; a 1 m T8 whips near 670 rpm.
- `SPAN_DEFAULTS`: the sag limit, the rods' default fixity, steel's modulus and density, and the 80% share, each with
  what it rests on.
- `rodsLayout` reads a lead screw of your own from `given.sets`, as it reads a bearing, and its layout's `screw` gives
  the screw's root diameter (`root`).

Upgrading: nothing changes for code that does not call the new functions. No printed size moves.

## 0.4.1: follows @rulecad/fixings 0.4.0

### Changed

- Takes @rulecad/fixings 0.4.0.

## 0.4.0: beltLayout refuses impossible tensions and checks its own tension, line and cut; PLA across its layers is read from its data sheet

### Fixed

- A belt tension far past what the belt takes (1,000,000 N, a slip of units) sized a clamp of thousands of teeth and
  ran the program out of memory. `beltLayout`, `beltPlateModel`, `beltClampModel` and `beltIdlerModel` now refuse a
  tension past the belt's breaking strength (556 N for `gt2-belt-6`) at once, and a clamp that would need more than
  100 teeth for each belt end.
- `runClips` made a list of ten million clips for a run of 1e9 mm, and ran out of memory with a pitch of a millionth
  of a millimetre. It now refuses a pitch under 1 mm and a run of more than 1000 clips, asking whether the figures are
  in millimetres.
- `beltLayout` checked a rail or carriage only when something deep inside failed, with a message naming options the
  caller never gave (`beltIdlerModel: across and stretch are mm`), or not at all (`carriage.travel` of -5 was taken,
  `rail.length` NaN gave a layout with nulls in it, no layout at all a TypeError). Each figure of `rail` (`from`,
  `length`, `width`, `height`) and `carriage` (`top`, `width`, `length`, `holes`, `thread`, `rest`, `travel`, and
  `clearance` and `depth` where given), and `idlerAt` and `cut`, is now refused by its name before anything is sized.
- `beltClampModel` shortened its screws to a shallow carriage thread without a word: with `carriageDepth` 1 its two
  M3 screws went 1 mm in, where steel asks 3 mm. It now warns `fitting.screw`, naming both depths.

### Added

- `beltLayout(...).findings`: the layout's own checks with no push on the belt, which only cad's check made before.
  `belt.tension` fails a tension under the belt's least static tension (9.3 N) and warns past its rated tension
  (173 N); `belt.line` fails a working run further off square than `BELT_DEFAULTS.line`; `belt.tensioner` fails a cut
  length the idler's slot cannot take up.

For someone upgrading: a layout whose tension is past the belt's breaking strength, or whose rail or carriage is
missing a figure, is now refused; one whose tension is under the least or past the rated tension, whose idler is off
square or whose cut cannot be taken up now carries a warn or a fail in `findings` where it used to pass. No printed
size moves.

### Changed

- A printed PLA beam standing up, the side walls of a printed slot, a splice's screws and the seats under heads are
  now worked out at PLA's strength across its layers from the kit's `pla` set, 35 MPa (Bambu Lab's data sheet), as
  PETG's and the other plastics' already were. Before, PLA's set gave none, so standing parts took
  `PRINTED_DEFAULTS.across`, 0.6 of 39 = 23.4 MPa, and seats took 39 MPa. A plastic with no `strength_z` still takes 0.6
  of its strength along the layers.

Upgrading: PLA parts that bend across their layers now pass with a larger margin (a 2020 printed slot holds 639 N where
it held 427 N), while seats and torques under heads fall by about 10% (a castor plate's M6 bolts on washers: 1.63
N·m, was 1.82).
Measure your own with the beam coupon if the margin matters. Printed PLA parts weigh about 1.6% less (1.24 g/cm³). No
printed size moves.

### Already published

- The frame generators fitting the `outside` asked for, and refusing frames the kit cannot build (Hardening 2.43),
  went out in 0.3.0, but their note was filed late, after that release was made, so they are listed under 0.3.0 below.
  Printed lengths moved then for frames asked for by `outside`. A workspace already on 0.3.0 has them; nothing changes
  in this release.

## 0.3.0: nut carriers' slots take fixings' roof with a margin; the README sends you to cad coupons to measure your own slot; the cut list buys bars by material, leaves printed beams out, fits a beam that fills a bar, and packs short lists into the fewest bars; fittings' results kept by their code, and a bounded memory; torques for screws into an end read the head's bearing face; frame generators fit the outside asked for and refuse frames the kit cannot build

### Changed

- A printed nut carrier's slot (`carrierModel`, `carrier`) is `@rulecad/fixings`' `nutTrap`, whose roof now rises at
  45° to a flat 0.8 of the printer's bridge wide (4 mm on the X1C), where it rose to the whole bridge. Where the carrier
  has no room for that higher roof (an M5 nut in an 8 mm slot), the roof is drawn to the whole bridge as before, and its
  `nutTrap.printable` finding says little margin is left.

For someone upgrading: a printed size moves. The plastic over a carrier's nut is thinner by the higher roof, so what it
holds drops: an M3 nut in MISUMI's 6 mm slot about 579 N where it was 794 N (0.37 g where it was 0.39), an M4 in
Rexroth's 8 mm slot 1529 N where it was 1802 N, an MGN7's M2 strip 905 N a nut where it was 936 N. Each is still well
over twice the load the carrier is sized for; an M5 nut in an 8 mm slot is unchanged.

- "Your own slot, measured" says to add the slot coupon with `npx cad coupons` and write its figures back with
  `cad measured x1c.slot_fit=…`, with no assembly; it linked to the repository's bench example, which a workspace made
  by `npm create rulecad` does not have. Nothing the package draws changes.

- `packBars` packs a list of up to 20 pieces exactly, into the bars that buy the least metal and then the fewest bars,
  starting from first-fit decreasing's plan; longer lists are packed by first-fit decreasing alone. About one random
  list in 25 now buys a bar fewer.

For someone upgrading: cut lists of frames that mix materials gain bars, printed beams no longer appear among the marks
or the bars, some short lists buy one bar fewer, and bars and their numbering in printed cut lists may change. An
offcut thinner than a kerf now reads 0. No printed size moves.

### Fixed

- `cutList` put beams of one profile in different materials on the same bars: an aluminium and a steel tube of one
  section were cut from one bar. Each profile in each material is now stock of its own, with bars of its own; each
  entry in `stock` has `material`, and `label`, the profile's name with the material beside it where the frame has the
  profile in more than one material.
- A printed beam (`bought: false`) had 6 m of extrusion bought for it. It now buys no stock and has no mark: it is
  listed apart in the new `printed` (each with `item`, `profile`, `material` and `length`), and `cutListText` names it.
- A kerf was taken after the last beam on a bar even where the beam ended at the bar's far mill end, so a beam that
  filled a bar after the trim (5990 mm on a 6000 mm bar) failed `frame.cut`. The last cut is now taken only where bar is
  left after the beam, and never more than is left. The `frame.cut` failure says what a bar gives after the trim alone.

- `fittingFE` kept every result it worked out in a map that never emptied, so an editor left open grew it with each
  fitting shown. It now keeps the last 64 and lets the oldest go.
- A bracket's and a plate's results were kept under a version number written by hand, so a fix to the finite
  elements, with the number left as it was, read the old stresses from a kept result (cad's `.cache/fitting`). They
  are now kept under `fittingCode`, a hash of the code that works them out: fittingFE, the bracket and plate models,
  and every function `@rulecad/fea` exports, without comments or blank lines.

- The most torque a part screwed into a beam's end gives for its screw (`fitting.torque`, and a castor plate's
  `fitting.seat`) falls by about a quarter, as `@rulecad/fixings`' `seating` now spreads the head's load over the flat
  face under it (its bearing diameter, dw) rather than its whole outline: an M5 cap on a PLA foot, 0.5 N·m (was 0.62);
  an M6 cap bare on a castor plate, 0.79 N·m (was 1.01). A castor plate's washered bolts are unchanged.
- A corner bracket's `fitting.bearing`, the pressure under its screw heads, takes the same face (an M4 cap head bears
  on 6.53 mm, not its 7 mm rim), so it reads about a quarter higher and its margin falls to match.

Upgrading: tighten printed feet's and castor plates' screws to the new, lower figure; re-check brackets sized close to
their load. No printed size moves.

- A frame asked for by its `outside` did not fit in it: its feet and end caps were left out. On levelling feet a box
  asked for at 340 x 340 x 408.5 mm needed 344 x 344 x 452.1 mm. `outside` now means the whole frame, its feet and
  end caps fitted: the beams come out smaller by what those add (a levelling foot reaches 41.6 mm below its upright in
  2020, its pad screwed to the middle of its range, and 2 mm past the beam each side; a printed end cap adds 2 mm).
  An outside on castor plates is refused: the castor is bought, not drawn, so its height is not known.
  An outside too small for the beams or the join's taps is refused counting the feet and end caps too, with the
  least outside that fits.
- A bracket, gusset, hidden or anchor join with no fitting, and a cube join, made a frame cad could not build, with a
  warning at every join. Each is now refused by name, saying what is missing (the printed fitting or the bought sets
  that would do), unless the join asks for an estimate: `{ kind: 'cube', estimate: true }`.
- A join that holds by slots on a profile with none (a round tube, a round bar, an angle, a square tube) is refused,
  naming the profile, where cad check used to fail every join. A blind join on a tube now gives this refusal.
- An inside too narrow for a blind or end-tap join's taps (two of them in every beam between two uprights, 37 mm in
  2020) is refused, naming the join and the least inside, where cad check used to fail every join.
- A blind join whose hex key cannot reach its head through the access hole across the post was made: in OpenBeam's
  1515 the slot's floor slants down into the key's way, and cad check failed a corner (`fasten.access`). The
  generators now refuse it by name, asking the question cad's frame sizing asks (`blindKeyBlocked`, moved here from
  cad), and name the joins left.
- A blind or end-tap join given a fitting (its screws hold it, so it has none) was made with the fitting ignored. It
  is now refused, saying the join has no fitting to choose.
- A shelf with no clear bay was refused with "the height is above 0" first; it now gives the bay alone.

### Added

- `fittingCode`, that hash, for a caller that keeps fitting results itself and wants them to follow the code.

For someone upgrading: kept fitting results are worked out again once. No printed size moves.

- `envelope` in every generator's result: `{ size, from }`, the box round the beams and their feet and end caps
  (null on castors). `outside` stays the beams' own box.
- `FRAME_JOINS[kind]` is `{ corners, builds }`: `corners` is the arrangement it used to be (`face` or `node`),
  `builds` is `'yes'`, `'with a fitting'` or `'no'`. `join.estimate`. `joinTapDepth(thread, material)`, the depth a
  blind or end-tap join taps a beam's end. A levelling foot's model gains `reach`, how far it stands below the end. `blindKeyBlocked(B, place, slot, thread,
  screw, name, corners)`: whether a blind join's hex key reaches its head (cad's frame sizing asks it too).

For someone upgrading: frames asked for by `outside` come out smaller, by the height of their feet and caps (and by
a foot's rim, 4 mm across, on levelling feet), so their printed lengths move; frames asked for by `inside` do not
change. Code that read `FRAME_JOINS[kind]` as `'face'` or `'node'` reads `FRAME_JOINS[kind].corners`. A generated frame
joined cube, or bracket, gusset, hidden or anchor with no fitting, needs `estimate: true` to be made as before, and a blind or end-tap join loses any `fitting` it was given.

## 0.2.0: a belt's spans under a push; braces add to a frame's joins; castor feet build, and their plates and bolts are checked and listed; unused names removed and ignored failures explained; a plate's screw holes are written with one depth; feet bear on the area that really bears, and can be judged at the frame's load; needs Node 22.13 or later, the version the kit is tested on; a fitting's stress is read at its surface

### Added

- `beltSpans(layout, { force })` gives a belt drive's two spans' tensions under a push along the travel, at their
  worst through it: the motor holds the pulley, so span a changes by F b / (a + b) and span b by F a / (a + b), the
  short one taking the most. It says where the carriage is then, which span, both lengths, its share and whether both
  stay between the belt's least static and rated tension. cad's `belt.tension` reads it.

- `castorPlateModel` lists its four bolts as `hardware`, chosen to length through the plate and the castor's top
  plate into a nut, with their nuts and, where the bare seat on the plastic cannot take a bolt tightened fully and
  there is room for it beside the beam, a plain washer under each head; `torque` and the finding `fitting.seat` give the most to tighten them to.
- `END_DEFAULTS.top`: the castor's top plate taken as 3 mm (an estimate) where none is given.
- Every end part screwed into a beam's end (foot, levelling foot, castor plate, stacking foot) has a `fitting.torque`
  finding: the most torque to tighten its screw to, half what the plastic under its head takes (an M5 cap on PLA:
  0.62 N·m), as cad's fasten check gives it.

For someone upgrading: rectangular castor plates come out thicker (a [100, 40] plate on 2020 at 250 N, 10.6 to 11 mm),
and every castor plate is a little wider where its bolts take washers (a [60, 60] plate, 73.4 to 74 mm across). Where
a castor's holes leave room beside the beam for a bolt's head but not its washer, the head bears on the plate bare and
is given the lower torque its own seat takes (no washer listed). `feet: 'castor'`
alone is refused: give `{ kind: 'castor', holes, thread }`.

- `footAt(m, load, { from })`: a foot, levelling foot, castor plate or stacking foot as drawn, judged at another load.
  Its stress scales with the load and its sizes stay; its `fitting.margin`, and a castor plate's `fitting.seat`, are
  said again at that load, with `from` (where the load comes from) said after it. `drawnFor` is the load it was drawn
  for. cad's check uses it to judge each foot at the load its frame puts on it.

For someone upgrading: the reported bearing stresses of feet and stacking feet roughly treble, and their margins fall
to match; at 250 N each still passes the 2 times asked. No printed size moves.

### Fixed

- The README's row for the spans under a push gave T ∓ F / 2, which holds only with the two spans equal; it now gives
  the share by the spans' lengths. No printed size moves.

- `braces` on a generated frame replaced the join asked for at each corner of the sides named with a printed corner
  bracket, so a braced side was held by the brackets alone and racked far more than the same side unbraced (the
  default box braced on all four sides: 5.34 N/mm, against 65 N/mm plain). The join asked for now stays at every
  corner, with its screw and its drilling, and the bracket is added beside it as a second join at the same corner:
  the braced box racks 68 N/mm. A printed gusset keeps its plate on a braced corner too.
- Where the join is a printed bracket already, a brace draws that bracket braced (a web across its inside corner)
  instead of putting a second bracket in its place. A bracket join that is bought, or not chosen yet, is refused with
  braces, by name: its own bracket stands where the brace's would.
- `frameModel(...).braced` counts the corners a brace stiffens.

For someone upgrading: a braced frame gains the asked join's screws, nuts and drilled holes at each braced corner,
so its shopping list and drilling sheet grow. No printed size or cut length moves (the bottom ring was already
lifted by the join asked for). A design with `join: 'bracket'` (not printed) and braces is refused: give
`{ kind: 'bracket', fitting: 'printed' }`, or leave braces out.

- A generated frame with `feet: 'castor'` stopped every build: the castor plate needs the castor's hole spacing and
  bolt thread, and the generator had nowhere to take them. `feet` now takes `{ kind: 'castor', holes: [x, y],
  thread: 'M6', top }` (`top`, the castor's top plate's thickness, is 3 mm where left out, an estimate), and each end
  item carries them in `with`. `'castor'` alone is refused by name, saying to give holes and thread. A profile with no
  bore in its end is refused before the build, as for the other printed feet.
- `castorPlateModel` checked bending with the short lever over the wide section, so a rectangular castor's plate read
  up to 8.5 times stronger than it is ([100, 40] M6 on 2020: 0.59 MPa, margin 66). It now checks each way with its own
  lever and section and takes the worse: 4.59 MPa, margin 8.5, and the plate is sized from that.
- A castor plate's screw into the end is placed at its head's seat, pointing into the beam, as a foot's is, so a
  fasten through its anchor `b1` seats it.

- A printed foot and a stacking foot took their load over the whole pad, but the beam's end touches no more of it than
  the beam's own section. They now bear on the smaller of the two: a 2020 foot at 250 N bears on 182.49 mm² at
  1.37 MPa (it read 0.49 MPa), 28.5 times under PLA's strength (it read 78.8). A levelling foot on a bought stud now
  bears on the stud's nut, its hex seat less the stud's hole, not on the body's whole ring: an M8 stud's foot on 2020
  reads about 2.9 times the stress it did. Each of these models has `bearing`: `{ on, area, pad, section }` (and `nut`).

- `fittingFE`, which sizes the printed brackets and plates, read the stress at its cubes' centres and lifted it by
  across / (across − 1). In bending that still read 8 to 10% low (a plain cantilever three cubes thick), while where
  the stress runs through the part's whole thickness, as in a plate pulled in its own plane, the lift read it up to
  50% high. It now reads `@rulecad/fea`'s surface stress at the cubes' corners, on the part's faces and outside
  edges: within 5% of beam theory on the cantilever (`test/fitting-fe-cantilever.test.mjs`), and the lift is gone.
  Its cubes are laid so a face drawn at 0 lies between them (laid from a tongue's depth, a leg's cubes straddled its
  faces and it bent as a thicker leg), and a corner where the cubes step inward, over a round or at a tongue's root,
  is left out of the peak: its reading grows as the cubes shrink, and it moved a bracket's size by whole millimetres
  from one thickness to the next. A fitting's finding says what its stress reading rests on.
- A fitting thickened so a sold screw's length fits was not checked again at its new thickness, where its cubes, and
  so its reading, change. It is now solved there, and thickened on to the next length that fits while it falls short
  of its margin.

Upgrading: margins move both ways, most of them up (new over old from 0.77 to 2.12, 1.35 at the median, over every
kit profile's bracket, L and T gusset and splice in PLA and PETG). Every fitting still keeps its 2× margin. Printed
sizes that move, at the default load and thread:

- the corner bracket for `profile-2020-bosch`, `profile-2020-motedis-b6` and `profile-2040-bosch`: in PLA from 5 to
  5.4 mm thick (4.53 to 5.12 g); in PETG from 5.2 to 6.8 mm (4.86 to 7.17 g: sized 5.6 mm from its load, then
  thickened so an M5x12 fits its slot nut);
- the corner bracket for `profile-1515-openbeam`: in PLA from 5.8 to 5.2 mm (3.72 to 3.08 g); in PETG from 6 to
  5.6 mm (3.86 to 3.53 g);
- the L gusset for `profile-1515-openbeam`: in PLA from 5.2 to 3.4 mm (4.85 to 3.21 g); in PETG from 5.2 to 3.8 mm
  (4.89 to 3.6 g).

Other loads, threads, nuts and pairs of profiles move too: a bracket of `2020-misumi-hfs5` on M4 drop-in nuts in PETG
goes from 5.2 to 5 mm. The finite elements kept in a cache are worked out again (their keys changed).

### Changed

- Names the code set and never read are gone, and the two places that ignore a failure say why in a comment. No
  printed size moves, and nothing a design or a check does changes.

- A plate's screw holes gave the hole's depth twice, and the second always won: the first, unused, is gone. The holes
  are cut as deep as before.

Upgrading: nothing to do. cad keys its cached builds on the code of the packages a design uses, so a design that uses
frames is built afresh once, with the same results. No printed size moves.

- @rulecad/frames now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.1.14: a beam's holes, pockets and drills are checked against its real ends and section

### Fixed

- A hole near a mitred end was measured from a square end, so a hole drilled into the air past a 45° cut passed. Holes, pockets and notches are now measured from the cut itself, square to it, over the whole hole or pocket (a pocket by its own outline, its rounded corners as cut), and the mitre may come before or after them in the list. The finding says how far along the beam to move the hole.
- A pocket wider than its face or deeper than the beam, a hole (drilled, access or counterbored) deeper than the beam on its line, and two holes or pockets on one face that overlap with neither inside the other, all passed with no finding. Each now fails as `beam.op`, naming the operation by its index and address (`refs: { op, at }`, with `with` for the other of two that cross). A hole wholly inside a pocket, or a smaller hole inside a larger one, still passes.

If you upgrade: a beam with one of these impossible cuts that passed now fails its check; a valid beam's cut-and-drill sheet and its other findings are as they were. No printed size changes.

## 0.1.13: the printed slot-nut carrier as a guide's hardware
### Added

- Issue 308: `guideFit(m, profile, { nut: 'printed' })` puts the rail's screws into a printed carrier strip (one hex
  nut a hole, at the rail's pitch) and passes naming it, or fails where no carrier for the thread fits the slot. Its
  result has `carrier`. The failing text where no nut is sold now ends "or ask for it with nut: 'printed'".
- Motedis' B-type 10 mm roll-in nuts (issue 308), M4 to M8, are in the catalogue. Rexroth's 10 mm slot
  (4040-bosch-l, and 4040-motedis-b10, which takes Rexroth's nuts) now takes them, so it takes printed brackets and
  gussets (on M8 nuts) where it was refused for want of any nut.

## 0.1.12: slot 10 nuts and printed carriers
### Added

- MISUMI's 8 series nuts (issue 308): the catalogue reads the new `slot-nut-10-misumi-*` sets (HNTT8 slide-in and HNTF8
  drop-in, M4 to M8), so the 4040-misumi-hfs8 takes printed brackets and gussets (on M8 nuts) and fittings on M5 nuts,
  where it was refused for want of any nut.
- `guideFit` names the printed carrier that fits where no nut is sold for the rail's thread: an MGN7 (M2) on a 2020
  and an MGN15 (M3) on a 4040, neither made by MISUMI, are told `carrierModel(slot, { thread, count, pitch })` with its
  grams and estimated hold. They still fail `guide.fit` until such a nut is given in `given.sets`.

### Changed

- A box of 4040-misumi-hfs8 asked for a blind or end-tap join is now pointed to a printed bracket or gusset, which it
  can take; Bosch's 4040 L, with no nuts in the kit, is pointed to the two ways it was before.

## 0.1.11: belt guides (Frames 4)

### Added

- `belts.mjs` (FR4.2): a belt drive on a rail's carriage. `beltLayout` from the belt's, pulley's, idler's and motor's
  sets and the carriage's figures: the belt's height and lines, its path by the pitch line (`beltPath`), the length to
  cut (whole teeth) and to buy (by the metre), its stretch, the idler block's place and room. `beltPlateModel` and
  `beltPlate` (a flat motor plate past the beam's end, its tab in the face's slot), `beltClampModel` and `beltClamp` (a
  toothed clamp for both belt ends on the carriage's tapped holes), `beltIdlerModel` and `beltIdler` (the idler's
  block and tensioner, sliding in the face's slot), each print-ready with its grams and margin; `beltRub` (each run
  against the beam, the rail, the carriage and the clamp through the travel); `BELT_DEFAULTS`, each figure with what
  it rests on. The catalogue gains `gt2-belt-6`, `pulley-gt2-16`, `pulley-gt2-20`, `idler-gt2-toothed-20` and
  `idler-gt2-smooth-20`.
  `beltLayout`'s `height` raises the belt (the plate as thick, the pulley up its shaft by `beltPlateModel`'s `lift`);
  `beltRub`'s `carried` holds the boxes of what the carriage carries; the clamp's screws go 3.2 mm into an MGN12
  carriage's thread (steel's 3 mm and a layer), an M3x8 where an M3x6 was.
  The belt's least height counts the idler's block too (its M5 insert and 2 mm under it, the ring and half the idler:
  17.75 mm for the toothed 20T), so MGN9 and MGN7 carriages build at the default height, 19.4 mm on a 2020, where
  they were refused; a block given too low a belt names the height that clears it.

### Printed sizes that moved

None: the parts are new.

### What a workspace should change

Nothing.

## 0.1.10: the magnet catch's pocket from @rulecad/fixings (Fixings 4)

### Changed

- `magnetCatchModel` takes its magnet's pull from `@rulecad/fixings` `magnetSeatModel` (a glued seat), across the
  0.5 mm gap to its strike. Its pocket stays the magnet and the printer's `fit` (10.2 mm for a 10 x 3 mm disc on the
  X1C), on every printer: fixings' glue pocket, the magnet with `hole_comp` and `magnet_glue`, is the same on the X1C
  but would move on a printer whose `fit` is not `hole_comp` + 0.1. The model gains `pocketDiameter` and `pull`, and a `fitting.magnet` finding
  says both. The magnet on the shopping list is named as fixings names it, `disc magnet 10x3 N35`, with its grams. A
  size the magnets set has no pull for still builds, its pull `null`.

### Printed sizes that moved

None. The catch was built for 10 x 3, 8 x 3 and 12 x 3 magnets before and after: the same solid each time, and a
printer with another `fit` draws the pocket it drew before (10.3 mm at a 0.3 mm fit).

### What a workspace should change

Nothing. A test that read the old shopping-list wording ("10 x 3 mm disc magnet") reads `disc magnet 10x3 N35` now.

## 0.1.9: squareness from cuts and joins' play, and printed beams (Frames 3)

### Added

- The generators refuse by name, before anything is built, a blind or end-tap screw that does not pass between the
  slot's lips (M12 in MISUMI's and Bosch's 4040) and a blind join's head that does not fit under them (Bosch's 2020:
  an M6 button head 3.3 mm high under 3 mm lips), where `cad check` failed them before. A printed fitting's or a
  brace's slot nut is the first of drop-in, roll-in, hammer and t-bolt the kit has for the slot (roll-in on item's
  4040, where drop-in was asked and drawing the fitting threw), a kind the kit lacks is refused naming one it has,
  and a slot with none (item's 3030) is refused. A printed gusset join names the post's face that looks out of the
  frame (`face`), so it never lands where the corner's third beam butts.
- A `join.screw` whose thread is no wider than the end bore it is cut in (M8 in MISUMI's 4040, M4 in item's 2020) is
  refused by the generator, where the build threw after it was taken. Each refusal of a blind or end-tap screw names
  the screws from M3 to M12 that fit, and the joins the generator takes for that profile instead, never one it would
  refuse too: in MISUMI's and Bosch's 4040 that is a bracket or gusset with no fitting, or a slot nut set of your own
  with a printed fitting.
- A beam's sheet numbers its operations in the order the work is done: the ends cut and deburred, the holes across
  from end a, the taps last (it listed them in their order along the beam, a tap at end a before its square cut).
  `workOrder(beam)` gives that order. A jig's label (`C4`) and a guide's warnings follow the sheet's numbers. The
  beam's own `ops` stay in their place along the beam from end a, as everything else reads them, and so do marks
  and the cut list's summary, so no mark's letter moves.
- A tap at a whole end goes in the bores made for a thread where the end has any (MISUMI's 3030: its M8 centre bore,
  not its four 4.2 mm corner holes), and a foot taps its bore by number (`a.1`) where the end has several.
- `squareness` takes `printed: true` on a cut: its term and its reason say the beam is printed, not cut.
- `bracketModel` and `plateModel` asked for a nut kind the slot has none of name the kinds it has, where they said
  "thread is a thread as written (got nothing)".

- A beam printed standing from a metal's profile takes a tapped end's screw in its one threaded bore's place: the
  largest thread whose screw passes up the bore and whose insert (no narrower than the bore, with its wall) or
  captive nut (its corners and a line) fits round the bore's middle; under a captive nut the bore is filled to the
  screw's hole's end. MISUMI's 2020 standing takes an M3 captive nut (`"end": "nut"`); an insert has no room.
- `footModel(profile, { thread })`: a foot under a printed end, its screw that end's thread.
- `printedInPlace(b)`: a printed beam in its own frame with its ends' inserts or nuts cut in.
- `plateModel(profile, { other })`: a gusset or splice plate whose beam a is of another profile with the same face
  names; a's arms take its slot's tongue and nuts, and the plate is thickened until a length sold fits both slots.

- A generated frame's printed foot (`foot`, `levelling`, `stacking`) carries its end's `tap` and its `screw`, from the
  foot's own model; with a join that drills the uprights (blind, end-tap, hidden, anchor) the bottom ring rises by the
  tap's depth (`lift` on the model), so its holes clear the tapped end. A box round 300 x 300 x 350 in 2020 on feet:
  outside 340 x 340 x 408.5, uprights 408.5 mm.

- `profileChoices(profile)`: a profile as the choices `@rulecad/fea/frame`'s `sizing` takes: its section in a beam's
  own axes, its alloy (modulus, Poisson's ratio, density, strength) and mass per metre; one that is not square twice,
  as drawn and turned a quarter (`roll` 90, "<name> turned").
- `box`, `portal`, `table`, `gantry`, `shelf` and `frameModel(kind, o)`: a frame from the volume it encloses
  (`inside`) or fits in (`outside`), in one square profile, its corners arranged for its join (`FRAME_JOINS`: the
  uprights run through for a join against a face, every beam into a node for a cube), with feet, end caps, braces
  and panels. `FRAME_KINDS`, `FRAME_FEET`, `FRAME_GEN.clear`.
- `beamCreep(b, { stress | moment, sag, limit })`: `beam.creep`, a printed beam's sustained stress against
  `PRINTED_DEFAULTS.creep` (0.15) of its strength for its pose, and its sag as it creeps (`creep_modulus`, 0.5). Both
  estimates. `PRINTED_DEFAULTS.splice_share` (0.5): what a splice carries of the whole beam's moment. `b.printed.creep`
  holds the limit.
- A printed beam takes the beam coupon's measured figures from its plastic's set before the plastic's own:
  `beam_modulus`, `beam_strength` lying down, `beam_modulus_z`, `beam_strength_z` standing up (`b.printed.coupon`
  names them, `b.printed.modulusKind` says what the modulus rests on).

- `JOIN_PLAY`: each join kind's play, how far the end of `a` may sit off where it was squared once its screws are
  tight, in mm. Every one an estimate (end-tap from ISO 273's medium clearance for M5).
- `squareness(width, height, { tolerance, cuts, plays })`: the beams whose cut lengths set the opening, each with its
  own tolerance where it differs, and each join's play, stacked across the diagonals (sum for the worst case,
  root-sum-square beside it); the result carries `terms` and `rss`. Left out, `cuts` is two beams along the larger
  side and `plays` none, which gives the figures it gave before.
- Printed beams: `beamModel(profile, { length, printed })` makes a printed part (lying down or standing up), its mass
  and section figures from its walls and infill (`printedSection`), its tapped ends heat-set inserts or captive nuts,
  findings `beam.printable`, `beam.mass`, `beam.strength`, `beam.slot` and `beam.end`. `printedBeam` draws it as it
  prints. `printedProfile` works out a printable profile from a slot family's nuts and a printer's rules;
  `PRINTED_DEFAULTS`, `PRINTED_SERIES`, `printerFigures`. `spliceModel` and `splice`: a keyed lap with two screws
  joining two halves of a beam longer than the bed, cut upright down the section's middle over the lap, checked on
  each half's section and the screws' couple (a splice carries about half what the beam does: give the frame's
  moment). `printedSection` takes `between`, the part of a section between two upright cuts, and `holes`, boxes
  taken out of it with walls round them.
- A splice's halves are also read at their first screws, net of the screw's hole and the head's seat or the nut's
  pocket, where each still carries the whole moment (`halves.a.net`, `netA` and `netB` in `splice.strength`). Where no
  splice fits the bed, the refusal says the longest beam, the range of `at`, or the moment that fits, never 0 N·m.
- A printed beam standing up reads its slots' hold at the plastic's strength along its layers: the lips and walls
  bend in the section, which is the layer (2020 MISUMI standing: 2.6 times a 100 N pull, read before as 1.56).

### Changed

- `nutFit` seats a nut under lips that slope underneath (`lip_angle`) on its top corners, and measures its room from
  there, with a `slot_nut.seat` finding. The 80/20 slots (2°) are the only published sets it moves, and no nut is
  made for them in the kit.
- An operation on a beam of a printed profile is refused only where the beam is not printed; on a printed beam its
  holes are sized by the printer and a hole on its side as it prints is a teardrop (`opsOf`'s `printed`,
  `opCutters`' `up`).
- `printable` gives a printed beam's own findings; a bought beam or a profile still fails.
- A printed slot's side walls bend across the layers lying down: their hold is worked out at the plastic's strength
  across them (`strength_z`, or 0.6 of its strength), the lips' along them. `profile-2020-printed` holds 427 N on its
  drop-in nut, not 711 N; the published printed slot sets say so.

- `cutList`'s `tolerance`, given, is taken before a profile's own `cut_tolerance` (the maker's figure is for its
  cut service; a workshop's saw is its own).

### Fixed

- A fitting's screw window (the lengths `sold` finds for a bracket, a plate, a panel's clip, a door's or a mount's
  thickness) counted a slot nut's thread from under the lips where the nut seats lower, under lips that slope
  underneath (`nutFit`'s `slot_nut.seat`): an M4 drop-in in the printable 2020 seats 3.95 mm down, so its thread
  starts at 3.15 mm, not 1.2. A fitting on a printable slot may come out thicker so a sold screw fits.

## 0.1.8: joins, fittings, guides, jigs and the build (Frames 2)

### Added

- `join.mjs`: joins between beams by kind, with their ops, screws, fitting and an estimated stiffness for
  `@rulecad/fea/frame`.
- `fitting.mjs`: printed corner brackets, gussets and splice plates from one generator, with mass, stiffness and
  margin at a named load. The margin rests on coarse finite elements and PLA's strength, so it is an estimate.
- `panel.mjs`, `door.mjs`, `ends.mjs`, `services.mjs`, `bought.mjs`: panels and clips; hinges, handles, latches and
  catches; end caps and feet; mounts for boards and supplies, cable clips and runs; bought fittings from rule sets.
- `guide.mjs`, `wheels.mjs`, `rods.mjs`: miniature rails, V-wheel carriages and printed sliders, rods, lead screws,
  motor plates and endstop mounts.
- `jig.mjs`: drill guides, tap guides, cut-length stops and squaring corners.
- `square.mjs`: a bay's diagonals and the difference the cut tolerance allows.
- Measured joins: a join's stiffness and a slot nut's hold read from the rules once the joint rig has measured them.

Joint stiffness, slot nut holds other than Bosch Rexroth's ratings, and printed fittings' margins are estimates until
measured, and each finding says what it rests on.

