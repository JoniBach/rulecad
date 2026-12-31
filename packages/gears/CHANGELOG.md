# Changelog: @rulecad/gears

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a gear's tip diameter, a tooth's thickness). Each release says whether any printed size moved, and why.
Releases before this file was started are described in their pull requests on GitHub.

## 0.10.1: follows @rulecad/fea 0.11.0

### Changed

- Takes @rulecad/fea 0.11.0.

## 0.10.0: the README follows the newest edition of PLA's data sheet; every refusal carries a code, the field and the value

### Changed

- The README's example of a loaded pair is read against PLA's 35 MPa (it was 39), so its teeth hold 1.2 times where the
  README said 1.3 (#1101).

Upgrading: nothing to change, and no printed size moves.

- A function handed nothing where it reads a gear or its options (`bevelMesh(a)`, `mesh(a, b, null)`) refuses it by name
  with `gears.input`. It stopped with a JavaScript error, such as "Cannot read properties of undefined". `lewisFactor`
  refuses what is not a number of teeth in the same way.
- `spur`, `internal` and `rack` given no module refuse the module. They refused the chamfer, which is worked out from it.
- `bevelMesh` given a second gear with no teeth refuses its `teeth`. It refused `mate`, which nobody gave.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused and the value it
  `got`. The words are the same (#1002).
  - `gears.input`: a parameter missing, out of its range or not one of its names.
  - `gears.fit`: sound parameters that make no gear, pair or gearbox together, as teeth that would be undercut.
  - `gears.kind`: not a gear's model, or a gear of a kind the function does not take.
  - `gears.grid`: `toothStress` given too few cells to load the tooth.

### Printed sizes that moved

- None.

## 0.9.0: every export described; homepage on the docs site; every gear kind in one table; racks, worms and rings drawn to the print tolerance; a written stability policy

### Fixed

- `codes`, the finding codes in `@rulecad/gears/codes`, says what it holds in its JSDoc. Every export now has a
  sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- A worm's thread keeps within 0.01 mm of the true one. It had 90 points a start and 72 slices a turn whatever its size,
  and strayed 0.027 mm at module 1 on the rack's own flanks, and more on a bigger one. A 20 mm worm of module 1 with a bore goes from 126,960
  polygons to 52,284, and builds in a fraction of the time (#881).
- The rim of a ring gear keeps within the tolerance of its circle. It had 96 points whatever its size, so on a ring of
  100 teeth of module 2 its flats lay 0.06 mm inside the circle, and on a small ring it had more than it needed (#881).

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/gears/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- What sets an outer gear, a ring and a rack apart is now read from one table by `mesh()` and `printable()` too, as
  `contact()` and `diagram()` already did, rather than from checks of the kind's name all through them (#886). Both are
  called as before and answer the same.

Upgrading: nothing to change; no printed size moves and no finding changes.

- A helical or herringbone rack is one piece from the chamfer to the top (a herringbone turns at its middle), where it
  was a slice each half millimetre: its teeth run straight up it, so the slices changed nothing. A rack of 20 teeth,
  module 1, 10 mm wide at 20° goes from 14,208 polygons to 1,934, with the same faces (#881).

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- `worm()` takes a `tolerance`, as the other gears do: how far its faces may stray from the true thread, from 0.001 to
  0.1 mm (0.01 mm unless given) (#881).

### Printed sizes that moved

- A worm's thread, by up to 0.03 mm at module 1 and in proportion on a bigger one, toward its true shape: its pitch,
  lead and root are as they were. Finer than a print shows.
- A ring gear's rim: its flats lie within 0.01 mm of its circle at any size, and nowhere more than 0.01 mm inside where
  they were. A rim over about 37 mm has more points than its old 96 and fills out between the old corners: by 0.02 mm
  on a rim of 68.5 mm, 0.06 mm on one of 217 mm. A ring of 60 teeth, module 1, 8 mm wide (that 68.5 mm rim) gains
  9.9 mm³, 0.15% of it. A rim under about 34 mm has fewer points, and its flats lie further in: by 0.004 mm on a rim of
  22 mm, which loses 1.3 mm³ at 8 mm wide. Between the two it keeps its 96 and does not move. (A helical ring's rim is
  drawn to half the tolerance, as its teeth are: half those sizes.) Its width across is as it was, and so are its
  teeth. Racks do not move.

## 0.8.0: Finding codes listed with their meaning and fix; printable(model, printer), with the width carried in the model; README examples run as written; The gears module is checked against its types, with a TypeScript example

### Added

- `@rulecad/gears/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- `printable(model, printer)` is called as every library's `printable` is (#490): the width it counts in layers is
  the model's own. `gearModel`, `internalModel` and `rackModel` carry a `width` when given one (the same parameters
  `spur`, `internal` and `rack` take), and `wormModel` carries a worm's `length`. A width or length that is not a size
  above 0 is refused by the model, by name.

Upgrading: `printable(model, printer, width)` still works for one more release and gives the same findings; give the
width to the model instead (`printable(gearModel({ module, teeth, width }), printer)`). A model made with no width
counts no layers, as before. No printed size moves.

- The package's main module is now checked against its JSDoc (`// @ts-check`) when its types are made, so a type
  that drifts from the code stops the release. The README has a section, From TypeScript, whose example
  (`mesh(pinion, wheel, { centre: 30, width: 6 })`) is compiled strictly with the package's types.

For someone upgrading: nothing changes in what the package does, and no printed size moves.

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The strength block imports what
  it uses and prints its finding. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.7.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail; A tooth's stress takes its point in a polygon and its distances from @rulecad/fea/geom

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/gears').Finding` (or `import type { Finding } from '@rulecad/gears'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- `toothStress` fills its cells with the kit's shared even-odd test and measures to the rim's cut edges with the
  shared point-to-segment distance, where it had copies of its own. The same answers as before.

Upgrading: needs the release of @rulecad/fea that has `@rulecad/fea/geom`. No printed size moves.

## 0.7.0: contact() and diagram() refuse a driven gear of a kind they do not know; gear solids are drawn to a print tolerance, so gearboxes stay light

### Fixed

- `contact(a, b)` and `diagram(a, b)` took a driven gear of any kind but `'internal'` and `'rack'` for an outer gear,
  so a typing slip (`'Internal'`, `'spur'`) or a worm was measured and drawn as a spur gear with no word said. Both now
  read the kind from one table of the three there are (`external`, the default, `internal` and `rack`) and refuse any
  other by name, listing them.

**Upgrading:** a pair given a kind other than external, internal or rack is now refused: leave `kind` out for an outer
gear. The measures and drawings of every other pair are the same to the byte.

### Changed

- A gear's solid (`spur`, `helical`, `herringbone`, `internal`, `rack`, `bevel`, and the worm wheel) gave every tooth
  the same 30 points a side whatever its size, and turned a helical gear's outline every 1.5° up its width. A 20-tooth
  spur of module 1 was 7,196 polygons, a 30-tooth helical 35,996, and slicing, fit checks, booleans and the build
  cache all paid for them. Each part of a tooth (root, fillet, flank, tip round, tip) now gets as few points as keep
  every flat face within 0.01 mm of the true curve, and a helical gear as few slices as keep its twist within it (the
  tolerance shared between the two, half each). The same four gears are now 3,116 (spur, 20 teeth), 7,196 (spur, 60
  teeth), 12,236 (helical, 30 teeth) and 7,776 (ring, 60 teeth) polygons: from a third to a half of what they were.

### Added

- `tolerance` on every gear solid (the worm's wheel too; the worm itself is drawn as before) and on `spurProfile`,
  `internalProfile` and `rackProfile`: how far (mm, 0.001 to 0.1, default 0.01 for a solid) the drawn faces may stray
  from the true teeth. A tolerance outside that is refused by
  name. The 2D outlines keep their fine drawing (30 points a half tooth) unless given one, because `contact()`
  measures backlash on them to a hundredth of a millimetre and `toothStress()` grids them.

**Upgrading:** the teeth a printer makes are the same: every flat face lies within 0.01 mm of the involute and the
fillets and rounds, finer than a printer's line can show. Exported gear STLs have fewer, larger facets, so a mesh
compared point by point differs, and a measured size can move by up to 0.01 mm. In the kit's own designs with gears (the
bench's gears, benchmarks, arm and leg projects) the most any part's size moves is 0.0053 mm (the card's 22-tooth gear
across its teeth), its centre 0.0048 mm, and its volume 0.1% (the sampler's ring gear). The gear checks (contact,
backlash, tip clearance, interference) give the verdicts they did: they measure the 2D outlines, which are drawn as
before. The steepest facet of a gear's bed chamfer, at its tip round, leans 46.2° (a spur gear) to 47.0° (a helical)
where it was 46.9°: under the 47.5° held before. The print check's ledge measure samples each underside at a few points
a triangle, so its verdict on a narrow underside can change with the triangles: the stepped planets of the bench's arm
and leg (their 0.5 mm ledges at z 8) are no longer warned of until that measure is made exact, and the examples'
list of expected findings no longer has those two warnings. Kept builds of designs
with gears are built again once, as after any change to this package.

## 0.6.0: Planetaries take the smallest gearbox near the ratio asked; worms and the ratio helpers refuse bad input by name; A torque that shows as 0 N·m is refused, and the findings say torque in N·mm

### Changed

- `planetary()` and `compoundPlanetary()` count ratios within a tolerance of the one asked as the same, and take the
  smallest gearbox among them; with none that near, the nearest ratio as before. The tolerance is a new option,
  `tolerance`, in percent (default 1.5; `tolerance: 0` asks for the nearest ratio whatever its size). A 44:1 compound
  planetary printed in place now comes back as 18/21/18/60/57, 44.33:1 and 68.6 mm across, where it was 63/33/30/129/126,
  44:1 and 137.6 mm; a 5:1 planetary as 17/25/67 (4.94:1, 75.5 mm) where it was 18/27/72 (80.5 mm). `others` starts with
  the nearest ratio when the best is not it. The `planetary.ratio` and `compound.ratio` findings say how far the ratio is
  from the one asked, to a hundredth of a percent, and the rim across; when no set comes within the tolerance,
  `planetary.ratio` says why where fewer planets or a bigger rim would reach it.
- A worm that locks says it rests on the flanks' friction, an estimate of 0.25 unless you give one, and asks you to hang
  the load on the printed pair before trusting it to hold (`worm.locks` reads "it should lock"; its values carry
  `friction` and `estimated`). `wormModel` gives `frictionEstimated`.
- Barth's velocity factor in `strength()` is cited as what it is, Shigley's cast-profile form (eq. 14-4a), kept as the
  cautious one for printed teeth. The number is unchanged.

- `strength` and `toothStress` take torque in N·mm, as before and as every design library of the kit now does (issue
  #493). A torque under half a N·mm, which showed as "at 0 N·m" and passed a thousand times under, is refused, saying
  the unit: it is a figure in N·m given by mistake (a NEMA 17's 0.417 N·m from `@rulecad/motors`' `torque` passed
  1,560 times under PLA's strength; its `torqueNmm`, 417.2, warns, as it should).
- The findings say torque in N·mm with N·m beside it ("at 417.2 N·mm (0.417 N·m) the teeth see …"), so a small torque
  no longer prints as 0 N·m.
- `toothStress` takes a material from `@rulecad/rules` as it is: `{ modulus, poisson }`, or the rule set itself, read
  as `{ E, nu }` through `@rulecad/fea`'s `material()`.
- Upgrading: a torque given in N·m now differs from what is meant by 1,000: give N·mm (`performance(...).output.torqueNmm`
  from `@rulecad/motors`). One under half a N·mm is now refused. No printed size moves.

### Fixed

- `planetaryRatio` refuses a member that is not the sun, the carrier or the ring, the same member twice, or a missing
  one, by name (it returned 0 or 1). `compoundRatio` and `compoundEfficiency` refuse teeth that are not whole numbers,
  and rings that turn together (ring over planet the same on both), which gave Infinity and 0; `compoundEfficiency`
  refuses a share per mesh outside 0 to 1.
- `wormModel` refuses a friction outside 0 to 1 or not a number (-1 gave an efficiency of -0.115, NaN gave NaN), and its
  pressure angle, backlash and hand by its own name, as every gear's are checked. `worm()` refuses a bore that is not a
  size (-3 and '3' drew). `wormMesh` and `wormWheel` refuse a missing wheel, or one with no whole number of teeth, by name.
- A refusal shows NaN and Infinity as themselves, not as null.
- Teeth brought to a point by a big backlash name the backlash, not the profile shift.
- `mesh()`'s declared options include `width`, and its result is typed; `toothStress`'s cells default reads 32, as the
  code uses; the README names `@rulecad/fea`, which the package depends on.

Upgrading: a `planetary()` or `compoundPlanetary()` call may return a different, smaller set of teeth for the same ratio;
give `tolerance: 0` to keep the nearest ratio. A design that takes its teeth from these calls changes size when rebuilt;
one that writes its teeth down (as the shoulder bench example does) does not. Worm, ratio and efficiency input that
used to give numbers now throws, naming what to give.

## 0.5.0: worms and helical gears print without supports, and printable() says how a worm prints

### Fixed

- A helical or herringbone gear's bed chamfer turned with the helix, so one flank of it leaned atan(1 + tan β) from
  upright (58° at a 30° helix, 63° at 45°) and sagged, while `gear.helix` said the gear printed with no supports. The
  teeth now hold still through the bed chamfer (`chamfer`), which leans 45° on every flank as a spur gear's does;
  above it the teeth are where they were, so the mesh does not change. A helical rack's chamfer is held the same way.
- `gear.helix` judges the chamfer as well as the teeth's lean: its pass ("prints with no supports") is given only when
  both are within the printer's `overhang` (45° unless the printer says otherwise), and it warns when they are not.
- A worm standing on its end, as `worm()` draws it, had the rack's own flank facing down, 70° from upright: about
  410 mm² of a 20 mm worm of module 1 needed supports, and nothing said so.

### Added

- `worm` and `wormModel` take `flanks`: `'printed'` (the default) lays the flank facing down back about its root to
  `overhang` degrees (45 by default), so the worm prints standing with no supports; `'standard'` keeps the rack's
  flank. Laid back, the thread only loses material (its crest comes down from a module to 0.59 of one over the pitch
  line), and the flank facing up, the one that drives, keeps its pressure angle. The model has `flanks`, `overhang`
  and `print` (`crest`, `lean`, `sag`, the area of flank past the worm's own overhang for each mm of length, and
  `flank`, the whole flank facing down by how far it leans, from which a printer with another limit is judged).
- `printable()` takes a worm's model (its width is the worm's length) and says the pose it prints in, `gear.pose`:
  standing on its end, which way to turn it to drive on the full flank, or a warn with the angle and the area that
  needs supports on that printer (a worm laid back to 45° on a printer that lays 40° is counted too). The printer may
  give `overhang`.
- `wormMesh` says the contact ratio on the flank that drives, `worm.flanks` (about 1.4 for a single start of module
  1 on 30 teeth; a warn under 1.2).

For someone upgrading: printed shapes move. Every helical, herringbone and helical rack gear with a bed chamfer is a
little different in its first 0.3 mm (its teeth there no longer turn), so its model, weight and release snapshot
change; nothing above the chamfer moves. A worm's thread is lower on one flank and its crest about 0.4 of a module lower:
it drives on the flank that faced up as printed (a right-hand worm turned clockwise, seen from its top end), so fit
it with its bed end toward its thrust bearing. Give `flanks: 'standard'` for the old thread.

## 0.4.0: unused names removed from the mesh drawing; mesh and contact judge a pair at the centre distance given, with its tips and its ring; needs Node 22.13 or later, the version the kit is tested on; a tooth's root stress is read at its surface

### Changed

- Values the code worked out and never used are gone. No printed size moves, and nothing a design or a check does
  changes.

- @rulecad/gears now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and the
  tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30 April
  2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9 `cad`
  stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a design
  stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Already published

- The gear-mesh changes listed here (`mesh()` and `contact()` judging a pair at the centre given, and
  `mesh.tipClearance`) are already in @rulecad/gears 0.3.5 as it went out on npm on 2026-11-29, though that version's
  CHANGELOG did not say so (a line there now does): its publish run took the commit merged just after the release
  (#573) in place of the release itself. A workspace already on 0.3.5 has them; this release only records them.

### Fixed

- `mesh(a, b, { centre })` works out the contact ratio, and the working pressure angle it returns, at the centre
  given, not at the one the gears need: 20 teeth on 40 at module 1 set 31 mm apart now fail `mesh.contact` at 0.74
  (they passed at 1.63). Pairs set apart so far that the teeth never meet fail and say so, helical pairs too (a long
  twist no longer makes up for teeth that don't reach), and so do axes so close that the base circles overlap, or at
  no distance at all. A pair off its centre that passed before can now warn or fail.
- `mesh.centre` read a pinion in a ring the wrong way round: moved out from the ring's centre its teeth go deeper,
  so it is tighter, not looser. It now says so, and a pinion pushed too far out fails.
- `contact()` fails a pair that never touches as drawn (`mesh.contact`, "the teeth don't touch at ... steps"), instead
  of passing it with "Infinity mm of play"; its `backlash` is then `{ least: null, most: null }`. No finding prints
  Infinity or NaN.
- `contact()` tests the outlines wherever the teeth can meet (inside both tip circles), not only within 3.5 modules of
  the pitch point, so a pinion fouling its ring further round fails (20 teeth in a ring of 23, 24 or 26).
- A pinion in a ring is judged by KHK's trochoid interference condition, which honours shift and the centre, in place
  of the rule that a ring needs 10 teeth more than its pinion: 20 in 28 and 52 in 60 now warn (they clear by the
  backlash) instead of failing, and a shifted 12 in 24, which passed, now fails.

- `toothStress` read the root's peak stress at its cells' centres, half a cell inside the fillet. It now reads
  `@rulecad/fea`'s surface stress, where the root's peak is: a module 2, 20-tooth PLA pinion 6 mm wide at 1 N m reads
  17.8 MPa where it read 16.6 (7% higher), and the reading moves under 1% from cells a third bigger, where it moved
  9% (`gear.fe.coarse` warned).

Upgrading: tooth stresses by finite elements (`gear.fe`) rise by a few percent, so a tooth near the 2× margin can now
warn. No printed size moves.

### Added

- `mesh.tipClearance`: the room under the tips where the axes are. Shifted pairs lose it (18 on 18 both shifted a
  whole module dig 0.165 mm into the roots); it fails below none, warns under a tenth of a module, and gives the
  shortened `addendum` for each gear (ISO 21771's (x₁ + x₂ − y) module shortening) in `values.addendum`, reckoned at
  the centre the gears need; tips that dig in because the axes are set too close are told to move the axes instead.
  `mesh()` returns the room as `clearance`.

Upgrading: no printed size moves; tips are still drawn full. A shifted pair that `mesh.tipClearance` fails needs the
addendum it gives on each gear, which shortens the printed tips. Assemblies with gears off their nominal centre, or
rings close to their pinions, may give new warnings or failures in `cad check`.

## 0.3.5: follows @rulecad/fea 0.3.0

Also in 0.3.5 as published (added after the release, to put the record straight): the publish run took the commit
merged just after the release, so 0.3.5 holds #573 too. `mesh()` and `contact()` judge a pair at the centre distance
given, with its tips and its ring, and `mesh.tipClearance` is new: a pair off its centre that passed can now warn or
fail. The next release's notes describe it in full.

### Changed

- Takes @rulecad/fea 0.3.0.

## 0.3.4: the compound planetary printed in place (#162)

### Added

- `compoundPlanetary({ ..., printInPlace: true, gap, helix })` (#162): a compound planetary drawn to print in one
  piece. Every gap is the print gap (`gap`, default `DEFAULTS.printGap`, 0.3 mm, an estimate): the backlash that
  leaves it normal to every flank, 2 gap / (cos α cos β_b), and a dedendum that leaves it under every tip; herringbone
  teeth (`helix`, default `DEFAULTS.helix`, 30°), the sun of one hand and the planets and rings of the other; no
  carrier. `best.printInPlace` gives what it was drawn to, and a `compound.inPlace` finding says so. A `backlash` given
  with it is refused by name, as are `gap` and `helix` without it.
- `compoundPlay(teeth, backlash)` and `best.play`: how far the output ring turns with the sun and the held ring still,
  in mm at its pitch circle and in degrees, with a `compound.play` finding. Chapter 11's 38:1: 0.65°; the 44:1 printed
  in place: 2.92°.
- `DEFAULTS.printGap` and `DEFAULTS.helix`, each with its rule.

### Fixed

- `compoundPlanetary` laid out a planet out of phase with the output ring where its teeth put it there (#162): with
  57/39/36/135/132 (ratio 60, step -1, 3 planets) the planet at 120° cut 0.004 mm into the output ring at the
  default backlash, and stood 0.11 mm off it where 0.3 mm was drawn, printed in place, with no finding. Each planet
  after the first now takes the first tooth of its first step that also meshes the output ring (there, 12 teeth on),
  and a `compound.phase` finding fails where no tooth does. Layouts already in phase (chapter 11's 38:1, the 44:1
  printed in place) are unchanged.

No printed size moved: a gearbox not printed in place is drawn as before. Where a planet was out of phase, it now
stands turned a whole number of its first step's teeth.

## 0.3.3: no import loops (#278)

### Fixed

- Loaders without cycle support, such as the JSCAD web app's, now load this package. Its modules imported each other
  in a loop (issue #278): Node links such a loop and runs it, but a loader that caches a module only once it has run
  loads it again and again until the stack runs out (`RangeError: Maximum call stack size exceeded / failed loading
  module ...`).
- The code the other modules share moved from `gears.mjs` to a new `core.mjs`, which `planetary.mjs`, `contact.mjs`,
  `tooth.mjs`, `worm.mjs` and `diagram.mjs` import. `gears.mjs` now only re-exports. Every export keeps its name and
  behaviour, and no printed size moved.
