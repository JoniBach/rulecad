# Changelog: @rulecad/gears

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a gear's tip diameter, a tooth's thickness). Each release says whether any printed size moved, and why.
Releases before this file was started are described in their pull requests on GitHub.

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
