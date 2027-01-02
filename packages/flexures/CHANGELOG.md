# Changelog: @rulecad/flexures

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a leaf's thickness, a pin's diameter, a part's outline). Each release says whether any printed size moved, and
why. Releases before this file was started are described in their pull requests on GitHub.

## 0.18.0: the push across the plane finds the worst place on a part, not only its farthest corner

### Fixed

- `lamina.across` pushed a moving body across its plane at the one corner farthest from what holds it, and a corner a
  little nearer was not tried, though it can be far softer. A bar with one end in a guide read 2.04 mm, a failure, with
  its ends as far, and 0.37 mm, a warning, with the guided end a hundredth of a mm farther. It is now pushed at every
  corner of the hull of its outline, and the worst is what is said (#1127, #1148). So a small change of a part's size
  makes a small change of the figure, and the figure is the same wherever the outline begins, whichever way round it
  runs, mirrored or turned.
- Where a guide or a bridge holds the body with play, a push between two corners can move it further than one at either:
  a plate in a guide read 0.52 mm at a corner of its end, and gives 0.67 mm at the middle of it. The hull's sides are
  then looked along too, to a hundredth of a mm. A push further in can still be a little worse: 1.5% was the most found
  over thousands of parts drawn at random, and it is not looked for.
- A push on a body held with play now always settles on its answer. About 4 in 100 of those tried on parts drawn at
  random did not: which holds bore changed for ever, and the figure was whatever the last round gave, one 24 mm
  where the body moves under 1 mm. So a figure can also go down: a bar on a leaf at its middle, with a guide to one
  side, read 15.19 mm and gives 4.56 mm.
- **A mechanism that passed this check can now warn or fail**, where the place left out was the softer one. A round part
  on the tip of a leaf is the plainest case: held at its edge, it is softest at its sides, which twist the leaf, not at
  its far end (a disc 24 mm across read 1.7 mm and gives 6.7 mm). Trap the part across the plane with a guide or a
  bridge, or stiffen what holds it.
- `at`, in the finding, is the place that gave the figure: a corner, or a point between two. Where two corners give the
  same, it is the one to the left, then the lower. A point between two corners can lie over a hollow in the outline,
  between a fork's prongs, say, where there is no part to push on. It stands for a push shared by the two corners, which
  moves the body as far, and the finding's words now say so.
- The flexures between the bodies are now solved for once in the check, not again for each push, so the added pushes
  cost little on the bench's designs.

### Figures that moved

- The kit's own key (`mechanisms/key` in the bench): 0.70 mm out of the plane, and was 0.56 mm. It warned before and
  warns still. Six parts of the bench's unfinished designs, which failed before and fail still, read more: the in-line
  launcher's slide 5.44 mm for 3.04, its sear 4.46 mm for 4.13, and four others up to 0.13 mm more.

### Printed sizes that moved

- None.

## 0.17.0: lamina mechanisms and folded sheets run on manifold-3d 4; the README's PLA figures follow the newest edition of its maker's sheet; splitToothGear passes on the code of what the gear refused; snapPinModel refuses a friction that is not a number

### Changed

- **`lamina`, `foldSheet` and `foldCheck` need manifold-3d 4.** The package's optional peer is `^4.0.0`, no longer
  `^3.5.0`, and version 3 is refused by name (`lamina.manifold`), with the command that puts it right.
- An outline comes back with its true corners only. Some straight sides kept corners along them where two shapes met,
  which made more triangles in the print and nothing else.
- A round on an outline is cut into equal steps of at most 24°, each round from its own start. They were steps of 22.5°
  and what was left over. A square corner still has four steps of 22.5°.
- **A shape with a corner that is not a finite number is refused** (`lamina.shape`). Infinity stopped the build with
  the library's own error, and NaN was read as 0. Version 4 would leave the whole outline out of the checks and the
  print, and say nothing.
- Where inside corners are rounded (`round`, and a flexure's `fillet`), a crack or a film under 0.02 mm thick is closed
  or taken off. Version 4 can leave one, some tenths of a mm long, where a round runs into a side or another round. A
  film that thin drawn in a shape that is rounded goes too: it could not be printed.

Upgrading: in a workspace that lists manifold-3d, install the new version in the same command as the kit's, `npm install
@rulecad/cad@latest manifold-3d@4`. A plain `npm install manifold-3d` stays on version 3 where package.json says `^3`. Do
not put version 4 under an earlier version of this package: npm lets you, and its checks then miss faults, as an outline
drawn clockwise reads as nothing. A print made before still fits: make none again for this.

- The README's examples are worked out again with PLA at 2,580 MPa and 35 MPa (they were 2,680 and 39). PLA's strain limit
  as `flexureMaterial` gives it is now 0.90%, where it was 0.97%. So a flexure in PLA moves 7% less before its limit, and
  is 4% softer. The models themselves are the same (#1101).
- A part `size` works out from PLA can come out longer, or have no size left. The README's constant-force trigger did at
  5 N, so its example now asks for 4.5 N: that leaf is 105 mm long, where the old figures made it 100.
- The refusal of a modulus in GPa names PLA's new modulus: "E is in MPa: 2580 for PLA, not 2.58".

Upgrading: nothing to change in the library. A flexure whose material is read from the `pla` set may newly fail its
strain once you take the new set. Make its leaf longer or thinner, or let it move less. No size moves unless you size it
from the set: a size worked out from PLA's modulus or strain limit then follows it.

- `splitToothGear` and `splitToothGearModel` draw their teeth with `@rulecad/gears`. What gears refuses in them (too few
  teeth, a pressure angle out of range) now comes with gears' own `code`, `field` and value `got`: `gears.input` or
  `gears.fit`. It came as `gear.input`, with no value, and with the first word of the message as its field. The words are
  the same (#1002).
- What the package's own `seal` refuses carries a code, `shapes.input`, as `@rulecad/shapes`' does: the two are the same
  file.

Upgrading: if your code looks for `gear.input` from a split tooth gear, look for `gears.input` and `gears.fit` too.

- `snapPinModel`, passed on from `@rulecad/fixings`, refuses a friction that is not a number of 0 or more. NaN gave forces
  of NaN and a pin said to hold for good. If yours is refused, give a number, or leave it out for 0.3 (#1003).

### Fixed

- A solid made from an outline holds no memory once it is made. Each left some kilobytes behind, in lists of points that
  version 3 never freed. The package no longer reaches into manifold-3d's own names to free such lists.

### Printed sizes that moved

- The rounds where a flexure meets its bodies, by at most 0.03 mm on a round of 1 mm: the same arc, its flat steps at
  other places along it. A mechanism's volume moves by less than one part in ten thousand, and its size not at all.

- None.

- None.

### Figures that moved

- A strain peak read at such a round can move a few hundredths. In one of the package's tests it is 0.81%, and was 0.83%;
  it is 0.80% when the steps are made very fine.
- `lamina.across` pushes a body at its corner farthest from what holds it. Where two corners are as far, the order of the
  outline's points decides which is pushed, and that order can change, so the figure can move to the other corner's: on
  the kit's key, one of them gives 0.56 mm and the other 0.70 mm.
- A mechanism that snaps, or one that fails its checks badly, can move further, as a small change in a round decides
  which step it lets go at. Two of the kit's own unfinished designs do. The push-push latch loses a warning that the
  solver did not settle, because it now does. The in-line launcher has one more such warning, and other figures for its
  shot. With rounds of very fine steps, versions 3 and 4 give each of the two the same findings at the same levels.

## 0.16.1: follows @rulecad/fixings 0.10.0

### Changed

- Takes @rulecad/fixings 0.10.0.

## 0.16.0: loads from CDNs; a lamina's physics is solved in a fraction of the time; every export described; homepage on the docs site; the frame finding names each face a part pushes on; a friction past printed plastic's warns; two impossible shapes are refused; a lamina with many booleans no longer holds gigabytes of memory; the split-tooth gear drawn to the print tolerance; a material or a gear refused is said again without a regular expression; the package ships its CHANGELOG.md; a written stability policy; the buckled switch's default frame is deep enough to pass its own check; imports by topic; need moves to /inputs

### Fixed

- The package loads in a browser from esm.sh and jsDelivr. It failed there through @rulecad/fixings, which read its
  figures as JSON modules that those CDNs cannot hand on; fixings now reads them as plain modules. A new guide, "Use it
  in a browser", gives the CDN addresses, the kit's import map and how to serve your own copy.

Upgrading: nothing to change; no printed size moves.

- The fifteen models that had only their parameters' types (`fixedGuidedModel`, `serpentineModel`, `bistableModel`,
  `livingHingeModel`, `compoundGuideModel`, `ellipticalHingeModel`, `cartwheelModel`, `filletHingeModel`,
  `hyperbolicHingeModel`, `snapHookModel`, `foldedGuideModel`, `curvedLeafModel`, `contactLeafModel`,
  `parallelogramModel`, `tweezersModel`) open on a sentence saying what each works out, and `codes` says what it
  holds. Every export now has a sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `lamina`'s frame finding (`lamina.frame`) names each face of the frame a part pushes on, whichever way the faces
  point (#865). It told faces apart by the way each was pushed, to a quarter turn, so the two faces of a V-notch whose
  pushes were under a quarter turn apart were named as one push, their sum: a wedge pressing 26 N on one face and 28 N
  on the other read "wedge pushing 47.09 N on one face of the frame". A face is now told by where it is as well as by
  the way it is pushed, so that reads as two pushes, 28.10 N and 26.14 N. Only the words and the finding's `loads`
  list change: the frame was loaded on each face all along, so how far it bends, and whether it passes, are as they
  were. No printed size moves.

- Checking a large `lamina` mechanism takes far less memory (#809). Each 2D boolean, offset and area left some of its
  lists of points in the memory of manifold-3d, the library that works them out, whose JavaScript never frees them:
  over the thousands a large mechanism takes, that came to about 2 GB for the kit's in-line launcher. They are now
  freed as each operation ends. No finding changes and no printed size moves.

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

### Changed

- `lamina`'s physics, and the shot above all, is solved several times faster (#879). At every step it looked at every
  point of every outline, and at every piece of a flexure from every one of its nodes, to find what touches what; it
  now passes over whatever is far off at one look. A step of `equilibrium` that is tried again with more damping no
  longer reads the whole stiffness afresh for each try. The forces, strains and findings are the same to the last
  digit, and no printed size moves.

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/flexures/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `curvedLeaf` and `curvedLeafModel` refuse a `rise` over half the `length` (`flexure.geometry`, field `rise`).
  `length` is the chord, root to tip in a straight line, and at a rise of half of it the arc is a half circle: an arc
  that bowed further would leave its root heading away from its tip, and the shape drawn for one did not end on its
  chord.
- `constantForceModel`, `constantForce` and `constantForceCrank` refuse a `crank` longer than the `leaf`
  (`flexure.geometry`, field `crank`): a leaf shorter than its crank stands on end before the stroke is over and the
  slider jams, where the model still gave a stroke, a force and a flat stretch.
- `snapHookModel` and `ratchetModel` refuse a `friction` that is not a number of 0 or more (`flexure.material`, field
  `material.friction`): one that was not a number, or below 0, gave forces of NaN, or too low, without a word. `null`
  is read as none given, 0.3, as the slip clutch reads it.

Upgrading: a design that asked for either shape now stops with a message naming the size; give a rise of half the
length or less, or a crank no longer than the leaf (half the leaf, the default, is what keeps the force level). A
design within those limits is untouched: no printed size moves and no other finding changes.

- `materialOf` and the split-tooth gears take the refusing function's name off the front of its words with a small
  helper, no longer a regular expression. Their refusals are the same, words and codes.

Upgrading: nothing to do. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG's sections for 0.5.14 and 0.5.16, versions never published to npm, are folded into the next
  version that was, with a line saying so.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- `buckledSwitch`, `buckledSwitchModel`, `balancedStrip` and `balancedStripModel`: the frame's bar under the strip
  (`base`) is 12 mm deep unless you give one, where it was 10 (#863). The switch the README shows, called with its
  defaults, warned of its own frame (`switch.frame`): the 10 mm bar gave 0.120 mm of the 0.4 mm squeeze, over the
  quarter the check allows. The 12 mm bar gives 0.082 mm, about a fifth, so a first switch no longer warns. The check
  itself is unchanged: a switch given `base: 10` still warns as before.

- `splitToothGear` draws its teeth to 0.01 mm of the true ones, as the gears of `@rulecad/gears` are, where it took the
  fine outline its stiffness is read off. One of 24 teeth, module 2, goes from 8,252 polygons to 6,332 and builds in
  about half the time. `splitToothGearModel` still reads the fine outline, so its figures are the same (#881).

### Added

- `snapHookModel` and `ratchetModel` warn when the friction given is past the 0.6 printed plastic reaches on itself
  (#808), as the slip clutch already did: the push in, the pull out and the click are worked out at that friction, so
  they may read high. Both models now give `findings`, a list that is empty unless they warn; the warning's code is
  `flexure.friction`, with the friction given and the 0.6 in its `values`. The forces themselves are unchanged.

- Subpaths give the flexures by topic, for a shorter list to find one in (#491): `@rulecad/flexures/bistables` (the
  flexures that snap over and stay), `@rulecad/flexures/pivots` (the hinges and pivots, the LET joint and the turn's
  stop) and `@rulecad/flexures/lattices`. Each gives the very functions `@rulecad/flexures` gives, which still gives
  them all.
- `@rulecad/flexures/inputs` gives the checks for a model of your own: `need`, `said` and `printerOf`.

### Printed sizes that moved

- The split-tooth gear's flanks, by 0.01 mm at most: finer than a printer holds.

- A buckled switch or a balanced strip cell drawn without a `base` prints its frame 2 mm deeper, and a few tenths of a
  gram heavier (the README's switch: 10.6 g, from 9.6 g). The strip, its pockets and its knob are as they were. The
  stiffer frame squeezes the strip a little harder, so the same strip bows further and takes more to switch, and its
  strain is higher: the README's switch bows 2.19 mm (from 2.03), switches at 7.00 N (from 5.70) and sees 1.62% (from
  1.39%). A design whose strain was close to its material's limit can newly warn or fail `flexure.strain`.

Upgrading: to keep the frame you printed before, give `base: 10`. A design that already gives a `base` is untouched.

### Removed

- `need` is no longer exported by `@rulecad/flexures`: it is a helper rather than a flexure, and now comes from
  `@rulecad/flexures/inputs` alone (#491). `said` and `printerOf` stay in the main entry too.

Upgrading: a design that imports `need` from `@rulecad/flexures` stops with "does not provide an export named need";
import it from `@rulecad/flexures/inputs` instead. It is the same function. No printed size moves and no finding
changes.

## 0.15.0: The seal function's type matches shapes; Finding codes listed with their meaning and fix; The README opens on a contents list; printable(part, printer), with the material and model in the part; shapedBeamModel; README examples run as written; The types of beamSystem() and the body stage match what they take

### Fixed

- `seal` is typed as returning a `Solid` (a JSCAD geom3), the same as the copy in `@rulecad/shapes`, which this file
  is kept line for line with.

Upgrading: nothing to do in JavaScript. TypeScript code sees a typed solid instead of `object`. No printed size moves.

- The README's JavaScript examples run as written, each copied into a file of its own. Each block sets up its own
  material and printer (`pla`, `petg`, `x1c` came from earlier blocks or from nowhere); the curve-shaping block says it
  takes about seven minutes. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

- `beamSystem()` is typed with the `pins` it takes (a point on one body kept on the same point of another, free to
  turn) and a beam's `density`, and the lamina body stage with the options it reads: the published types named
  options of an untyped object, which failed to compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.

### Added

- `@rulecad/flexures/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.
- The README's table of lamina findings is written from the registry, so each code now has its levels and what to do
  beside what it checks.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- The README opens on a contents list of its sections, each linked by the anchor GitHub and npm give its heading
  (#438). `node scripts/contents.mjs` keeps the list in step with the headings, and a test fails when it falls behind.
  On the docs site the same sections can be linked by the same anchors, and the page makes its own list.

Upgrading: nothing to do. Only the README changes; no code, and no printed size, moves.

- `printable(part, printer)` is called as every library's `printable` is (#490): the material and the flexure's model
  it checks the travel and the stop by come in the part, `{ thickness, width, travel, stop, material, model }`. The
  kit's own calls (the generators' print findings, `compose`, the gripper, the strain report) now pass them so.
- `beamModel` is now `shapedBeamModel`: @rulecad/frames' `beamModel` is a frame's beam, cut from a profile, and means
  another thing. Its refusals name `shapedBeamModel`.

Upgrading: `printable(part, printer, material, model)` and `beamModel` still work for one more release and give the
same; move to `printable({ ...part, material, model }, printer)` and `shapedBeamModel`. No printed size moves.

## 0.14.1: follows @rulecad/fixings 0.7.0

### Changed

- Takes @rulecad/fixings 0.7.0. The snap pins this package passes on from it (`snapPin`, `snapSocket`,
  `snapPinModel`) now refuse a size of 0 or less, or no number, with a code (`fixings.input`), where before such a
  pin was drawn wrong. No printed size moves.

## 0.14.0: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; The firing report counts the disc's spin and the parts pressed into their stops, and calls a gain a gain; The frame check gives a bend a printed frame can have, and says when a frame is held too little to give one; every refusal carries a code, the field at fault and what it got; the sheet, tube and lattice models give their findings; One size check, one module of outlines, and the shared geometry and solves in flexures

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/flexures').Finding` (or `import type { Finding } from '@rulecad/flexures'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- Every refusal goes through `@rulecad/fea`'s one helper, `refuse`: the `Error` it throws carries `code` (such as
  `flexure.size`, `flexure.count`, `flexure.material`, `lattice.angle`, `kirigami.radius`, `fold.thickness`,
  `lamina.joint`), `field` (the size or option at fault, such as `width`, `material.strainLimit` or `printer.line`)
  and `got` (what was given there). Before, most of the package's refusals were plain Errors with only words.
  The package's own refusal helpers (in core, cells, developable, kirigami, lattices, origami, folding and synth) are
  gone; origami and folding throw as before.
- Messages no longer begin with their code: `kirigami.radius: neckHingeModel: …` now reads `neckHingeModel: …`, the
  code being on the error. A NaN reads `NaN, not a number` where it read `NaN`, a value given back is cut at 200
  characters, and some messages read a little differently. `said` is now `@rulecad/fea`'s, passed on.
- `latticeFindings`, `kirigamiFindings`, `tubeFourBarFindings` and `coneFourBarFindings` are now thin wrappers over the
  models' findings, and are deprecated: they stay for one release.

Upgrading: if you matched a refusal's words, or its leading code, read `e.code` and `e.field` instead. If you called
one of the four `*Findings`, pass `{ printer }` to its model and read the model's `findings`. No size the package
works out changes, so no printed size moves.

- Every model that checks a size refuses one of 0 or less (or not a number) alike: code `flexure.size`, saying the
  model, the size and what it is, as `curvedCellModel: thickness is each beam's thickness, a size above 0 (got 0)`.
  The curved-beam cell, the tube and cone four-bars, the kirigami necks and sheet, the lattice cells and blocks and the
  gripper's jaws each had a copy of their own, with codes `cell.size`, `developable.size`, `kirigami.size` and
  `lattice.size` (and none, for the gripper's); the linkages, amplifiers, bistables, clicks, elements and gear teeth,
  which shared one, gave no code. A lattice block's fillet below 0 is now `lattice.fillet`. A gap between a curved
  cell's beams of Infinity is now refused, as every other size is. `neckFE`'s grid cell (`h`), a share and not a size,
  is still refused with `kirigami.size`.
- A beam's outline, the pad at its end, a rectangle and an outline turned anticlockwise are written once
  (`outline.mjs`); `beamOutline` is still exported from bistables.mjs. The flooded lamina's fillets and a folding
  sheet's panels and lands are turned anticlockwise by the shared `anticlockwise`. The even-odd point in a polygon test, the fills
  of a raster row by row, the distances to segments and the small dense solves (the beam solver's banded elimination,
  the out-of-plane solve, the spiral spring's three by three) are the kit's shared ones (`@rulecad/fea/geom`).
- The answers are the same but for the last digit in a few places: a spiral spring's stiffness (6.158570823494593 N·mm
  a radian now reads 6.158570823494591, solved by elimination where it was by Cramer's rule) and a tensural bistable's
  least clearance over its swing (0.9330477463361365 mm now 0.9330477463361366). A lamina's kept stages, its physics
  and finite elements, are the same to the last digit.

Upgrading: a design that read a size refusal's code (`cell.size`, `developable.size`, `kirigami.size`,
`lattice.size`) reads `flexure.size` now; a message matched by its words reads the same but for the code no longer
written before it and "a size above 0" without "mm". Needs the release of @rulecad/fea that has `@rulecad/fea/geom`.
No printed size moves.

### Fixed

- The firing check (`lamina.fire`) says where the stored energy is as the disc leaves. It left out the energy still
  held where parts are pressed into what they hit (a pusher against its stop, a disc against its rails), and printed
  that as "lost in its steps and contacts": on the kit's flat launcher 62% of what was stored, and 21% on the test
  shot, when the simulation itself lost under 2%. That energy is now a share of its own, "held where parts are pressed
  into what they hit", and a weak shot names it among where the rest went.
- The disc's spin is counted in the disc's share; when it is a point or more of what was stored, the report splits the
  disc's share into its flight and its spin. The disc's speed, and its energy against `fire.least` and `fire.most`,
  are its flight alone, as before.
- When the shares add to more than was stored, the rest is no longer printed as a loss below nothing: the report says
  the simulation's steps gained that much, which no design does, so its figures are to be read with care.

For someone upgrading: `lamina.fire` lines read differently, and the finding's `exit` gains `spin` and `contacts`
(joules). No check passes or fails where it did not before, no speed or energy figure moves, and no printed size
moves. Kept physics stages are worked out again once.

- The frame check (`lamina.frame`) no longer bends a frame with more energy than the shot stores. A blow lasts a few
  hundredths of a millisecond, but the frame is solved as if each push were held: on a frame held far from where it is
  struck, that put far more energy into it than the shot has, and gave impossible figures (the kit's flat launcher's
  frame was said to bend 1,697 mm, putting some 480 J into it from a shot storing 54.5 mJ). The blows of each moment of
  the shot now bend the frame only as far as the shot's stored energy can; the springs' pull bends it as before. The
  finding says when its blows were kept back, and by how much (`kept`), and gives the frame's size (`size`).

### Added

- `lamina.frame` warns when the frame is held only at a spot (under a tenth of its longest side across): it turns
  about it, and how far it bends is not to be trusted. Say where it is held with `grip`, over more of the frame.
- `lamina.frame` warns when the frame is said to bend further than its own longest side: it is held too little, or too
  far from what loads it, for the figure to mean anything.

For someone upgrading: a frame struck in the shot can give a smaller bend than before, and a design whose frame bent
so far that its walls swung clean past what moves (and so closed no gap) can now fail, as the smaller bend closes on
it. The kit's flat launcher's frame now bends 18.00 mm, not 1,697.15 mm, and the in-line launcher's 15.61 mm, its
shuttle's blow kept to the 40.7 mJ its shot stores; both still fail, closing on what moves, as before. A grip
that holds the frame at a spot now warns. No printed size moves. Kept frame stages are worked out again once.

- `latticeBlockModel`, `rotatingSquaresModel`, `tubeFourBarModel` and `coneFourBarModel` take options as a third
  argument, `{ printer }`, and give their findings with the model, as the catalogue's models do: the strain and
  buckling checks always, the print checks (lines, layers, gaps, overhang) when a printer is given.
- Bad input to `beamSystem`, `equilibrium`, `energyOf`, `fixedLoads`, `shapeOf`, `snapCurve`, `combine`, `place`,
  `report`, `lamina`, `meander` and the internal `beamProfile` (null, a system with no bodies or beams, a state of
  the wrong length) is refused by name with a code, rather than met as JavaScript's own `TypeError`.

## 0.13.0: the beam solver's steps are solved as a band, with the moving bodies set apart; flexures exports a stated list of names and keeps its own helpers inside; flexures keeps every flexure kind in one registry that every stage reads; lamina() is a pipeline of named stages over one mechanism object, with no change to what it finds; flexures reports travel and firing energy fully, and its README figures match the defaults; the flat-mechanism frame check loads the frame only where a push truly bears on the print

### Changed

- `equilibrium` (the beam solver under `simulate`, `lamina`'s physics and every large-deflection model) solved each
  Newton step as a banded matrix, but a moving body's unknowns couple to the ends of every beam fixed to it, wherever
  they fall in the numbering, so the band was nearly the whole matrix: a shuttle on eight leaves (939 unknowns) had a
  band of 937, a dense solve at every step. The bodies' unknowns, and any node's that a contact ties to another far
  along, are now solved apart from the rest (a bordered solve: the nodes as a band 5 wide, the few set apart as a
  small dense system); each answer is checked against the matrix, and solved whole as before if it falls short. The
  unknowns keep their numbers. That shuttle now takes 0.4 s rather than 1.3 s.
- `energyOf`'s `hessian` keeps only its entries that aren't zero, not a dense n × n array (7 MB a call at 939
  unknowns): `hessian.get(i, j)`, `hessian.add(i, j, v)`, `hessian.dense()` for the whole array. `hessian[i * n + j]`
  still reads, and `+=` still adds to, an entry, so an `extra` term written for the dense array works unchanged.
- `equilibrium`'s result has `band` and `border`: the widest band its steps solved and the most unknowns set apart.

**Upgrading:** results agree with the old solver's to within its own tolerance (the in-line launcher's rest states to
4 × 10⁻¹⁰ mm, its shot's speeds to 10⁻¹⁰ of themselves; a force in its findings may move in the last figure, 495.89
to 495.90 N). A cold in-line launcher build's physics fell from 1131 s to 1050 s on the machine measured: the rest of
its time is the contacts, mostly in the shot. Kept stages are made again once, as after any change to this library.
Code that read `energyOf(...).hessian` as a Float64Array (its `length`, or by index) still works; code that passed it
to something wanting a real typed array should call `hessian.dense()`. No printed size moves.

- The package's entry used to pass on everything `core.mjs` exports, so six helpers the flexures are built from were
  reachable from `@rulecad/flexures`. Earlier change notes named some of them (`spiralPath` in 0.5.7, `materialOf` and
  `strainVerdict` in 0.7.0), but no README, example, template or other package of the kit uses any of the six. The
  entry now names what it exports, and a test holds it to that list, so a name added or taken away is a deliberate
  change. No longer exported:
  - `beamProfile`, a beam's thickness along its length;
  - `waveSpringPath` and `spiralPath`, the centre lines of a wave spring and a spiral spring;
  - `materialOf`, the material check every model runs (a model still refuses a wrong material by name);
  - `strainVerdict`, the one margin rule every model judges a strain by (pass at half the limit or less);
  - `STRAIN_CAP`, the highest strain limit a material may give (0.5).
- Every flexure and its model, the composing, curve, beam-solver and lamina functions, `elastica` and `leafFlexed`,
  and the three checks for work of your own (`need`, `said`, `printerOf`) stay exported. The README has a section,
  "What the package exports", that says so.

**Upgrading:** a design or a script that imported one of the six names above from `@rulecad/flexures` (or read it as
`v.flexures.<name>` in a cad design) stops working: draw the spring with `waveSpring` or `spiralSpring`, and judge a
strain with the flexure's own model, which runs the same checks. Nothing else changes: every shape, model and finding
is as it was, and the kit's bench designs export the same meshes, byte for byte. No printed size moves.

- Each flexure kind (leaf, notch hinge, parallel guide, serpentine and the rest) is now one entry in a registry,
  `kinds.mjs`: the generator that draws it, its model, its ports, its centre lines (or none, for a notch or a
  cartwheel), whether it has blocks of its own at its ends, whether it draws its own rounds where it meets its bodies,
  and whether it moves as one leaf. `ports`, `models`, the physics and the lamina (flooded frames too) all read it.
  It replaces five lists kept by hand in different files, two of them the same list typed twice, where a kind left
  off one silently got another kind's rounds, blocks or legs. A test holds every entry to having every slot.

- `lamina()` was one function of about two thousand lines, its stages closures over a dozen shared names, so a check
  could not be changed without the whole function in mind, and no stage could be run or tested alone. It is now a
  short pipeline of named stages, each a function of one mechanism object that the stages hand on and add to:
  `readSpec` (mechanism.mjs), `layOut` (layout.mjs: the parts at rest, the pins and the seats), `moves` (motion.mjs:
  every place and shape for a set of travels, the followers, a step walked), `rigidCheck`, `seatCheck` and `freeCheck`
  (rest.mjs), `statesOf`, `kinematics` and `energyCheck` (kinematics.mjs), `strainAndStops` (strain.mjs),
  `solvePhysics` and `readPhysics` (behaviour.mjs), `printStage` (print3d.mjs), `planFrames`, `beamFrames` and
  `roomCheck` (frames.mjs), the bodies' strength (bodies.mjs) and `resultOf`. The print, frame and body stages,
  which took a long list of the closure's names, now take the mechanism itself. `lamina.mjs` exports the stages for an
  editor that shows each step; they are internal to the package, not names a design may rely on (`@rulecad/flexures`
  does not export them). A test runs each stage alone, and holds five mechanisms (a latch, a pin, a shot, a flooded
  frame and one moved by the physics alone) to a snapshot of every finding and the print's mesh made before the split.

**Upgrading:** nothing to change. Every finding (its level, code, words and figures), every frame and every mesh is as
it was: the kit's bench mechanisms (the key, the wave, the latch and both launchers) give the same findings and
export the same STL files, byte for byte, and every lamina the package's own tests and the seeded defects build gives
the same result. No printed size moves. Two small things differ: `LAMINA_TIMES=1` no longer prints a `followers` line
(it came straight after `set up`, with nothing timed between them), and a workspace's kept lamina stages are worked out
once more on the first build after upgrading, as after any change to this package.

### Fixed

- A kind with no entry is now refused by name everywhere, with the code `flexure.kind` and a list of the kinds there
  are: `ports` and `lamina` refused it already, without the code or the list; the package's own centre-line lookup
  used to answer an unknown kind as it answers a notch (no centre lines), so a new kind left out of it was solved
  wrongly without a word.
- A lamina joint drawn by its own shape (`shape` with an `axis` or a `pivot`, no `kind`) stopped the lamina with
  "Cannot read properties of null (reading 'taper')" in the free check. It is now checked as a flexure meeting each
  body once.

**Upgrading:** nothing to change in a design: every kind's ports, centre lines, rounds and blocks are as they were,
and the kit's bench designs export the same meshes, byte for byte. `ports` for an unknown kind now says "no ports for
<kind>: give a generator's name (curve, waveSpring, …)", listing them all, and `lamina` says "joint <name>: no flexure
"<kind>": give one of …". No printed size moves.

- `lamina.force` gave the travel of the hand's straight line, so a leaf whose state sets 11 mm of tip travel read
  "driving leaf 12.83 mm" (the body's centre swings further than the tip). It now gives the joint's own travel as the
  state sets it, in the joint's units (mm along a slide's axis, mm of a leaf's tip travel, degrees for a turn), with
  the hand's line beside it: "driving leaf 11 mm (its tip; the hand moved 12.83 mm along its line) takes up to
  0.70 N". Where the physics took the joint more than 5% short of or past the set travel, the line says how far it
  went. The finding's values gain `travel`, `unit`, `reached` (read back through the joint's motion) and `line`.
- `lamina.fire` now says where all of the stored energy is as the disc leaves: in the disc, in the other moving parts,
  still in the springs, in the flexures' own motion, taken by the simulation's damping, and the rest, lost in its steps
  and contacts. It also says how much mass the simulation added to keep its time steps stable, and warns
  (`lamina.fire`, `warn`) when that is more than a tenth of the moving mass, since the speeds then read low. The
  finding's values gain `added`, `damped`, `nodes` and `unaccounted`; `fire: { dt }`, the time step, is documented.
- `rollingJointModel`: `strain(angle)` past the joint's range used to return Infinity; it now refuses the turn by name.
  `angle(strain)` is documented as what it is, the turn the lugs bound (the whole range when the bands' strain is
  within the one given, since it does not grow with the turn, else none); `travel`, `contact` and a null `tension`
  are declared in its types.
- `outOfPlane` (outofplane.mjs) declares the `nodes` and `most` it returns, and is marked internal: it is not exported
  from `@rulecad/flexures`, and stays so.
- README: the buckled-switch row of the linkages table was worked out with a 12 mm frame base the README never showed.
  It now gives the documented call, at the default 10 mm base: the frame gives 0.120 mm, 15.8 N, bows 2.03 mm, 5.70 N
  switches it, 1.4%, 9.6 g, and it warns `switch.frame`; the 12 mm base's figures are given beside it. The sentence
  that put the other flexures' large-deflection models "on the roadmap" now says the beam solver runs on them. The
  Kresling tube's print-check paragraph quotes what `@rulecad/printcheck` now says of it, the sliced overhang and the
  islands both, with what to do about each.

**Upgrading:** `lamina.force` lines read different millimetres (or degrees, for a turning joint), and `lamina.fire`
lines are longer; a design whose shot needs more than a tenth more mass gains a `lamina.fire` warning.
`rollingJointModel(...).strain` throws past the range rather than returning Infinity. No printed size moves.

- `lamina.frame` put a push on a fixture (another layer's wall, which the physics sees but the print leaves out) on
  the nearest printed frame when that lay within 12 of the plate's cells, so the frame was loaded with a push it never
  takes, and the warning that followed advised rooting a flexure that was not there. A push nearer a fixture's
  outline than the printed frame's is now left out, and the finding names what pushes there (`fixtures`).
- `lamina.frame` loaded a part that touches the frame in two places at once, in a step (a wedge pressed between two
  faces), with the two pushes summed at their push-weighted middle: the sum all but cancels, and the middle can fall
  between the faces, where there is no frame. Each face is now loaded on its own, where it bears, as the shot's blows
  already were; the finding lists each face's push ("wedge pushing 24.05 N on one face of the frame, wedge pushing
  20.83 N on one face of the frame").
- `lamina.frame` measured a flexure's push off the face it bears on less half its thickest beam, not half the beam
  that touches, so a tapered flexure's push that was off the frame could read as on it. It now takes the touching
  beam's own half thickness.
- The warning for a load moved onto the nearest frame now says what to do by kind: root a flexure in the frame; draw
  the frame out to where a push bears, or give the part it bears on as a fixture.

**Upgrading:** frame findings may change: a design with fixtures near its frame loses pushes that were put on the
frame, and a part wedged between two faces now pushes each, so its frame may bend more (and close a gap it did not
before). No printed size moves. In the kit's own examples, the flat launcher's 636 N blow of the pusher on the
barrel's roof (a fixture) is no longer put on the rail 4.70 mm below it: its warning that the push lands where
there is no frame is gone (taken off `examples/expected-findings.json`), the frame finding names the pusher's push
on a fixture as left out, and the most the frame bends falls from 3633 mm to 1697 mm (the rail's own 568 N blow
stays). Its frame still fails as before (it closes 0.27 mm onto the disc 9.9 ms into the shot). The other launchers
and flat designs (inline, key, latch, wave, tray, action) give the findings they did.

## 0.12.0: flexure models refuse a missing size, a safety factor under 1 and impossible geometry by name, where they gave NaN; the frame check counts a flexure's own base block as frame for its roots, and measures a flexure's push from its face; a lamina's frame check loads the shot with every blow, at a fair push, and says where it moved a load

### Changed

- A flexure model given a size left out or misspelt now stops with a message naming the model and the size, where it
  gave NaN: `leafModel({ length: 40, thick: 1, width: 8 }, pla)` says "leafModel: thickness is needed, a size in mm
  above 0 (got nothing)". NaN compares false with every limit, so a check on a NaN stiffness or strain passed. This holds
  for every model the package exports, and for the shapes too, which fell through to a drawing error ("center must be
  an array" or "wrong number of arguments"). A design that is not an object (`null`, say) and a model given no material
  are refused by name the same way, where several crashed with a TypeError: `butterflyPivot(null)`, `rollingJoint(null)`,
  `miuraModel(null)`, `letArray(null)` among them. A serpentine or wave spring with 0 turns, which gave an infinite
  stiffness, is refused.
  **Upgrading:** a design that passed a size under another name, or left one out, now stops: give the size the message
  names. Designs that gave every size answer as before; no printed size moves.
- `flexureMaterial(rules, { safety })` refuses a safety factor under 1. A factor of 0 made the strain limit infinite,
  which passed every strain check (`lamina.strain`, `lamina.stop`, `lamina.peak`, `lamina.beams` among them), and one
  below 0 made a limit no flexure could meet.
- Geometry that cannot be is refused: `contactLeafModel` with its stop at or past the leaf's tip (it answered a second
  rate from an overhang below 0), and `notchHingeModel` with a neck as thick as its two notches together (twice the
  radius) or thicker.
- `elastica` checks its leaf and material like the models, refuses a force below 0 or not a number (it answered a
  travel below 0), and follows a leaf only as far as its sums hold: a travel of up to 0.85 of the length and a force of
  up to 30 EI / L². A travel of 0.9 of the length took 15 s and answered a force of 10³⁰⁶ N; a force past 32 EI / L²
  answered a travel below 0. Both are refused with the most it takes.
- `printable` needs a thickness and a width, where it printed "undefined mm thick is NaN lines".
- A shaped beam's `taper` (0 to 1), `fillet` (0 or more) and `least` (above 0) are checked where they are given, in
  `leaf`, `fixedGuided`, `beamModel`, `pivotPair`, `parallelGuide` and their models: NaN in one answered a stiffness of
  NaN. A taper above 1, which the documents never allowed, is refused too.
- The other shapes and helpers check their sizes by name the same way: `spiralPath`, `pinJoint` (pin and width),
  `pinJointCheck` (width, and a printer), `leafFlexed`, `travelStop`, `angleStop` (width, the hinge's model, pivot
  and arm), a folding sheet's living hinge (flex and thickness), and the curves (`curve`, `curvePath`, `curveLines`,
  `curveSolver`, `curveClearance`: a design that is an object with two points or more). `travelStop` and `angleStop`
  need a material with a strain limit, where one without put the stops at NaN.
- `elastica` and `leafFlexed` need what bends the leaf, `{ force }` or `{ travel }`, and say so where it is left out.
- A beam in `beamSystem` needs its modulus `E`, a number above 0: one left out gave the solve nothing to stand on, and
  it gave up (converged false) with no word why.
- `flexureMaterial`'s refusals name it. `miuraModel`'s angle must be a number (a text "60" passed), a split-tooth
  gear's bore is refused in the gear's own name, and a lattice block's plate must be a finite size.
- A slip clutch given a friction past 0.6 warns (`clutch.friction`): printed plastic on itself is 0.2 to 0.6, so slip
  torques worked out at more may read high.
- Every message prints the value it got as it is: NaN as NaN and Infinity as Infinity, where they read "got null", and
  a value left out as "got nothing", where it read "got undefined". `said(value)` is that, for a message of your own.
- A refusal names the model asked for: `xyThetaStageModel` named `xyStageModel`, `letArrayModel` named `letJointModel`,
  `balancedCellModel` named `curvedCellModel`, `kreslingTubeModel` named `kreslingModel` and `splitToothGearModel`
  named `gearModel`.

### Added

- `need(what, sizes, material, required)` takes the list of sizes a model cannot do without, and refuses a missing
  material where the model reads one; `need(what, sizes, required)` checks sizes alone. `said(value)` shows a value as
  the messages do.

### Fixed

- `forceGaugeModel` given a density drew its gauge for the grams by working out the gauge's sums a second time, which
  doubled its run time (2.7 s to 5.4 s): it now draws it from the sums it has.

- `lamina.frame` warned that a spring was rooted "where there is no frame" when the spring was rooted in its own base
  block and that block stood out of the frame it sits on: a parallel guide whose frame reaches only a little way into
  its base, as the kit's key and latch and the flat launcher are drawn (2.16 to 3.61 mm out). The block is part of the
  flexure's drawing, not the frame's, so the check took the roots for loads off the frame. A root in the flexure's own
  block (its shape where it is thicker than its beams), followed through the block to the frame, now counts as on the
  frame. A block standing in the air, with no frame under it, still leaves its roots off the frame and warns.
- `lamina.frame` warned that a flexure's push on the frame landed "where there is no frame" when the push was on the
  frame's face: the physics measures where a flexure touches at the middle of its beam, half the beam's thickness off
  the face (the kit's wave spring, 0.53 mm). The distance it was moved is now taken less that half thickness.
  **Upgrading:** a design that had this warning only for these reasons no longer has it; the frame is loaded where it
  was before, so how far the frame bends, and every pass or fail, are unchanged. No printed size moves.

- `lamina.frame` now loads the frame in the shot with every blow on it. Before, it loaded the frame only at the frames
  the shot keeps, 0.3 ms apart, so a blow between two of them was never put on the frame: a disc striking a stop for
  0.02 ms passed, though the stop bent into the next disc waiting on it. The physics now follows each blow on the
  frame through every step (`fire.blows`: what strikes it, where, its impulse, how long it lasted and its peak), told
  apart by where it lands, so a disc squeezed between two walls is a blow on each, where its two pushes used to cancel,
  and so is a part pressed into a pocket it fills, on each wall. Each part's hardest blow at each place, each way it
  pushes, is a moment of its own, wherever it falls between frames. A contact that goes
  on at one place is cut where its push changes in kind, so a pusher striking its stop and then resting on it is a
  blow and a rest, and the blow is not averaged into the rest; so is a part pressed ever harder on its stop and then
  struck into it. A slide is cut each time it has gone 3 mm, so a disc
  running down a barrel's wall pushes on the frame where it is then, not all at the middle of its run, and a push that
  turns round a curve is not netted into a smaller one.
- A blow loads the frame with its fair push, its impulse over how long it lasted, not the stiff contact's push at one
  instant held as if steady. The finding says so: 'disc pushing 203.74 N (its blow, 4.480 N ms over 0.022 ms: the
  push that passes that in that time; 329.8 N at its peak)'. A short blow's fair push is about two thirds of its peak.
- A spring rooted, or a push landing, where there is no frame used to be put on the nearest frame, up to 12 cells
  away, with nothing said. The finding now names each one moved and how far (`moved`), and one moved further than two
  of the plate's cells warns. The warning that the frame is not held now names the springs left out as well.
- The frame's plate is worked out once for all its moments, and they are solved a few at a time, so the check is
  quicker with more moments than before and its memory does not grow with them.

For someone upgrading: a design that fires may now fail or warn `lamina.frame` for a blow between frames it passed
before, or pass where a contact's peak, held, failed it; a flexure rooted off the frame now warns. No printed size
moves. The frame check is worked out again once (its kept results are not reused).

The kit's launchers (`examples/bench`, `cad check launcher/flat`, `launcher/inline` and `launcher/action`), checked
before and after this change. No pass or fail changes, and `launcher/flat` gains a warning; what moves:

- `launcher/flat`: `lamina.frame` still fails at the same moment, 9.9 ms into the shot, closing 0.27 mm onto the disc.
  The most the frame bends goes from 2.53 mm to 3633.72 mm, at 8.0 ms, where the pusher strikes forward into the
  barrel for 0.054 ms, between two frames: before, that blow was never put on the frame. It lands as two blows, on the
  lower rail (568.4 N, 27.85 N ms over 0.049 ms, 915.7 N at its peak) and on the barrel's roof (635.7 N, 34.32 N ms over
  0.054 ms, 1019.0 N at its peak), and the rail stands far from where the frame is held, on a post down to the guard.
  The figure is the plate's straight-line answer: read it as "this breaks", not as a bend. A new `lamina.frame`
  warning names two loads moved onto the frame: the roof's push, 4.70 mm (the roof is another layer's, only in the
  physics, so its push is put on the rail under it), and the spring's root, 3.61 mm (through the guide's own base
  block, which stands between the leaves and the frame).
- `launcher/inline`: `lamina.frame` still fails at the same moment, returned to pulled, closing 0.60 mm onto the sear.
  The most the frame bends goes from 13.30 mm to 43.66 mm, at 4.0 ms into the shot, where the shuttle strikes the frame
  for 0.046 ms, between two frames (232.3 N, 10.69 N ms, 474.9 N at its peak); before, the most was at 8.1 ms, a kept
  frame's 122.0 N contact. The finding now says the slide's push was moved 0.61 mm onto the frame (under two cells: no
  warning).
- `launcher/action`: no `lamina.frame` finding before or after (it isn't fired), and nothing else moves.

## 0.11.0: A lamina's geometry can no longer be led to read another file by an option set on every object; The README says snapPin only draws, and where its check is; Torques in N·mm in every model, a buckling check on the slider-crank's joints, and rules materials read as they are

### Fixed

- Security: the plane geometry that lamina mechanisms and folded sheets use started manifold-3d's loader with no
  options, so the loader made a plain object and looked up its options (among them `locateFile`, where its `.wasm`
  file is) on `Object.prototype`. Code in the same process that set `Object.prototype.locateFile`, such as a design in
  cad's sandbox, could make it read any file it was allowed to read in place of its `.wasm`, and see the bytes. The
  loader is now given an options object with no prototype, so nothing is inherited, and it is loaded once, even when
  two mechanisms ask for it at the same moment (cad's sandbox loads it before a design runs). Nothing changes in what a
  mechanism builds; no printed size moves.

- `snapPin`, passed on unchanged from `@rulecad/fixings`, draws a snap pin and checks nothing. The README now says so
  and points to `snapPinModel` (or fixings' `pinModel` by name) for the halves' strain. In a rulecad design, `cad
  check` now holds each pin drawn with `v.flexures.snapPin` to the same limit as a pin named in a fit.

For someone upgrading: nothing changes in what the package draws or works out. No printed size moves.

### Changed

- `sliderCrankModel`'s and `fourBarModel`'s `torque` and `gripperJawsModel`'s servo `torque` are now in N·mm, as the
  clutch and every other model already were (issue #493), and the slider-crank's `force(deg, torque)` takes N·mm. The
  slider-crank took N·m beside the clutch's N·mm, so a figure moved from one to the other was a thousand times out with
  every check passing. A torque under half a N·mm, which shows as 0 N·m, is refused by every model that takes one (`splitToothGearModel`'s
  `torque` too), with
  the code `flexure.torque`, as a figure in N·m given by mistake. The findings say torque in N·mm.
- Every model reads a material from `@rulecad/rules` as it is: a rule set's `{ modulus, poisson }`, or the rule set
  itself, is read as `{ E, nu }` through `@rulecad/fea`'s `material()`, so `leafModel(spring, plaRules)` works where it
  refused "the material needs a modulus E". `flexureMaterial` takes the rule set itself too. A material that gives the
  modulus both ways, differently, is refused by name. `materialOf` and `need` give back the material as the models read
  it, a new object with E and nu set beside modulus and poisson, not the object given.

### Added

- `sliderCrankModel` checks the coupler's push against each joint's flexure buckling (`linkage.buckle`): Euler's
  4π² E I / l² for a strip held from turning at both knuckles, taken as carrying the push along it. Under half of it
  passes, under all of it warns, over it fails, so 200 N·m given as 200,000 N·mm (14,750 N on a 6 mm joint that buckles
  at about 870 N) fails.
- Upgrading: multiply the servo's and the crank's torque by 1,000 (an SG90's 0.1765 N·m is 176.5): figures given in the
  old unit now differ by 1,000, and one under half a N·mm is refused. A slider-crank driven hard enough to buckle its
  joints now fails. No printed size moves.

## 0.10.0: flexures touch their root body and each other; a lamina's bodies are checked for strength in the shot

### Changed

- In a lamina's physics a flexure now touches the body it is rooted on, past its root, and the other flexures. Before,
  a flexure's beam was tested only against bodies other than the two it joins, and never against another flexure: a
  block of frame 0.33 mm above a leaf, in the way it bends, left its force at 0.09 N, as if it were not there; now the
  leaf presses on it and the force is 0.38 N. Two springs that cross as they move now push on each other. What sits
  against a flexure's root at rest, closer than half the gap, is the root and not a contact. Pairs of flexures far
  apart are passed over by their boxes, so a mechanism with nothing new touching runs as before.
- The beam solver now judges whether a step has settled beside the contacts' pushes and the hand's pull, not only
  against a fixed small force: a spring pressed on a sharp corner of the frame settled in 3.6 s instead of 27 s, with
  no step left unsettled.
- Not yet: the body at a flexure's far end. The kit's in-line launcher's spring arms press on the pusher between them
  as it is drawn back (5 to 9 N in the physics); counted, that changes how the pusher cocks and catches, and the
  trigger pull and the shot no longer settle. Until it is known whether the arms really rub the pusher, that contact is
  left out, as before.

In the kit's own examples: the wave mechanism's spring now bears on its frame near its root (its force peak 0.486 to
0.490 N, strain 0.46 to 0.47%; it already failed `lamina.room` there); the in-line launcher's shot leaves with 10.7 mJ
instead of 10.8, and its frame check (a fail before and after) now finds its worst moment as the trigger is pulled
(13.3 mm) rather than in the shot (10.6 mm); the latch and the flat launcher each lose one step the solver didn't
settle. The in-line launcher's physics took 377 s instead of 659 s.

For someone upgrading: force curves, latch holds, shot speeds and the strain checks change for designs whose frame
sits in a spring's way near its root (flooded frames) or whose springs meet each other as they move; such a design
that passed may now fail. No printed size moves.

### Fixed

- `lamina.body` now checks each rigid body during the shot of a design that fires, as well as at each step of its
  planned motions. Before, a body was loaded only at the planned steps, so a part that strikes its stop as it fires (a
  pusher's lip on a stop, a disc on a nose) passed however thin it was: a pusher whose 0.6 mm lip strikes a stop half a
  millimetre past rest read 0.01% strain, from the hand drawing it back; it now reads about 21% in the shot, 2.5 ms after it
  lets go, and fails. The finding says when: 'in the shot from drawn, 2.5 ms after it lets go', and carries `shot:
  true`.
- The shot is read at the moment the most strikes each body, at the moment each thing that strikes it does so hardest,
  and at its end. A blow is often shorter than the 0.3 ms between the shot's frames, so the physics now keeps, for each
  moving body, its moment of most force between each two frames (`fire.peaks`).
- In the shot, only what strikes a body loads it (the finger on a trigger is checked in the steps before the shot), and
  the body's own mass pushes back as the blow stops it and turns it, so a blow is borne by the body's weight in motion
  rather than where it is held; a body on a guide (`parallelGuide`, `compoundGuide`, `foldedGuide`) and on no pin is
  kept from turning by the guide, which bears the blow's turn. The strain within a millimetre
  of where a blow lands is not read (the plate takes the blow on one point, where a real one spreads over the faces that
  meet), and how far a body bends in the shot is not set against its spring's travel. Without these, the 200 N blow of a
  disc on a solid pusher's nose read over the limit. Planned steps are checked as before.

For someone upgrading: a design that fires may now fail `lamina.body` where a part strikes its stops; thicken the part
the finding names, or let the springs bring it to rest rather than a stop. A shot's physics runs a little longer (a
measure of each body at each frame). No printed size moves.

In the kit's own examples (`examples/bench`, launcher): the flat launcher's pusher now fails in the shot, 8.0 ms after
it lets go, struck by the frame with 1934 N; the in-line launcher's shuttle, slide and sear fail in the shot. Both
launchers already failed other checks.

## 0.9.0: snapPin, passed on from fixings, draws a solid root

### Changed

- `snapPin`, `snapSocket` and `snapPinModel` are still @rulecad/fixings' own, passed on here, and they change with
  it: a snap pin's slot now ends 1 mm above its foot unless `slot` is given, so solid plastic joins its halves, and
  a `slot` that would run into the foot is refused. **Printed sizes move** for a pin drawn without a `slot`: the
  split is shorter (7.8 mm from the tip on a 4 mm pin with a 6 mm shaft, not 12 mm); the outside is the same.
  `snapPinModel` needs the shaft's `length` or the `slot`. See fixings' note for the strain the halves are held to.

## 0.8.0: every flexure is drawn as a closed solid; laminas flag slender lips, check spring room without physics, and warn on unsettled solves; The README's worked weights follow PLA's corrected density; print checks refuse printer values that are not numbers, the kirigami neck's strain is the converged mesh's, and shapeCurve refuses a bad job

### Fixed

- Most flexures were not closed solids: JSCAD's unions of the blocks and leaves they are made of left seams where one
  piece met another part way along an edge. Manifold refused them as "Not manifold" (a design on the manifold engine
  fell back to JSCAD), and slicers had to repair them. Every solid the package draws with JSCAD's booleans now has its
  seams joined (a copy of `@rulecad/shapes`' `seal`), so each is closed: checked edge by edge at the sizes the
  package's own tests draw them, and read by Manifold without a fallback.
- A parallel guide with shaped leaves (`taper` or `fillet`) had real holes: the union lost slivers along the tapered
  faces, about 1.2 mm³ in the README's guide. Its blocks and leaves are now drawn as one outline, the window between the
  leaves a hole in it, and stood up together; its volume is now the leaves' profile exactly.
- The gripper's rounds overlap the parts they join by a hundredth of a millimetre, where laid edge to edge the union
  could pinch a corner to a line four faces shared.
- `snapPin` and `snapSocket` (from `@rulecad/fixings`) are closed solids too.

For someone upgrading: the meshes change (cached builds and dimension diffs move). The shaped parallel guide gains the
slivers it had lost, a few hundredths of a millimetre along its leaves; no other printed size moves.

- The free-end check (`lamina.rigid`) skipped any thin piece of a body or the frame smaller than 9 mm², so a hook
  lip 1 mm thick and 8 mm long, or 0.6 mm and 3 mm, passed, though such lips snapped in test prints. A thin piece now
  also counts as an arm when it is slender: it reaches out of the thick of the part at least half of `check.rigid`
  (1.5 mm), and more than twice its width (its area over that reach). A point sharper than about 45° is slender by
  that measure too. Nibs, short every way, stout points and the slivers rounding leaves at square corners are still
  left alone.
- With the physics off (`physics: false`), nothing checked a flexure against the frame it bends past, so frame in a
  spring's way passed. `lamina.room` now checks each flexure in the planned frames, bent as the kinematic model draws
  it: what it runs into warns (that bend is an estimate, near a plain leaf's and far from a folded spring's), and a
  clear run says what it rests on (information). The same happens when the physics has nothing to solve as beams.
- The physics never looked at whether the beam solver settled at each step, so a force curve, a strain pass, a hold or
  a shot could rest on an unsettled step with no word of it. A step that doesn't settle is now taken again in 2, 4 and
  8 smaller steps; one that still doesn't warns (`lamina.solver`), and where a hold (`lamina.held`), a flexure's most
  strain (`lamina.beams`) or the start of the shot (`lamina.fire`) rests on one, `lamina.solver` fails.

- The README's tables give each worked example's weight at PLA's data-sheet density, 1.24 g/cm³ (the kit's `pla` set
  gave 1.26): most read about 0.1 to 0.7 g lighter. The code is unchanged; a part's grams follow the material you pass.

Upgrading: nothing to do. No printed size moves.

- Every print check in flexures (`printable`, `kirigamiFindings`, `latticeFindings`, `tubeFourBarFindings`,
  `coneFourBarFindings`, `splitToothGearModel`'s printer and `lamina`'s) worked out the thinnest wall from the printer
  without checking it was a number. Handed the X1C's rule as written (`wall_min: 'line * 2'`), a flexure 0.3 mm thick
  came out as a warning on 0.71 lines, where it is too thin to print; handed an empty printer, it said "NaN lines".
  Each now refuses a printer whose `line`, `layer` or `wall_min` (and the gear's `gap`, the cone's `overhang`, the
  lamina's `fit`, `support_gap` and `bridge`) is not a number, by name and with what to do: resolve the rule set first.
  The refusal codes are `flexure.printer`, `kirigami.printer`, `lattice.printer`, `developable.printer`,
  `gear.printer` and `lamina.printer`. cad works the rules out before a design sees them, so designs checked with cad
  are not affected.
- The kirigami neck's peak strain was tabulated on a mesh too coarse for it (25 cells across the neck), which read it
  1% to 2.6% low. The strain column is now from 40 cells, where it has settled: at r / w = 1 it is 0.2991 a radian,
  was 0.2967. So `neckHingeModel` and `rotatingSquaresModel` give a little more strain for a turn and a little less
  stretch at the limit (the README's sheet: 0.93 mm still, 2.40° at each neck, was 2.42°), and a design at the edge
  of the limit can tip from pass to warn, or warn to fail. The stiffness is unchanged.
- `shapeCurve` searched whatever it was given. It now refuses a job it cannot search, by name (`curve.job`), before
  any search: an end that is not a point, a room upside down, a thickness or width range the wrong way round, a travel
  of 0, no energy, a margin over 1, a material without its modulus and strain limit.

### Added

- `physics.iterations`: the most Newton iterations the solver takes at a step (default 80, as before).

Upgrading: a body or frame with a slender lip or a sharp point gains a `lamina.rigid` warning; a design with
`physics: false` gains a `lamina.room` finding (information, or a warning where a flexure looks to run into the
frame); a lamina whose solve didn't settle somewhere gains a `lamina.solver` warning, or a failure where a hold, a
strain or a shot rests on that step. A run where a step didn't settle at first is slower, as it is tried again. A step
that settled at first is as before; one that settles in smaller steps takes that balance (its force and strain can
move a little: the review's 30 mm leaf gave the same 0.70 N and 1.48%); one that never settles keeps its first try.
No printed size moves.

- `printerOf(what, printer)`, the printer check every print check here uses, for a print check of your own: it
  gives `{ line, layer, wall }`, wall being `wall_min` or two lines.

Upgrading: hand the print checks the printer's values worked out (numbers in mm), not its rule set's text. A
JavaScript caller passing unresolved rule text now gets a refusal instead of a warning. No printed size moves.

## 0.7.0: the slip clutch reports a slip torque each way, thick-walled lattices warn, and cone four-bars check link clearance; the README says the holds coupon comes with cad coupons; a flexure's material is checked once, and every strain verdict follows one rule

### Fixed

- `slipClutchModel` reported one slip torque, from an arm pushed straight in. Up a flank the ring also pushes each
  bump along the bore, and a curved arm bends under that push too: one way it fights the lift and the other it helps
  it. The model now solves each arm's lift with that push on its tip, both ways, and reports `torque`, `lift` and
  `push` as `{ forward, back }`. Forward is the hub turned the way its arms run from root to tip (anticlockwise seen
  from above). `clutch.torque` judges the smaller torque, and `clutch.solver` warns when either solve does not
  settle. The README's clutch slips at 133.6 N·mm forward and 50.7 N·mm back, where it said 73.5 both ways, so the
  30 N·mm it must carry now warns (1.69 times, under the twice it asks) where it passed. `strain` is the more
  strained way's (0.65%, was 0.55%); `stiffness` is still the arm pushed straight in.
- On a steep flank or a long arm the push along the bore can hold a curved arm out faster than it pushes it in: that
  way the clutch never slips. `slipClutchModel` now says so: that way's `torque`, `lift` and `push` are `Infinity`
  and a new finding, `clutch.lock`, fails, asking for a shallower flank, a shorter sweep or a slipperier material.
  The README's clutch with 55° flanks locks forward, where one torque of 209.5 N·mm both ways once passed it.
- `coneFourBarModel(...).at(turn)` now gives `gap`, the least distance between links that are not joined, less a
  wall, as the tube four-bar's does, and `coneFourBarFindings` checks it (`developable.gap`, at least
  `clearance`, 0.3 mm by default, as a fifth argument `{ clearance }`). A cone design whose links run into each other
  at its turn used to pass; it now fails.

### Added

- `latticeCell` returns `findings`, and `latticeFindings` gives a new one: `lattice.slender` warns when the walls are
  thicker than a quarter of the slanted walls' length (t / l over 0.25), past which the cell's thin-wall figures
  (Gibson and Ashby) are rough, and points to `latticeBlockModel`. It passes below.

Upgrading: code that reads `slipClutchModel(...).torque`, `.lift` or `.push` as a number now gets
`{ forward, back }`: take `Math.min(c.torque.forward, c.torque.back)` for the torque it holds both ways. Some clutch
designs that passed `clutch.torque` now warn or fail, steep-flanked ones can fail `clutch.lock`, thick-walled
lattices gain a warn, and some cone four-bars now fail `developable.gap`. No printed size moves.

- `materialOf(what, material)` checks a flexure's material for every model that judges a strain. It refuses, by the
  model's name and with what to do: a material with no `strainLimit`; a `strainLimit` of 0.5 or more ("strainLimit is
  a fraction: 0.02 for 2%"); and a modulus `E` outside 1 to 300,000 MPa, or one that is a plastic's or a metal's
  given in GPa: under 20 with a limit under 5%, or under 250 with a limit under 1% ("E is in MPa: 2680 for PLA, not
  2.68"). A soft plastic in MPa, a polythene at 200 with a limit of a few percent, is taken. `flexureMaterial(rules)`
  always makes a material it takes.
- `strainVerdict(strain, limit)`: the one rule every generator now judges a strain by. It passes at a margin of 2 or
  more (the strain at half the limit or less), warns from there to the limit, and fails over it. A strain the sums could not
  work out (not a number) fails.
- `xyThetaStageModel(p, material, { travel: [x, y, turn] })`: the travel the design asks (mm along x and y, degrees
  about z) gives a `flexure.strain` verdict. With none, `flexure.strain` warns that the strain is not checked.
- Every lamina result has an info finding, `lamina.limit`: the strain limit is for a part bent and held, with no
  fatigue or creep modelled.

### Changed

- "Where snap pins live" says the holds coupon is added to your workspace with `npx cad coupons`; it named a path in
  the repository's bench example, which a workspace made by `npm create rulecad` does not have. Nothing the package
  draws changes.

- Refused now, where they once passed every strain check: a strain limit given as a percent (2 for 2%) or a modulus
  in GPa, in every model that judges a strain (the four-bar, slider-crank, bridge, rhombus and lever amplifiers, the
  tilted, buckled, tristable, Young and tensural bistables, the balanced strip, the force gauge, the slip clutch, the
  split-tooth gear, the gripper jaws, the Kresling tube, the butterfly pivot, the rolling joint, the xy-theta stage,
  the waterbomb, the Miura and Kresling sheets, the curved and balanced cells, the neck hinge, the rotating squares,
  the lattice block and cell, the tube and cone four-bars, `foldCheck`, `lamina`, `printable`, `kirigamiFindings`,
  `latticeFindings`, `tubeFourBarFindings`, `coneFourBarFindings`, and every model that checks its material's modulus
  through the kit's size check, the XY stage among them). The findings functions and `printable` read only the limit,
  so a material given there without `E` is still taken. The refusal's code is `flexure.material`
  (`fold.material` for `foldCheck`, `kresling.material` for the Kresling tube, and the sheet, cell, lattice and
  developable models' own: `kirigami.material`, `cell.material`, `lattice.material`, `developable.material`).
- `foldCheck` refuses a material with no `strainLimit`, as `fold.material`: it used to leave out `fold.strain`, so a
  hinge folded to 9.4% passed. `xyThetaStageModel` needs one too.
- The one margin rule moves levels. These used to pass anywhere within the limit and now warn when the strain is over
  half the limit: the four-bar, the slider-crank, the bridge, rhombus and lever amplifiers, the tilted and buckled
  bistables, the tristable, the balanced strip, the gripper jaws' `flexure.strain` (without a printer), the Kresling
  tube (`flexure.strain` and `kresling.stretch`), the waterbomb, the butterfly pivot, the rolling joint and the
  curved cell (and so the balanced cell). The
  clicks, the force gauge, the slip clutch and the split-tooth gear already judged this way. `foldCheck`, `lamina`,
  `printable` and the sheet, lattice and developable findings, which check a travel the design gives, still pass
  anything within the limit.
- The four-bar and the slider-crank swing by default to where the most strained flexure sees half the limit (it was
  0.8 of the swing the limit allows), and the bridge, rhombus and lever amplifiers push by default to where their
  flexures see half the limit (it was 0.8 of the limit's stroke), so a design left at its default passes.
- `flexureMaterial` takes a rule set's `flex_strain` under 0.5 (it took up to 1), the same cap `materialOf` holds to.
- The README's examples build PLA with `flexureMaterial` from the kit's rule set (a limit of 0.97%, not the 2% they
  used), and their figures and verdicts are the code's: in that PLA the bistables and the tristable fail
  `flexure.strain`, and the gauge, the clutch and the gear warn.

Upgrading: build materials with `flexureMaterial(rules)`, or write the limit as a fraction and E in MPa. Give
`foldCheck` and `xyThetaStageModel` a material with its `strainLimit`, and `xyThetaStageModel` the `travel` to check.
A four-bar, slider-crank or amplifier left at its default travel now swings or pushes less, so the torque, force and
travel figures it reports at that default move; give `travel` or `input` to keep yours. No printed size moves.

## 0.6.0: simulate's documentation lists only what it reads; the frame check of a flat flexure design also loads the frame during the shot, and leaves out springs on loose frame pieces; laminas check the strength of every rigid body under what pushes on it; needs Node 22.13 or later, the version the kit is tested on

### Changed

- `simulate()` no longer lists a `force` option: it never read one. The most a hand pulls or pushes is read by
  `lamina()` from `physics.force` in its spec, as before. Its documentation was also written twice; it is now once,
  above the function. A comment in bent.mjs that described a second, finer solve the code does not do now says what it
  does: one solve, with lamina deciding whether the peak sits in a sharp corner. Names set and never read are gone,
  and an unused helper (`nearest`) is deleted. No printed size moves, and nothing a design or a check does changes.

Upgrading: a call that passed `force` to `simulate()` still works, and is the same as before without it.

- @rulecad/flexures now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- `lamina()`'s frame check (`lamina.frame`) now loads the frame during the shot as well as at each step of the planned
  motions: at the moment of the shot with the most force on the frame, and at its end. A disc pressing open the wall
  of its barrel as it flies, which nothing touches at any planned step, used to pass unseen; now the frame is bent by
  its push and every gap to what moves is checked on it, and the finding says when ("in the shot from drawn, 4.2 ms
  after it lets go") and carries `shot: true`. In the shot, the disc is checked where it is then, not where it was put.
- A spring rooted on a piece of the frame the plate does not join to where it is held (a post standing apart in the
  plane, held by straps over and under it) no longer loads the plate, as what pushes on such a piece already did not:
  the plate carried that piece off on nothing and reported a bend that cannot happen. The finding names the springs
  left out, in its text and in `untied`.

Upgrading: launchers and other designs with a `fire` may now get a `lamina.frame` warning or failure from the shot:
stiffen the frame where the finding says, or tie it across. Designs with a spring on a strap-held post lose a bend
that was never there. The frame stage's cache key changes, so it is rebuilt once on the next build. No printed size
moves.

### Added

- `lamina()` gives a `lamina.body` finding for each body. The physics moves a body as one rigid piece, so a catch whose
  hook lip bent past where it yields, or a trigger that flexed instead of its spring, passed every check. Each body is
  now an elastic plate as tall as the print, held where its flexures and pins meet it, loaded by what touches it and
  by the hand at the moment of each step the most pushes on it. Its peak strain over the material's limit fails; a
  body that bends more than a quarter of its spring's travel (and more than 0.05 mm) warns. With the physics off, each
  body says its strength is not checked. Where a member is too thin for the body's grid (a thin lip on a large body),
  its strain is read again on a finer grid round it. The plates are a stage kept between builds. `check.body: false`
  turns it off.

Upgrading: existing lamina designs gain a `lamina.body` finding per body, and thin catches, lips and arms that passed
may now warn or fail: thicken them where the finding says, or round the corner they bend at. A build on a cold cache
takes a little longer. No printed size moves.

## 0.5.18: the lamina frame check loads the frame at each step's worst moment, with what pushes on it

### Fixed

- `lamina.frame` loaded the frame only at the end of each step, and only with the flexures' pull at their roots. A catch on the frame that something rides over, a stop or a wall something presses on, all push on the frame too, and a catch pushes hardest part-way through a step, so a frame that a catch bent shut half-way passed. The frame is now loaded with the physics' contact forces on it as well as the flexures' pull, both at each step's end and at the moment the most bears on it away from where it is held. The finding says which step, how far through it, and what loaded the frame then, with each force in newtons. If you upgrade, a lamina whose frame is pushed onto a moving part by a catch, a stop or a wall now warns or fails `lamina.frame` where it passed: stiffen the frame there, or tie it across. The warning that the frame isn't held where it is loaded now says so of what pushes on it as well as of its springs. A build kept in the cache works the frame stage out again once. No printed size changes.

## 0.5.17: TPU flexures, the Kresling tube, the waterbomb, the cone, a balanced strip; the Young and tensural bistables, split-tooth gears

0.5.16 was never published to npm: its changes first went out in 0.5.17, and are listed here with its own.

### Added

- `kreslingTube`, `kreslingTubeModel` (issue #78): the Kresling fold printed standing in TPU, one piece: a floor, a wall
  of triangles with a panel inside each set back from its creases and sloped 3:1, and a ring on top. The model gives
  each crease's turn from the printed state to the second, the webs' strain, the panels' stretch and the push over the
  barrier, the drawn solid's steepest underside against the printer's overhang, and grams. 6 sides on R 20, 30 tall at
  100°, webs 0.8 by 4: 11.4% at most, 2.19 times under TPU's 25%; 4.68 g.
- `waterbomb`, `waterbombModel` (issue #78): the waterbomb base printed flat (web and panels, as the Miura), its
  symmetric fold with every sector keeping its angle, each crease's fold, strain and pinch, the furthest fold, grams.
- `coneFourBar`, `coneFourBarModel`, `coneFourBarFindings` (issue #78): a four-bar in a cone's wall, its joints on the
  cone's rulings, so a spherical four-bar about the apex; printed on its wide end, the inside its only overhang
  (`developable.overhang`). It is the tube's four-bar as the cone's angle goes to 0.
- `balancedStrip`, `balancedStripModel` (issue #79): a zero-stiffness cell drawn: the buckled switch's strip, its pad a
  ring turning on a disc printed in place, balanced by two leaves on a post (a parallel guide). The strip goes over
  S-shaped at a straight-line negative stiffness, so the pair is flat over 3.11 mm (90 mm strip, PETG) with 0.012 N at
  most, 2.33 times under the strain limit, 19.0 g; the arch's balanced cell wanted 409 mm of leaf for 1.86 mm.
- `flexureMaterial` takes a rule set's `flex_strain` as the strain limit as it stands, and refuses a rubber (strength
  over modulus past 0.5) without one, by name. Stiff plastics are as before.

- `youngBistable` and `youngBistableModel` (issue #76): the Young bistable mechanism of US 6215081, class I (both
  arms fixed-pinned segments in one link), as two prints, a mover and a ground, joined by two filament pins. The model
  turns the coupler in the beam solver with each hub free on its pin: the moment that switches it, the moment back,
  where it rests again (beside the patent's pseudo-rigid-body four-bar), the strain on the way and held over, the air
  over the whole swing (`young.clear`), the pins' holes and the grams. The ground stands on two feet, one at its end
  with a screw hole and one between the pins, so it stands without the screw. Refused by name: arms not on one side of
  the pins' line, hubs too close (or too close for the second foot between them), a pin longer than the stack
  (`youngBistable:`).
- `tensuralBistable` and `tensuralBistableModel` (issue #76): the coupling of US 7126446 with its tensural pivots,
  drawn as a mirrored pair so the pulls through the middle meet in the shuttle. The model gives the stretch c (1 - cos
  α) and the thin segments' tension, by hand and from the solver (`tensural.tension`), the snap, the strain, the
  clearances (`tensural.clear`) and the grams.
- `splitToothGear` and `splitToothGearModel` (issue #77): gear teeth on flexures for a mesh without backlash, on the
  involute of `@rulecad/gears`. Each tooth and gap slit, the gear drawn fuller by a preload; the model gives a half's
  stiffness (Castigliano with shear, checked against the beam solver), the preload's force and strain, the torque held
  with no backlash (2 F rb), how far the two halves' preloads close each slit at rest (shut is a fail,
  `gear.preload`), the force at which the driving half closes its slit (past the hold, by itself: its sibling across the slit is the trailing flank, which has let go), the strain at a
  torque you give against the limit (`flexure.strain`), the halves in printed lines (`gear.halves`) and the mesh's
  contact ratio. The bore is drawn at the size asked; only the teeth are grown by the preload.
- `@rulecad/flexures` now depends on `@rulecad/gears` (for the split-tooth gear's involute).
- `beamOutline`, `spansOf` and `readCurve` are exported from `bistables.mjs` (not from the package) for the new parts.

No printed size moved: the new parts are new, and nothing else's outline changed.

### Printed sizes

No existing printed size moved: the new parts are new.

## 0.5.15: kirigami, developable mechanisms, Kresling and zero-stiffness cells (#78, #79); a tristable, a force gauge and a slip clutch

0.5.14 was never published to npm: its changes first went out in 0.5.15, and are listed here with its own.

### Added

- `rotatingSquares`, `rotatingSquaresModel`, `kirigamiFindings` (issues #78 and #79): a kirigami sheet of rotating
  squares, printed flat in one piece, which stretches both ways at once (Poisson's ratio -1). The model gives the
  in-plane modulus, the pull and stretch with large turns counted, the stretch at the necks' strain limit, and grams.
  The same cell is the chiral lattice of rotating squares.
- `neckHingeModel` and `neckFE`: the one-sided notch hinge between a slot's round end and another slot's straight
  side, its stiffness and peak strain tabulated from the kit's own plane-stress finite elements (r / w from 0.5 to 6);
  `neckFE` regenerates any row.
- `tubeFourBar`, `tubeFourBarModel`, `tubeFourBarFindings` (issue #78): a developable four-bar in a tube's wall, printed
  standing in one piece with living hinges whose axes run up the tube. The model gives each hinge's turn and strain,
  the input's torque, its travel at the strain limit, and how far each link stands out of the tube and in.
  Each hinge bends as its drawn web, the thin middle plus what the pockets' round corners add (`hinge.length`).
- `kreslingModel` (issue #78): the Kresling fold's two stable states in closed form, each crease's fold, the flat
  pattern, the energy and force between the states with the panels taken as bars (an estimate), and the web a crease
  needs for the material's limit.
- The bench has a kirigami panel, `flexures/kirigami`, and a developable tube, `flexures/tube`.
- `curvedCellModel` and `balancedCellModel` (issue #79): the curved-beam cell's force curve from the beam solver, the
  range where its stiffness is negative, and with a positive spring as stiff, the range of travel over which the pair
  holds about the same force (zero stiffness), with the leaves a printed spring of that stiffness takes.

No printed size of an existing part moved.

- `tiltedTristable` and `tiltedTristableModel` (issue #76): two tilted-leaf bistables in series, one piece. The frame's
  leaves carry a stage, the stage's leaves carry the shuttle, so it rests in three places. The model runs the beam
  solver on the drawn leaves, the stage's bar and the frame's bar, and gives every place it rests, the push to each, the
  pull back, the strain, and `tristable.rests` (a fail by name when a pair springs back) and `tristable.order` (a
  warning when both pairs switch at nearly the same push).
- `forceGauge` and `forceGaugeModel` (issue #77, force-sensing beams): a spring balance printed in one piece, a
  platform on a parallel guide with a needle, read against ticks cut in the frame's post. Each tick is where the beam
  solver puts the needle under its force. The model gives the stiffness beside 24EI / L³, the ticks, the strain at the
  range against half the limit, the scale's straightness, the needle's drop, the grams, and a correction factor from a
  measured `calibration`.
- `slipClutch` and `slipClutchModel` (issue #77, clutch elements): a hub with curved arms whose tip bumps sit in a
  ring's notches, printed together a gap apart. The model gives each arm's stiffness from the beam solver beside the
  curved cantilever's EI / r³ (φ/2 - sin 2φ / 4), the slip torque from the snap-fit wedge, the clicks a turn, the arms'
  strain against half the limit, and checks a torque it must carry (`clutch.torque`). A flank that would lock is
  refused by name.

### Fixed

- `forceGaugeModel`: `gauge.ticks` fails whenever the ticks lie closer than two slots, as `forceGauge` refuses to cut
  them. It used to pass any spacing of 1 mm or more, so ticks 1.0 to 1.2 mm apart passed while the drawing refused
  them and the grams came back empty. No printed size moved.
- The `SlipClutch` type's `sweep` reads its real default, 225 / arms (75° for three), not 90°.

### Changed

- `bistables.mjs` shares its leaves' and root blocks' sums between the bistable and the tristable. No printed size
  moved: the tilted bistable's outline is the same (a test holds its volume).

## 0.5.13: the butterfly pivot, the rolling-contact joint, an x, y and turn stage
### Added

- `butterflyPivot`, `butterflyPivotModel` and `butterflyBeams` (issue #74): the butterfly pivot (Henein et al. 2003),
  four blade pairs in series turning about one axis, each a quarter of the way, their drifts cancelling. Printed flat
  in one piece; the base has two screw holes. The model gives the stiffness, the strain, the angle a strain allows and
  the drift from the beam solver, beside one pair's (`pair`). Bad input is refused by name. Block 2's cap over the base
  leaves the gap below the pocket's 2 mm top rounds, so the base's corners keep the gap at the drawn turn (67 mm
  across the frame at the defaults, 15.2 cm³).
- `rollingJoint` and `rollingJointModel` (issue #74): the compliant rolling-contact joint (CORE). Two rollers alike,
  printed standing, and two bands printed flat, each ending in a bead that slides into a roller's pocket. The model
  gives the bands' strain t / 2ρ, the same at every angle, the range (where the drawn outlines first meet), the pull
  a band takes and the grams.
- `xyThetaStage` and `xyThetaStageModel` (issue #75): the three-axis stage, the XY stage with a cartwheel on its
  stage (x, y and a turn about z), one piece printed flat. Its stiffness at the hub includes the guides turning.
- No printed size of an existing part moved.

## 0.5.12: folding sheets and the Miura fold (#78)
### Added

- `letArray` and `letArrayModel` (issue #78): LET joints in series across a fold and in parallel along it. Joints in
  series share the angle, so the hinge folds further for a strain; in parallel they share the moment. The model gives
  the stiffness (m k / n), the strain at a fold, the fold a strain allows, the pinch (where the rigid parts either side
  of a joint meet) and the gap between the panels folded flat.
- `foldSheet`, `foldSheetModel` and `foldCheck`: a sheet of panels joined by LET arrays or living hinges, printed flat
  in one piece and drawn folded at any set of folds (an assembly's pose can set them). `foldCheck` checks each pose on
  the way from flat: every hinge's strain (`fold.strain`), its pinch (`fold.pinch`), and every two rigid bodies apart
  by the clearance (`fold.clash`, `fold.clearance`); a bit of panel that two bands cut off is left out of the print and
  said (`fold.loose`). Two arrays whose joints would meet at a corner are refused (`fold.strips`): they would print
  joined. Bad input is refused by name (`fold.*`, `let.*`). `foldSheet` and `foldCheck` are async: their
  geometry is manifold-3d's.
- `miura` and `miuraModel`: the Miura fold printed flat as panels on a web, its rigid folding (one tilt sets every
  crease), each crease's turn, strain and pinch, and the furthest it folds (`miura.*` refusals).
- The workspace example `flexures/tray` (a tray whose four walls fold up on LET arrays, in PETG) and the assembly
  `flexures/tray-fit`, which shows it flat and folded and checks the block it holds in both poses.

## 0.5.11: pivots, linkages, amplifiers and bistables
### Added

- Compliant linkages (issue #77): `fourBar` and `fourBarModel` (crank-rocker, parallelogram and the other Grashof
  kinds), `sliderCrank` and `sliderCrankModel` (the slider on a parallel guide, every joint a flexure). Each joint is a
  short flexure on the line halfway between its links, rounded into a knuckle on each. The models give the kind, the
  transmission angle, each joint's turn and strain, the crank's torque, the swing the strain limit allows, the
  clearances swept over the swing, the slider's stroke, drop and push for a torque, and the grams, as findings.
  `fourBarModel(...).solve(deg)` runs the beam solver on the drawn flexures.
- Displacement amplifiers (issue #77): `bridgeAmplifier`, `rhombusAmplifier`, `leverAmplifier` and their models: the
  rigid links' ratio (cot α, or b / a), the beam solver's ratio on the drawn flexures, the input's stiffness, the strain,
  the stroke the limit allows, and a fail by name for a bridge pushed past flat.
- Bistables (issue #76): `tiltedBistable` (a shuttle on two tilted leaves, one piece) and `buckledSwitch` (a strip
  squeezed into its frame, two prints), with models whose force curves come from the beam solver: the push that
  switches it, the pull back, where it rests again, the strain on the way, and for the switch its rise, its load on the
  frame and the frame's give. `snapCurve` reads such a curve for any beam system, with other unknowns held where a
  frame is supported. The tilted bistable's model puts its frame's bar in the solver (the frame sat on its blocks),
  reports the same figures on a rigid frame beside them, and warns (`bistable.frame`) when the bar takes over half
  of the pull back; its bar is 20 mm deep by default, because a 6 mm bar lets the roots spread and the part springs back.
- `pivots.mjs`: the drawing, clearances and beam-solver set-up the linkages and amplifiers share.

## 0.5.10: lattice spring blocks (#79)
### Added

- `latticeCell` (issue #79): a honeycomb's or a re-entrant (auxetic) honeycomb's in-plane properties from its walls'
  bending (Gibson and Ashby 1997): Young's moduli along x and y, Poisson's ratios (negative when re-entrant), the shear
  modulus, density, a wall's peak strain for a strain of the whole, and the uprights' buckling stress.
- `latticeBlock` and `latticeBlockModel`: a spring block of those cells between two solid plates, drawn flat with every
  inside corner rounded, and solved as a frame of beams in `@rulecad/fea` for its stiffness, its walls' strain at a
  travel, the force at which they buckle, how its sides move, and its grams. `ends: 'sliding'` lets the walls' ends
  slide on the plates; a wide block of thin walls then comes to Gibson and Ashby's figures, which the tests check.
- `latticeFindings`: walls in whole lines, openings at least two lines (an ordinary cell's narrowest opening measured
  straight across between its parallel slanted walls, cos θ (h + 2 l sin θ) - t, not up y), depth in whole layers, the cells in the bed's
  plane, the strain at a travel against the material's limit and the travel against buckling, as findings in the
  kit's one shape. Bad cells are refused by name (`lattice.angle`, `lattice.cross`, `lattice.thick`, `lattice.size`,
  `lattice.count`, `lattice.ends`, `lattice.material`, `lattice.printer`).
- The bench's `flexures/lattice`: a re-entrant block in PETG, 5.09 N/mm, sized for 5 N with 2.06 times the margin on
  its walls' strain, 3.72 g.

### Printed sizes that moved

- None: the new generators draw new parts only.

## 0.5.7: simple flexures (#73, #74, #75)
No printed size moves: every change is a new generator, and `beamModel` now shares its integration with the pinned
leaf, with the same sums.

### Added

- `spiralSpring`, `spiralPath` and `spiralSpringModel` (#73): a flat spiral (clock) spring, a strip round a hub with
  its outer end in a boss, the ends thickened to twice the strip so the joins' corners stay below the strip's strain.
  The model works out the hub's centre held (Castigliano on the strip as drawn) or floating, and agrees with the beam
  solver within 1%. The README says why a helical spring is the wrong answer on a filament printer.
- `pinnedLeaf` and `pinnedLeafModel` (#73): a stiff link on two corner-filleted pivots, the pinned-pinned leaf.
- `filletHinge`, `filletHingeModel`, `hyperbolicHinge` and `hyperbolicHingeModel` (#74): corner-filleted and
  hyperbolic notch hinges, by integrating the neck's profile as the elliptical hinge does.
- `splitTube` and `splitTubeModel` (#74): a slotted tube printed standing, a torsion pivot, with a warning that its
  twist shears the layers.
- `xyStage` and `xyStageModel` (#75): two parallel guides in series at right angles, each axis's stiffness, the
  stiffness along the leaves and each axis's stray.
- `ports` and `models` know the spiral spring, the pinned leaf and the two new hinges, so `report` and `lamina` take them.
- A spiral spring takes 1.25 turns or more (with fewer, its thickened ends lie side by side and the coils overlap at
  a pitch the 1.5 × thickness rule allows), and its model's `gap` is measured on the outline as drawn.
- In a `lamina`, a spiral spring's hub turns in place: the finite-element peak says so (info) instead of failing on a
  push with no direction, and a `lamina.coils` warning says the coils' closing as it winds is not checked.
- Bad input refused by name: `along`, `across` and `slot` are now checked as sizes (an elliptical hinge or LET joint
  given 0 there is refused instead of drawing nothing).

## 0.5.6: compliant gripper jaws (#77)

### Added

- `gripperJaws` and `gripperJawsModel` (issue #77): two jaws, each on a parallel guide, resting closed and opened by a
  servo's double horn turning between their bars. The springs grip, so the gripper holds with the power off; each
  guide stops both ways on a tongue in a slot in its fork. The model gives the horn's stroke and push, the servo's
  margin against the springs, the grip on an object by its width and what that holds, the stops against the leaves'
  strain limit (the servo driven on past open at its full stall torque, turning the horn until the stops hold it or
  through to its toggle at 90°, each bar bending between its tip and its fork; it warns when the stops hold with less
  than the margin asked and the toggle's travel is past 0.8), the leaves' print findings and the grams, as findings in the kit's one shape, with `at` for building a
  palm round it. Bad input is refused by name before any sums. The README compares it with the arm's hand-built
  gripper, and the workspace example has both (`arm/gripper`, `arm/jaws`).

### Printed sizes that moved

- None: the new generator draws new parts only.

## 0.5.5: the annular snap in fixings, named in the README (#76)

### Docs

- The README says where the annular snap of issue 76 lives: in `@rulecad/fixings` (`annularSnapModel`,
  `annularBead`, `annularGroove`), since its job is to hold a lid on its box. No code changed here.

## 0.5.4: no import loops (#278)

### Fixed

- Loaders without cycle support, such as the JSCAD web app's, now load this package. Its modules imported each other
  in a loop (issue #278): Node links such a loop and runs it, but a loader that caches a module only once it has run
  loads it again and again until the stack runs out (`RangeError: Maximum call stack size exceeded / failed loading
  module ...`).
- The flexures themselves moved from `flexures.mjs` to a new `core.mjs`, which `compose.mjs`, `physics.mjs` and
  `lamina.mjs` import. `flexures.mjs` now only re-exports. `lamina()` hands itself to the flooded-frame solver instead
  of `flooded.mjs` importing `lamina.mjs` back, and the stage timer moved to `cache.mjs`. Every export keeps its name
  and behaviour, and no printed size moved.

## 0.5.3: snap pins move to @rulecad/fixings (Fixings 4)

### Changed

- `snapPin`, `snapSocket` and `snapPinModel` now live in `@rulecad/fixings`, which holds everything whose job is to
  hold two parts together. This package re-exports the very same functions from there, so code that imports them
  from `@rulecad/flexures`, or calls `v.flexures.snapPin` in a design, keeps working unchanged.
- This package now depends on `@rulecad/fixings`. Fixings never imports this package, so there is no cycle.
- `snapHook`, the ratchets, `pinJoint`, the travel and angle stops and everything else that bends as its job stay here.

### Printed sizes that moved

None. The launcher's pins, the joints sampler's pins and the gears tensioner's frame were built before and after the
move and are byte for byte the same.

### What a workspace should change

Nothing is required. A new design is better served by `v.fixings.pin('snap pin 4x6')` and
`v.fixings.pinHole('snap pin 4x6')`: the pin is named, its socket takes its clearance from the printer's rules, and
an assembly's fit can name it so `cad check` finds its sockets and `cad list` counts it.
