# Changelog: @rulecad/shapes

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a hole's diameter, a seat's depth, a part's outline). Each release says whether any printed size moved, and
why.

## 0.11.0: the manifold engine runs on manifold-3d 4; every refusal carries a code, the field and the value

### Changed

- **`ops('manifold')` needs manifold-3d 4.** The package's optional peer is `^4.0.0`, no longer `^3.5.0`. On version 3 it
  is refused by name (`engine.missing`), with the command that puts it right: version 4 joins the corners of a mesh
  another way, so version 3 would leave every boolean to JSCAD without a word.
- The same solids come out, some with fewer triangles. No printed size moves. A stray corner that version 3 left on a
  curved face could read as a tip starting in mid-air (`print.island`, and `inplace.support` where parts print in place).
  Version 4 does not leave that one, so one of the kit's own designs, a shoulder printed in place, loses the
  warnings and the failures nine of them gave: no layer of it starts in mid-air.
- A boolean of two solids whose faces lie flush seldom leaves a film with no thickness there. Version 3 mostly did. The
  film adds to the solid's area and not to its volume, so an area or an overlap's depth measured from it can move:
  cad's depth of an overlap reads deeper, and truly, beside flush faces.

Upgrading: in a workspace that lists manifold-3d, install the new version in the same command as the kit's, `npm install
@rulecad/cad@latest manifold-3d@4`. A plain `npm install manifold-3d` stays on version 3 where package.json says `^3`. Do
not put version 4 under an earlier version of this package or of `@rulecad/flexures`: npm lets you, and their checks
then miss faults.

- A helper handed nothing where it reads an object (`slab()`, `shaftBore(5, null)`) refuses it by name with
  `shapes.input`. It stopped with a JavaScript error, such as "Cannot destructure property 'width' of 'undefined'".
  `cut`, `fromOutlines`, `optimisedOutline` and `optimisedSolid` say what they take in the same way.
- An option JSCAD could not draw with is refused by its name: `at`, `segments`, `crushRibs`' points and directions,
  `nutTrapCut`'s `fit`, `depth` and `flange_thickness`, and a `text` of infinite height or stroke. Each stopped with
  JSCAD's own error, which carried no code. The words stay JSCAD's for `at` and `segments`.
- Slopes that leave no face on a `slab`, `shell` or `lid` are refused as `shapes.fit`, by the slope's name. The message
  was `rectOutline`'s, about a size nobody gave.
- Some wrong inputs that were drawn are refused: `beltComb`'s `at` that is no list, `rectOutline`'s sizes as texts
  (with a bevel), `crushRibs`' points as texts, and `nutTrapCut`'s `fit`, `depth` or `flange_thickness` as a text or
  (the last two) below 0.
- Where a message said "got null" for NaN or Infinity (`gabled`, `crushRibs`, `anchor`), it says which it got.
- `fromOutlines` refuses a text. It drew a shape of its letters, which was no shape at all.
- The type declarations of `rectOutline`, `slab`, `shell`, `lid`, `vents`, `countersinkCut`, `teardropHole`,
  `nutPocketCut`, `crushRibs` and `wallOpening` say a size is a number. They said `any`, and asked for options that may
  be left out.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Added

- **Every refusal carries a code.** What a helper refuses now carries a `code`, the `field` refused and the value it
  `got`. `shapes.input` is one thing given wrong: a size missing, below 0 or not a number, or a name that is not one.
  `shapes.fit` is sound sizes that do not go together. `engine.gap` carries a field and a value too. The words are
  the same (#1002).

### Printed sizes that moved

- None.

## 0.10.1: every export described; homepage on the docs site; the README example loads its screw set; a written stability policy

### Fixed

- `scale` (JSCAD's, passed on) and `codes` say what they are in their JSDoc. Every export now has a sentence of its
  own on the package's new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its
  JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/shapes/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README's nut-trap example now loads the M3 rule set (`await load(['m3'])`) before it draws, because
  `@rulecad/fixings` reads its rule sets when asked (#509).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

## 0.10.0: Solids and outlines typed by name; Finding codes listed with their meaning and fix; The names other libraries use for another thing are renamed; README examples run as written; shaftBore() and plainBearing() are typed with their what option

### Fixed

- The shape functions that gave a bare `object` now give a `Solid` (a JSCAD geom3) or an `Outline` (a JSCAD geom2),
  as `@jscad/modeling`'s types name them, with the numbers some carry beside them (`bearingSeat`'s `.seat`, a bore's
  `.bore` and `.clearance`, a plug's `.overmould`). Both types are exported from `@rulecad/shapes`.

Upgrading: nothing to do in JavaScript. TypeScript code that read these as `object` now sees them typed. No shape
changes, and no printed size moves.

- Every example in the README now runs as written: each imports what it uses (`extrudeLinear` came from nowhere), and
  those that read rule sets get them as plain values in four lines (`resolve` from `@rulecad/variables`), shown in a new
  section, "The kit's rule sets as plain values". The bearing seat reads `v['bearing-608']` (the set's name; the README
  said `v['608']`), and `ops()` is shown with `await`, as it returns a Promise (#431).

Upgrading: nothing to change; no printed size moves.

- `shaftBore()` and `plainBearing()` are typed with `what`, the name their messages start with (a caller's own, as
  a motor's bore gives it): they read it all along, but their types left it out, so the published types failed to
  compile in a strict TypeScript project.

For someone upgrading: nothing changes in what the package does, and no printed size moves.

### Added

- `@rulecad/shapes/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

Six names here meant one thing and another in a second library (#490), so each is renamed for what it draws here:

- `countersink` is `countersinkCut`, `nutPocket` is `nutPocketCut` and `nutTrap` (a lead-screw nut's pocket) is
  `nutTrapCut`: @rulecad/fixings' `countersink`, `nutPocket` and `nutTrap` take a thread by name.
- `beltClamp` is `beltComb`: @rulecad/frames' `beltClamp` draws a clamp from its model.
- `outline` is `rectOutline`: @rulecad/frames' `outline` is a profile's section.
- `size` is `planSize` (an outline's or a solid's size in plan): @rulecad/flexures' `size` is its sizers.

Their refusals name the new names.

Upgrading: the old names still work for one more release and are the same functions; move to the new ones. No
printed size moves.

## 0.9.2: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now makes the block the legend is cut into, so it runs as pasted; the repository's browser
  test runs it in headless Chrome. Nothing in the package's code changed, and no printed size moves.

## 0.9.1: follows @rulecad/variables 0.8.0

### Changed

- Takes @rulecad/variables 0.8.0.

## 0.9.0: plug() draws a cable's plug to check a port against; where wallOpening's at sits

### Added

- `plug(set, { at, into, length })`: a cable's plug pushed home in its socket, from a connector's rule set in
  `@rulecad/rules` (`usb-c`, `usb-a`, `micro-usb`, `barrel-jack-5-5`), as a reference solid to fit a case's port
  against. `at` is the centre of the socket's mouth and `into` the way the plug goes in: the metal shell runs on into
  the socket, the overmould (the moulded grip) back out of the mouth. A port placed wrong then fails `cad check` by
  the fit, where before every check passed it.

### Changed

- The README and `wallOpening`'s own notes now say that `at` is the opening's centre, not its bottom edge, and that a
  roof wider than the printer's bridge rises a further `(width - bridge) / 2` above `height / 2`, with a worked figure.
  The code is unchanged, and no printed size moves.

## 0.8.0: The Manifold engine can no longer be led to read another file by an option set on every object; Enclosure helpers refuse bad sizes by name; text draws any word; dovetail slots leave the full gap

### Fixed

- Security: `ops('manifold')` started manifold-3d's loader with no options, so the loader made a plain object and
  looked up its options (among them `locateFile`, where its `.wasm` file is) on `Object.prototype`. Code in the same
  process that set `Object.prototype.locateFile`, such as a design in cad's sandbox, could make it read any file it was
  allowed to read in place of its `.wasm`, and see the bytes. The loader is now given an options object with no
  prototype, so nothing is inherited, and it is run once: every `ops('manifold')` after the first uses the same
  Manifold, and its `.wasm` file is read only the first time (cad's sandbox loads it before a design runs).
  Nothing changes in what a design builds; no printed size moves. A failure to load manifold-3d is kept: a second
  `ops('manifold')` in the same process fails the same way rather than trying again.

- `shell`, `lid`, `slab`, `vents`, `gabled`, `diamond` and `dovetail` refuse a missing size, one 0 or less, or one
  without end (`Infinity`), with their own name and the size's: a shell without `wall` used to say "outline: NaN × NaN
  mm is not a shape", and `vents` with `count: 0` "wrong number of arguments". Sizes that cannot go together are refused
  too: walls that meet, a floor as deep as the box, a shell's sloped edge that would cut through its wall into the room,
  a lid's lip with no room inside it, a range given high end first, and slopes, rounds and clearances below 0 (a `slab`
  with `bottom: -3` used to draw 6 mm too wide without a word).
- `countersink` refuses a head no wider than its hole, `nutPocket` a hole no narrower than the nut's flats,
  `crushRibs` a `protrude` larger than its `radius` (the rib used to float clear of the wall and print as a loose
  piece) or a `z` range given high end first, and `wallOpening` a `bridge` of 0.
- `text` draws words an object answers to, such as "toString" and "constructor" (they used to draw nothing), and
  writes a number given as `text` as its figures (it used to fail with "input.split is not a function").

### Changed

- `dovetail` slots now leave the whole `gap` square to each sloping flank, where before they left `gap` across, which
  is only 0.71 × `gap` of clearance on a 45 degree flank. A slot is `gap` × 0.41 wider each side than before: about
  0.17 mm each side at a 0.4 mm gap, so existing rails slide more loosely; reduce `gap` to keep the old fit. The rail
  (no `gap`) is the same shape, without the repeated corner its outline had.
- The documents now say what `height` in `text` measures: a capital's lines are `height` apart from stroke centre to
  stroke centre, so a capital stands `height` plus a stroke (no printed size moves).

Upgrading: a design that passed one of these bad sizes and got a shape now gets an error naming the size; give it a
size that fits. Dovetail slots print about 0.17 mm looser each side at a 0.4 mm gap.

## 0.7.1: follows @rulecad/variables 0.5.0

### Changed

- Takes @rulecad/variables 0.5.0.

## 0.7.0: every solid shapes draws is closed, and seal() joins the seams JSCAD's booleans leave; The README names the workspace's engine setting

### Fixed

- Several of the package's solids were not closed: JSCAD's unions left seams where one piece met another part way
  along an edge, so an edge on one side had nothing on the other. Manifold refused them as "Not manifold" (a design on
  the manifold engine quietly fell back to JSCAD for them), printcheck reported holes and points in mid-air that were
  not there (a 608 bearing's seat across a part gave `print.closed`, and the M4 to M8 countersinks across a part
  `print.island`), and slicers had to repair them. Now `countersink` (both ways), `bearingSeat` across a part and
  `lm8uuPocket` are each drawn as one closed outline turned about their axis, or as teardrop sections along it, rather
  than as a union of overlapping pieces; `beltClamp` is its side view pushed out across the belt; `nutTrap`, `shell`,
  `lid`, `crushRibs` and `vents` have their seams joined. Every solid the package draws is checked closed, edge by
  edge, at a range of sizes and every direction it can face, and read by Manifold without a fallback.

### Added

- `seal(solid, { within })`: a JSCAD solid with its seams joined, so every edge of every face has exactly one edge
  running back along it. Corners within `within` mm (default 0.00001, up to 30 times that where it is needed) become
  one, a sliver thinner than that is dropped, and a corner lying on another face's edge is put into that edge. A solid
  with no seams comes back as it was. For a design's own JSCAD unions and cuts that Manifold or a slicer refuses.

For someone upgrading: the meshes of these shapes change (more or fewer triangles, a teardrop's roof now comes to a
sharp point where it was blunted by 0.05 mm), so cached builds and dimension diffs move; no printed size moves.

### Changed

- The README's "Booleans: JSCAD or Manifold" section names the third way a workspace chooses Manifold for `v.ops`:
  `"engine": "manifold"` in its cad.config.json, which @rulecad/cad now reads and a new workspace has. Nothing in the
  package's code changes, and no printed size moves.

## 0.6.0: bores going up from the bed end in a cone, and seats that go through take a thickness

### Fixed

- Going up from the bed (`into: '+z'`), `plainBearing` and `pulleyBore` with no wall, and `lm8uuPocket`'s rod hole,
  ended in a flat roof as wide as the bore (8.5 mm for an 8 mm shaft, 10 mm for an LM8UU's rod), and `bearingSeat`
  with `through` ended its relief in an 18.5 mm roof in a part thicker than its depth and relief. Each now ends in a
  45° cone, as a blind `bearingSeat` does; one that goes through ends in it past the far face.

### Added

- `bearingSeat` and `lm8uuPocket` take `thickness` with `through: true`: the part's thickness along the seat, which the
  relief or the rod's hole runs out of. Left out, it is the depth they ran to before, except for `bearingSeat`
  going up from the bed (below).
- `nutPocket` takes `bridge`: across a part, a hexagon's top flat longer than that rises at 45° from each end to a flat
  that wide. Left out, the pocket is drawn as before.

For someone upgrading: printed shapes move only going up from the bed. A bore going up that stopped inside the part now
has a cone above it, a little more cut away; one that went through has the cone past the far face, in the air, so the
part is unchanged. `bearingSeat` going up with `through` runs to its depth and relief (or the `thickness` given) and
then a cone, where it ran to the seat's depth and the pocket's radius before: give `thickness` for a part thicker than
the seat and relief.

## 0.5.0: an unused name removed; needs Node 22.13 or later, the version the kit is tested on

### Changed

- A name the code never used is gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/shapes now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.4.9: swept parts as regions
### Added

- `regionShape` (and so `optimisedOutline`) takes a region of `rings`: closed outlines solid on their left, holes
  clockwise, as cad gives a part swept past a flat plate. It is cut with its holes open; drawn from its `points`
  alone, the solver's single polygon of all its outlines, it would not be.

### Printed sizes that moved

- None.

## 0.4.8: a part as a region
### Fixed

- `optimisedOutline` leaves a design's part named as a keep or avoid region to the design, as `optimisedSolid` does:
  `regionShape` gives null for one. Before, it was drawn as a circle with no radius, and the build failed.

## 0.4.7: shaft bores in one place
### Added

- `shaftBore(shaft, { fit, across, printer })` and its table `SHAFT_FITS`: the bore a printed part takes for a bought
  shaft, in one place (#307). `slide` is the fit bar's measured D-bore (0.05 mm each side, so 5.2 mm drawn for a 5 mm
  shaft on the X1C), `press` the estimate of -0.02 mm each side, `run` the printer's `fit`, or a gap in mm. Each answer
  says how far its fit is trusted (`kind`). `@rulecad/motors` now reads its bore from here, so the three agree.
- `plainBearing` and `pulleyBore` take `fit` as `shaftBore` does.
- `shaftBore` takes a `hole_comp` below 0, for a printer whose holes come out large, as `@rulecad/motors`' bore always
  has; `plainBearing` and `pulleyBore` now take one too (they refused it). It refuses a `hole_comp` that is not a
  number, or one that leaves no bore, by name.

### Printed sizes

- `pulleyBore` is drawn at the measured slide fit: 5.2 mm for a 5 mm shaft, 8.2 mm for 8 mm (it was 5.3 and 8.3). It
  read the printer's `slip`, a figure across the diameter, as a gap each side. Give `fit: 'run'` for an idler that
  turns on its axle. No example project draws a `pulleyBore`.
- `plainBearing` is unchanged (8.5 mm for 8 mm on the X1C).

## 0.4.6: print-in-place clearances (#162)

### Added

- `ops('manifold').gap(a, b, within)`: the least distance between two solids' surfaces, by Manifold's `minGap`, up to
  `within` mm (#162). cad uses it to check that parts printed in place stand the print gap apart. On the JSCAD engine
  `gap` refuses by name.

No printed size moved.

## 0.4.5: shapes holds no screw size (Fixings 3)

### What reads fixings now

Nothing in this package imports `@rulecad/fixings`: fixings draws with this package's seats, so an import the other
way would make a dependency cycle. Instead every helper takes plain dimensions in mm, and anything named by a thread
(a hole for an M3 screw, the seat for its head, its nut or its insert) comes from fixings, which calls `countersink`,
`teardropHole`, `nutPocket` and `wallOpening` here with the thread's figures. A test holds that fixings' countersink,
nut pocket, side hole and nut slot are this package's helpers given the model's figures, to the last vertex.

### Changed

- `nutTrap(nut, { hole, ... })`: the 3.5 mm default for the screws that hold a lead-screw nut's flange is gone. Their
  hole comes in as `hole` (the hole as drawn, for example `fixings.holeModel('M3', { printer }).diameter`, which
  already has the printer's compensation in it), or else from the nut's own `hole_diameter` or `mount_hole_diameter`
  plus the printer's `hole_comp`. Given neither, `nutTrap` refuses by name. The result carries `.hole`, the screws'
  hole as drawn.
- `nutTrap` reads `flange_width` (the name the `t8-nut` rule set uses) as `flange_thickness`.
- The README says which helpers take screw figures and why, and points to fixings for anything named by a thread.

### Printed sizes that moved

None. Every drawn result is the same solid, vertex for vertex, for every input that worked before: the kit's
`t8-nut` set gives its own `mount_hole_diameter`, 3.5 mm, the figure the old default typed.

### What a workspace should change

- A call to `nutTrap` with a nut that has no `hole_diameter` or `mount_hole_diameter` and no `hole` now fails. Pass the
  screws' hole from fixings: `nutTrap(nut, { hole: v.fixings.holeModel('M3').diameter, printer: v.x1c, at })`, or add
  the nut's own figure to its rule set.
