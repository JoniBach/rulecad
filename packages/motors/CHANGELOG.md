# Changelog: @rulecad/motors

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a hole's diameter, a seat's depth, a part's outline). Each release says whether any printed size moved, and
why.

## 0.8.0: the README follows the newest edition of PLA's data sheet; every refusal carries a code, the field and the value

### Changed

- The README's example of a mount in PLA gives its strength as 35 MPa (it was 39) (#1101).

Upgrading: nothing to change, and no printed size moves.

- A wrong value inside an argument is refused by its name, such as `m.mount.holes[0]` or `printer.fit`. It stopped with
  a JavaScript error, such as "Cannot read properties of undefined", or was answered with a figure that is not a number.
- These were answered and are now refused: a figure of your own motor's rule set that is not a number or is below 0
  (`boss_offset` may be below 0); a counterbore's `recess` that is not 0 or more; a supply's current or a margin in
  `powerBudget` that is not 0 or more; a `torqueCurve` with no width or height above 0; a figure `performance` reads
  that has no value; and `boreModel` for a motor with no shaft length, which gave a grip that was not a number.
- Four refusals name what is wrong where they named something else: a plate too thin for its counterbores names the plate
  (it said `counterbore: length`), a mount hole with no place names the hole (it said `counterbore: at`), a model with no
  shaft names the shaft (it said `shaft is a size`), and a part of `powerBudget` that is no part names the part (it said
  `undefined: give watts`).
- A shaft that is wider across its flat than it is round is refused by `motor` and `motorParts` with both sizes. It said
  "the given geometry cannot be empty".

Upgrading: nothing to do where your motors' figures are numbers. If your code tells one of these errors by its words,
use its `code`.

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused and the value it
  `got`, and the README says how to read them. The words of a refusal it already made are the same but where a line
  below says otherwise (#1002).
  - `motors.input`: a value missing, not a number, out of its range or not one of its words.
  - `motors.fit`: sound values that do not go together, as a screw of another thread than the motor's holes.
  - `motors.name`: a motor, a driver, a screw or a figure there is none of.
  - `motors.kind`: not a motor's or a driver's model, or a motor of a type the function does not take.
  - `motors.figure`: a sum that needs a figure this motor does not have.

### Fixed

- `mount` draws the mount of a motor whose boss is no wider than the shaft's hole, printed with the motor's face on the
  bed. There is nothing over such a boss's pocket to roof. It stopped with "height must be greater then zero".

### Printed sizes that moved

- None.

## 0.7.1: follows @rulecad/fixings 0.10.0

### Changed

- Takes @rulecad/fixings 0.10.0.

## 0.7.0: loads from CDNs; every export described; homepage on the docs site; a motor's model and its mount in named steps; rule sets load on demand; a written stability policy

### Fixed

- The package loads in a browser from esm.sh and jsDelivr. It read its figures from @rulecad/rules as JSON modules
  (`import … with { type: 'json' }`), which those CDNs cannot hand on, so the import failed ("Failed to fetch
  dynamically imported module"); it now imports the same sets as the modules @rulecad/rules publishes beside them
  (`m3.mjs`). A new guide, "Use it in a browser", gives the CDN addresses, the kit's import map and how to serve your
  own copy.

Upgrading: needs the @rulecad/rules release that has the modules (installed with it); nothing else to change. The
figures are the same, so no printed size moves.

- `codes`, the finding codes in `@rulecad/motors/codes`, says what it holds in its JSDoc. Every export now has a
  sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).
- A test holds the README's own mount, a NEMA 17 in a 5 mm plate, to what it says: it prints motor face down
  (`mount.printable` names the pose) with no bridge, ledge or underside in mid-air.

Upgrading: nothing to change; no printed size moves and no finding changes.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/motors/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `motorModel()` and `mountModel()` are cut into named steps, with the same answers (#886). A rule set of your own with
  no figures at all is refused naming the figure it lacks, where it stopped with an error of the program's own.

Upgrading: nothing to change; no printed size moves and no finding changes.

- motors loads its motor and driver sets when asked, not all as it starts. `await load(['nema17'])` before
  `motorModel('nema17')` loads the motor and, in @rulecad/fixings, the thread its mounting screws take; the calls stay
  as they were, not async. A call on a motor or a driver not loaded yet is refused with the new code
  `rules.not-loaded`, naming the load to make. `motors()` and the variant names a motor is found by read the
  package's index and need nothing loaded.

Upgrading: add `await load([...])` (or `await load()` once) before the calls, or use @rulecad/cad, which loads every
set before a design runs. The figures are the same, so no printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Added

- `load(names)`, `isLoaded(name)` and `ruleSets(part)`. `load()` loads every set, `load(['motor'])` every motor. A name
  motors reads no set by is refused with `rules.unknown`, and nothing is fetched.

## 0.6.0: Finding codes listed with their meaning and fix; A motor by its catalogue name everywhere; printable(model, printer); torqueCurve; README examples run as written

### Added

- Every function that takes a motor's model (`motor`, `motorParts`, `mountModel`, `mount`, `boreModel`, `bore`,
  `printable`, `performance`, and the diagram's `torqueCurve`) takes its name in the catalogue too, as fixings takes a
  thread by name: `mountModel('nema17', { plate: 4 })` is `mountModel(motorModel('nema17'), { plate: 4 })`. A name not
  in the catalogue is refused as `motorModel` refuses it (#490).
- `@rulecad/motors/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- `printable(model, printer)` takes a printer second, as every library's does; a motor fails on any printer, so it is
  not read (one that is not an object is refused).
- `@rulecad/motors/diagram`'s `curve` is now `torqueCurve`: @rulecad/flexures' `curve` draws a curved flexure.

Upgrading: `curve` still works for one more release; move to `torqueCurve`. No printed size moves.

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The blocks after the first import
  `motorModel` and `performance`. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.5.2: A screw a motor's mount cannot read keeps @rulecad/fixings' refusal code; The mount's checks of its plate and screws work out their numbers, then a verdict, then the words

### Changed

- A mount whose screw `@rulecad/fixings` refuses is refused with the words it always had, now carrying fixings' code,
  field and value (`fixings.name` for a name it cannot read): the words are no longer rewritten by a regular
  expression.

Upgrading: nothing to do. The words are as before. No printed size moves.

- `mountModel`'s checks of the plate (`mount.plate`), the screws' length (`mount.screw`) and the thread they engage in
  the motor (`mount.engagement`) now work out their numbers first, then their level, then take their words from a
  small named helper, so a formula can be checked without reading the message. Their findings are held, word for word
  and figure for figure, to a record taken before the change (`test/finding-values.test.mjs`).

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.

## 0.5.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/motors').Finding` (or `import type { Finding } from '@rulecad/motors'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

## 0.5.0: each type of motor's torque curve is one table entry; motors takes its small helpers from @rulecad/fixings, as frames does

### Added

- `MOTOR_TYPES` (stepper, dc, servo, brushless) and `TORQUE_CURVES`, each type's torque at a speed, as `performance()`
  reads it.

### Fixed

- `performance()` read a motor of a type it had no curve for as a brushless motor, and refused it for having no kv.
  It now says the type has no torque curve and lists the types there are.

**Upgrading:** nothing to do. Every kit motor's torque, limit and working are the same.

### Changed

- Motors kept its own copies of the small helpers fixings and frames also use (how a number or a value is said in a
  message, the edits between two names, how far a cutter starts outside a face). They now come from one module in
  @rulecad/fixings. Messages say the same, but that a value over 80 characters is cut short with "...", as in fixings
  and frames, so a whole rule set handed in by mistake is not printed back.
  **Upgrading:** nothing to do. No check's verdict and no printed size moves.

## 0.4.0: powerBudget says what duty does, and setting() and refusals name what is wrong; performance() gives torque in N·mm beside N·m

### Fixed

- `powerBudget` sizes the supply for every part drawing at once, as before, and now says so: its result gives `average`,
  the watts by each part's duty, and the `power.supply` finding adds that average beside the whole when a duty brings it
  down. A duty outside 0 to 1, or not a number, is refused by name.
- `setting()` with no driver, or something that is not one, is refused by name (it was a TypeError).
- A refusal shows NaN and Infinity as themselves, not as null.
- The README's NEMA 17 D-bore is 4.7 mm over its flat, as `boreModel` gives it (it said 4.8).

Upgrading: a `powerBudget` call with a duty above 1 or below 0 now throws. No printed size moves.

### Added

- `performance()` gives `torqueNmm` beside `torque`, at the output and at the motor: the same figure in N·mm, the unit of
  every torque in the kit's design libraries (`@rulecad/gears`, `@rulecad/flexures`, `@rulecad/fixings`), to hand to
  them as it is (issue #493). Handed `torque`, in N·m, a NEMA 17's 0.417 passed gears' strength 1,560 times under;
  `torqueNmm`, 417.2, gives the right verdict.
- Upgrading: `torque` stays in N·m, as data sheets and the rule sets give it. Code that handed `torque` to another
  package was a thousand times out: hand it `torqueNmm`. No printed size moves.

## 0.3.2: follows @rulecad/rules 0.7.0

### Changed

- Takes @rulecad/rules 0.7.0.

## 0.3.1: follows @rulecad/fixings 0.4.0

### Changed

- Takes @rulecad/fixings 0.4.0.

## 0.3.0: a motor's mount, bore and body are closed solids; driver current as peak or RMS, brushless torque at speed, checked motor figures; motor mounts print without supports in their pose, and say which pose

### Fixed

- `mount()` for the NEMA 17, NEMA 14, 28BYJ-48 and N20 (and with a counterbore the 2204 brushless) was not a closed
  solid when its pieces were joined by JSCAD, the default: Manifold refused it as "Not manifold", so a design on the
  manifold engine fell back to JSCAD for it, and printcheck could see holes that were not there. The seams JSCAD's
  union leaves are now joined (`@rulecad/shapes`' `seal`), whichever `ops` joins the pieces; `motor()` and
  `motorParts()` the same. `bore()` with a flat that starts part way up is drawn as one solid, round below and flatted
  above, where a union of the two left edges four faces shared.
- A motor of your own whose shaft's flat is given as wide as the shaft (`shaft_flat_across` equal to its diameter)
  drew a shaft and a bore with one corner twice, an edge three faces shared; that corner is now drawn once.

- `motorModel(name, change)` refuses a changed figure that is not a number above 0 where the rule has a unit (a length
  may be 0: a part that is not there), not a whole number where it is a count, or not a word the rule takes (a body
  shape, a mount pattern, a thread), naming the figure and the value. Negative, NaN and text figures used to go
  through to `performance()` and come out as nonsense torques.

For someone upgrading: brushless motor margins fall at speed and some may now fail; a 28BYJ-48 run above about 1.8 rpm
is credited with less torque; TMC2209 Vref values for the same call change; a bad changed figure now throws. No printed
size moves.

- A NEMA 17 or NEMA 14 mount printed with the motor's face on the bed had a flat roof over the boss's pocket, a ring
  8 mm wide with nothing under it (the 28BYJ-48's 1.6 mm); turned over with the screw heads counterbored, each
  counterbore ended in a 1 mm flat ledge round the screw's hole. Neither was said. Motor face down, the pocket now ends
  in a 45° cone, in to the shaft hole or out of the far face where the plate is thinner than that.

### Changed

- `bore(model, p)` no longer takes the design's `ops` as a third argument: it is one solid and needs none. A design
  that still passes `v.ops` works as before.

For someone upgrading: the meshes change (cached builds and dimension diffs move); no printed size moves.

- A bare number to `setting()` is the peak current per coil on every driver, as it always was on an A4988 and a
  DRV8825. On a TMC2209 it used to be read as RMS, so the same call drove 41% more coil current there: for the same
  number a TMC2209's trimmer voltage now falls by a factor of about 1.41 (2 A gave 2.817 V, and now gives 1.992 V).
  To keep an RMS figure, pass `{ rms: 2 }`.
- The heat limits (`current_bare`, `current_cooled`) are read in each driver's own measure: RMS on a TMC2209, peak on
  the others.
- `setting()` fails with `motor.driver` when the trimmer voltage would pass what the driver's reference pin takes
  (4 V on an A4988, 3.5 V on a DRV8825, 2.5 V on a TMC2209), and when a TMC2209's peak passes its 2.8 A.
- `performance()` of a brushless motor follows T = Kt (V − n / Kv) / R, capped at Kt times its rated current, so the
  torque falls to nothing at its no-load speed where it used to stay flat right up to it. A motor with no winding
  resistance falls in a straight line to nothing at Kv times V, and `how` and `rests` say it is an estimate.
- `performance()` of the 28BYJ-48 holds its pull-in torque to the 120 Hz it is measured at, then lets it fall in a
  straight line to nothing at 600 Hz, the fastest it starts unloaded; past 120 Hz `rests` includes `estimate`.

### Added

- `setting(driver, current)` takes the current as `{ peak }` or `{ rms }`, and returns `peak`, `rms` and `current` (in
  the driver's own measure) beside `vref`. `driver()` returns `measure` (`peak` or `rms`), `peak` (the most peak current
  per coil) and `vrefMax` (the most the reference pin takes).

- `mount` and `mountModel` take `pose`: `'motor'` (the default: the face the motor bolts to on the bed) or `'outside'`
  (the face the screw heads are on, on the bed), where each counterbore is `@rulecad/fixings`' counterbore going up
  from the bed, ending in a 45° cone, and the pocket keeps its flat end (a floor that way up).
- `mountModel` says the pose it is drawn for, `mount.printable`, and warns where the options leave a span: motor face
  down with a `recess`, whose roof is as wide as the body. The model has `pose` and `roof` (the pocket's cone: `rise`,
  `top`, `through`; none where the plate is no thicker than the pocket is deep, which is cut as it was).
- Outer face down, a counterbore goes as deep as its head is high and its 45° cone besides (4.25 mm for an M3 cap
  head). In a thinner plate `mount.printable` fails and `mount` refuses, saying what to do: a thicker plate, no
  counterbores, or the other pose.

For someone upgrading: printed shapes move for every motor with a boss (NEMA 17, NEMA 14, 28BYJ-48, N20), so a
design's model, weight and release snapshot change. In a 6 mm plate a NEMA 17's pocket cone opens out of the far face
15.3 mm across around the shaft: if the part is printed outer face down, give `pose: 'outside'` and the pocket is cut
as before (and counterbores get their cone instead). Servos and the brushless motor do not change. Where the cone
opens out of the plate, `cad check`'s line for how far the shaft moves against its seat can read a tenth worse (the
worked examples' shoulder went from 2.1 times inside its fit to 1.9, under the 2 asked): stiffen what holds the part,
as that chapter's housing now does at its posts, and keep the cone.

## 0.2.1: follows @rulecad/rules 0.5.0

### Changed

- Takes @rulecad/rules 0.5.0.

## 0.2.0: needs Node 22.13 or later, the version the kit is tested on

### Changed

- @rulecad/motors now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.1.7: bores from shapes' shaftBore
### Changed

- `boreModel` and `bore` read their fit from `@rulecad/shapes`' `shaftBore` (#307), the one place every shaft bore in
  the kit reads it. `DEFAULTS.fit` and `DEFAULTS.press` are now the same objects as `SHAFT_FITS.slide` and
  `SHAFT_FITS.press`, with a source and a date. The package depends on `@rulecad/shapes`, which fixings already did, at the release that
  first ships `shaftBore`. A printer's `hole_comp` below 0 is still taken.

### Printed sizes

- None moved: a NEMA 17's bore is still 5.2 mm (4.7 across its flat) at slide and 5.06 mm (4.56) at press.

## 0.1.6: motors mount through fixings (Fixings 3)

### What reads fixings now

- `mountModel` and `mount()` take their screw from `@rulecad/fixings` (`fixingModel`), and cut fixings' clearance hole
  and counterbore. The package's own private table of thread names is gone, so a motor's screw and a design's screw
  are the same model, with the same sourced figures.
- `screw` is a fixing's name: a thread (`'M3'`), whose length is worked out from the plate, or a whole screw
  (`'M3x8 cap'`), whose length is checked as it is.
- New dependency: `@rulecad/fixings`.

### Added

- `mount.engagement`: the screw's length past the plate, held to the motor's `mount_hole_depth`, must be at least one
  diameter (`engagement.steel` in `@rulecad/rules`). So an M3x6 through a 6 mm plate into a NEMA 17 fails: it ends at
  the motor's face.
- A thread the motor's tapped holes do not take is refused by name, with the thread they do take.

### Printed sizes that moved

None. The solid `mount()` cuts is the same for every motor in the kit: a test holds each one's volume and bounds to
the figures recorded before the change.

### What a workspace should change

- A design that passed a screw name the motor's holes do not take (an M4 screw for an M3-tapped NEMA 17) is now
  refused: name the motor's own thread.
- A plate too thin or too thick for a sold screw to reach the motor's thread now gets a `mount.engagement` failure,
  where it used to pass. Change the plate's thickness or name a whole screw that reaches.
