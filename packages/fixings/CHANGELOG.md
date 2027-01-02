# Changelog: @rulecad/fixings

What changed in each release, for someone upgrading a workspace. A **printed size** is a dimension of a part you
print (a hole's diameter, a seat's depth, a part's outline). Each release says whether any printed size moved, and
why.

## 0.11.0: a damaged install of the rule sets is refused with a code; a hole whose roof comes to a cut point is read as the hole it is; PLA's seats, threads and snaps follow the newest edition of its maker's sheet; a refusal shows any value, and its stack starts at the function that refused; a snap pin's friction is checked before a pull rests on it

### Fixed

- When a rule set's module holds another set, or none, `load` refuses it with the code `rules.damaged`, the field `name`
  and the set's name. It threw a plain error with no code. The words are the same: reinstall `@rulecad/rules`. The
  `load` of `@rulecad/frames` and `@rulecad/motors` gives the code too (#1002).

- A teardrop hole's point can be left as three corners under 0.001 mm apart where two shapes were cut. The joint check
  could then miss the hole, and with it a nut's seat: the nut was drawn turned, and `cad check` said it overlapped the
  part. manifold-3d 4 leaves more such points than version 3 did. An edge that short now counts as one point (#1049).

- A refusal that shows a value JSON can't hold (a BigInt, an object that holds itself) shows it, or says it can't. It
  stopped with a JavaScript error instead of the refusal (#1002).
- A refusal's stack starts at the function that refused, not in the helper that throws it. A stack keeps ten calls, so
  there is room for one more of the caller's.

- **A pull on a snap pin that passed may now warn.** With a friction of NaN, the pin was said to hold for good with "a
  square back", and `pin.strength` passed a pull of 100 N on a pin that holds 26.5 N.
- Where friction alone holds the barb (the friction times the tangent of the back's angle is 1 or more), `pin.snap` says
  so, and `pin.strength` warns that the pull is not judged. It passed it on the pin's own strength. `pull` in the model
  is then `null`. Give a friction measured on the print, or a square back (`back: 90`), which passes as it did.
- A lead that no push clicks in is said to be one, not "Infinity N to push in".

### Printed sizes that moved

- The bead of an annular snap in PLA, where its strain limits it, stands out less: 0.274 mm where it was 0.294, or 0.138
  where it was 0.148, in the README's examples. Its limit in PLA is 0.57% (it was 0.61%).
- An annular snap in PLA sized for a holding force has a little more bead: 0.241 mm where it was 0.232, for 1,000 N.
- No hole, thread, pin, magnet pocket or nut trap moved.

Upgrading: check your PLA designs again once you have taken the new `pla` set (`npx cad rules update pla`). Tighten screws
to the new torque the finding gives. A snapped lid you print again may click more softly than the last one.

- None.

- None.

- None.

- None.

### Changed

- **A joint in PLA near its limit may newly fail or be warned.** The `pla` set is 10% to 11% weaker (see the note of
  `@rulecad/rules`), so what a seat, a pilot's thread, a printed bolt or a pin takes in PLA falls by the same share. An
  M3 cap head on PLA is now tightened to 0.09 N m at most (it was 0.11), and an M3 screw in 5 mm of PLA pilot to
  0.08 N m (it was 0.09) (#1101).
- **What a split snap pin may bend does not move.** In PLA it is still 3.2%, now a figure of its own,
  `fixings.snap_pin_pla`: the kit's printed pins held at 3.10%, and a new data sheet does not change what they did. It was
  2.2 times PLA's yield strain, which with the new sheet would have failed the kit's own default pin. A strength you measured
  yourself (`"kind": "measured"` in your own `pla` set) still lowers the limit where it gives less, and no longer raises
  it. Any other plastic is still held to `fixings.snap_pin_brief`, 2.2 times its yield strain. A PLA of another name, such as `pla-prusament`, goes
  by that rule too, as it did.

- **`pinModel` and `snapPinModel` refuse a friction that is not a number of 0 or more** (`fixings.input`, field
  `friction`). NaN, -1 and the text `'0.5'` were taken. If yours is refused, give a number, or leave it out for 0.3. A
  friction of `null` is now one not given in both; `snapPinModel` took it as 0 (#1003).

### Added

- `pinModel` warns with a new finding, `pin.friction`, when a snap pin's friction is past the 0.6 printed plastic reaches
  on itself. Its forces may then read high. The limit is the same as a snap hook's in `@rulecad/flexures`.

## 0.10.0: each side of a joint is held to its own material

### Added

- `printedBoltModel` takes `nutMaterial`: what a printed nut, or the part a thread is printed in, is made of where that
  is not the bolt's plastic. Each side's teeth shear at their own strength, and a metal's outlast the bolt's.
- `@rulecad/fixings/internal`, the kit's own entry, gives `readMaterial` and `readMaterialName`: the screw check's way
  of reading a part's material name, so that `@rulecad/cad` reads it the same way. `PA-CF` is now read as `pa_cf`.

### Changed

- **A printed bolt's torque is held to the weaker of its own teeth and the part's.** A joint that passed may now warn or
  fail: an M8 bolt in PA-CF, turned into a thread printed in PETG, was said to break at 1854.6 N and strips at 697 N.
  Turn it to the torque the finding names, or print the part in a stronger plastic.
- **`pinModel` works out a snap pin's push and pull from the pin's own plastic (`pinMaterial`), as it already did the
  strain.** It read the part's. A pin in PETG in a PLA part is now said to hold less, 54.6 N where it said 80.8 N, so
  a `pull` that passed may now warn or fail: give the pin a larger barb, or use more pins. A PLA pin in a PETG part is
  said to hold more. Nothing moves where the two are the same.

### Fixed

- The screw check knows a pilot, or an insert's hole, that `v.fixings` drew from a figure measured for the part's own
  plastic (`x1c.pilot_m3_petg`). It failed the hole as none for the screw. No printed size moves.

## 0.9.0: a mistyped choice or depth gets a did-you-mean; loads from CDNs; every export described; homepage on the docs site; refusals name the right unit, and a named length, a pause and an odd printer figure are spoken of; a key the hexkey set does not list is named, and the check's angles are in deg; rule sets load on demand; the screwed-joint check refuses with a code; a written stability policy

### Fixed

- A choice one or two letters out of one there is (a hole's `kind: 'clearnce'`, a nut's kind, a head) is refused with
  a did-you-mean: `kind is clearance, close, loose, tap, pilot, insert or thread (got "clearnce": did you mean
  "clearance"?)`. A word of four letters or fewer is suggested only one letter out.
- A clearance hole with no depth, given a key one or two letters from `depth` (`dpeth`), says so: `hole needs depth,
  the thickness it passes through, in mm (it was given "dpeth": did you mean depth?)`.

Upgrading: only the words of these refusals change; nothing that was drawn before is drawn differently, and no
printed size moves.

- The package loads in a browser from esm.sh and jsDelivr. It read its figures from @rulecad/rules as JSON modules
  (`import … with { type: 'json' }`), which those CDNs cannot hand on, so the import failed ("Failed to fetch
  dynamically imported module"); it now imports the same sets as the modules @rulecad/rules publishes beside them
  (`m3.mjs`). A new guide, "Use it in a browser", gives the CDN addresses, the kit's import map and how to serve your
  own copy.

Upgrading: needs the @rulecad/rules release that has the modules (installed with it); nothing else to change. The
figures are the same, so no printed size moves.

- `n1`, `n2`, `r3` and `isNum` in `@rulecad/fixings/internal`, and `codes`, say what they are in their JSDoc. Every
  export now has a sentence of its own on the package's new reference page on the docs site
  (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- A refusal of a force, a torque or a stress no longer says "in mm". `preload('M3', { torque: -1 })` said `torque (the
  tightening torque, in N·mm) is a number above 0, in mm (got -1)`; it now ends `is a number above 0 (got -1)`, the
  unit said once, in the option's own name. A length is still refused "in mm".
  A program that reads a refusal's words should read its `code` and `field` instead, which are as they were.
- A refusal of a thread too short for its lead-ins says "an M8 thread", not "a M8 thread"; a thread given as a
  diameter and a pitch is "an 8 x 1.25 thread". A fixing handed in where another belongs is "an
  insert, not a screw", not "a insert".
- A metric size is read as a number, so `'M3.0x12'` is `M3x12 cap` where it was refused as no thread "M3.0".

- The joint check (`@rulecad/fixings/check`) follows a hex key to a screw's head with the key's width and long arm
  from the `hexkey` rule set. For a key of a size the set does not list (a 0.7, 0.9 or 1.3 mm key, or any inch key)
  it took the long arm of the next listed size up and a width worked out from the key's flats, and gave no sign that
  these were not the key's own figures. A screw's `access.tool` now has `reachKey`, the listed size whose long arm was
  taken, where that is so; a key the set lists has none, and its figures are unchanged.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/fixings/) instead of its folder on GitHub (#441).
- The package's description, which npm shows, is shortened to under 300 characters.

Upgrading: nothing to change; no printed size moves and no finding changes.

- Two working figures of the joint check, `FASTEN.square` and `FASTEN.countersink`, give their unit as `deg`, as the
  rule sets write an angle; they gave `°`. The figures are the same.

Upgrading: nothing to change, unless a program of yours compares these two units as text. No figure, verdict or printed size moves.

- fixings loads its thread sets when asked, not all 24 as it starts (about 20 KB each). `await load(['m4'])` before
  `hole('M4', ...)`; the calls stay as they were, not async. M3, the kit's most common screw, still loads up front.
  A call that reads a thread not loaded yet is refused with the new code `rules.not-loaded`, naming the load to make;
  `threads()` and the names a fixing is written in read the package's index and need nothing loaded. A check that
  catches a refusal and reports it as a finding throws this one on instead.
- With a set of your own for a thread (`{ sets }`), the kit's set for it must be loaded too, as before it was always
  there: its figures fill in what yours leaves out.
- The hint that names the smallest thread that would print says the pitch instead when the threads are not all loaded.

Upgrading: add `await load([...])` before calls on threads other than M3 (or `await load()` once), or use
@rulecad/cad, which loads every set before a design runs. The figures are the same, so no printed size moves.

- `checkJoint` and the other functions of `@rulecad/fixings/check` refuse a joint with a `code` (`fixings.input`,
  `fixings.name`, `fixings.kind` or `fixings.fit`), the `field` refused and the value it `got`, as the rest of the
  package has since 0.7.0. The words are as they were.

Upgrading: nothing to do. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- A captive nut's pause is always a whole number of layers above the bed, since a printer pauses between two layers.
  `captiveNutModel('M3', { at: [0, 0, 3.1] })` said "pause at z = 5.7 mm, once layer 29 is down", and layer 29 ends at
  5.8 mm: it now says 5.8 mm and layer 29, and `pause` is 5.8.

### Added

- `lengthFor` judges a length written in the screw's name. `lengthFor(3, 'M3x20 cap', { into: 'insert' })` used to
  give back `M3x6 cap` without a word about the 20 mm asked for. It still gives back the shortest sold length that
  fits, and a new finding, `lengthFor.named`, says whether the length named fits (a pass), or is too short, too
  long or not a length sold (a warning), and names the sold length that fits.
- A printer's `hole_comp` over 1 mm is still used as it was given, but every hole, seat, nut pocket, magnet pocket,
  pin hole and printed thread drawn from it now carries a warning, `printer.figure`: that far out it is likelier a
  slip of the decimal point, or a figure in another unit, than a printer. A `hole_comp` of 5 used to draw an 8.4 mm
  M3 clearance hole in silence.
- A threaded hole's `hole.drawn` finding says which screw it is drawn for, and carries it as `refs.mate`. Left at the
  default it is drawn for a printed screw and takes half the printer's `thread_gap`; the finding now says to pass
  `mate: 'bought'` for a bought screw, so the hole takes the whole gap. The default itself has not changed.

- `load(names)`, `isLoaded(name)` and `ruleSets()`. `load()` or `load(['thread'])` loads every thread. A name fixings
  reads no set by is refused with `rules.unknown`, and nothing is fetched. For @rulecad/frames and @rulecad/motors, on
  `@rulecad/fixings/internal`: `ruleCatalogue`, the loader all three use, `adoptRuleSets`, which hands their catalogues
  sets imported already (cad and pcb use it), and `rethrowUnloaded`.

### Printed sizes that moved

- A captive nut's pocket whose floor (`at`) is not on a whole layer is drawn a little higher, by less than one layer,
  so that its walls end where the print pauses: 2.7 mm where it was 2.6 mm for an M3 nut on a floor at z = 3.1 mm with
  0.2 mm layers. A pocket whose floor is on a layer is as it was. No other printed size moves.

## 0.8.0: Solids typed with their models; Finding codes listed with their meaning and fix; The README opens on a contents list; printable(model, printer), as every library's

### Fixed

- The functions that draw a fixing (`hole`, `screw`, `washer`, the seats, pins, threads and snaps) were declared to
  give a bare `object`, so `hole('M4', …).model` was refused in a strict TypeScript project. Each now gives a `Solid`
  (a JSCAD geom3), with its `model` beside it where it has one: `hole`'s is a `Hole`. The README shows it in
  TypeScript.

Upgrading: nothing to do in JavaScript. No shape or figure changes, and no printed size moves.

### Added

- `@rulecad/fixings/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- The README opens on a contents list of its sections, each linked by the anchor GitHub and npm give its heading
  (#438). `node scripts/contents.mjs` keeps the list in step with the headings, and a test fails when it falls behind.
  On the docs site the same sections can be linked by the same anchors, and the page makes its own list.

Upgrading: nothing to do. Only the README changes; no code, and no printed size, moves.

- `printable(model, printer)` takes a printer second, as every library's `printable` does (#490). The findings are
  still judged for the printer the model was made with (`holeModel(m, { printer })`), so a printer given here is not
  read; one that is not an object is refused (code `fixings.input`).
- The seats draw with @rulecad/shapes' new names for its cutters, `countersinkCut` and `nutPocketCut` (the same
  cutters). fixings' own `countersink`, `nutPocket` and `nutTrap`, which take a thread by name, keep their names.

Upgrading: nothing to do. No printed size moves.

## 0.7.0: The strength checks work out their numbers, then a verdict, then the words; Every refusal carries a code, and null input is refused by name; A screwed joint is checked from plain data, with no `cad` command

### Changed

- `stripping`, `preload`, `seating`, `screwLoad` and `printedBoltModel` each worked out their figures, chose pass or
  fail and wrote the sentence in one long expression, so a formula could be checked only by reading the message. Each
  now works out its numbers first, then its level, then takes its words from a small named helper. Their findings
  are held, word for word and figure for figure, to a record taken before the change
  (`test/finding-values.test.mjs`), and their values to sums worked by hand.

Upgrading: nothing to do. Every finding has the same level, code, values and words as before. No printed size moves.

### Added

- Every error `@rulecad/fixings` throws when it refuses input now carries a `code` (`fixings.input`, `fixings.name`,
  `fixings.kind`, `fixings.rule`, `fixings.fit` or `fixings.pull`), the `field` refused and the value it `got`, as
  `@rulecad/fea`'s refusals do. The codes are listed in the README (Refusal codes). Branch on `error.code`, not on the
  words. The words of every refusal are as they were.
- `refuse`, `reason` and `passOn` on the internal subpath (`@rulecad/fixings/internal`), which `@rulecad/frames` and
  `@rulecad/motors` use to pass a refusal on under their own words while keeping its code.

- `@rulecad/fixings/check`, a new subpath: `checkJoint({ screw, through, into, parts, axes })` follows each screw
  from under its head through the parts as drawn (JSCAD solids, or their faces) and says what it finds, in the kit's
  finding shape: one axis through the holes (`fasten.holes`), the parts meeting along the screw (`fasten.stack`), a
  clearance hole in each part passed (`fasten.clearance`), what holds the screw at the far end (`fasten.end`), the
  length chosen or checked (`fasten.length`), the plastic round the far hole (`fasten.wall`), the thread engaged
  (`fasten.engagement`), the seat under the head (`fasten.seat`) and a torque given (`fasten.torque`). It is the check
  the `cad` command runs for an assembly's `fasten`, moved here from cad, so a web page or a program of your own gets
  the same findings. It imports nothing of Node's own, so it runs in a browser.
- The finer pieces it is made of: `jointOf`, `screwOf`, `jointFindings`, `SCREW_STAGES`, `CODES`, `profile`,
  `holesIn` and `FASTEN` (the working figures the checks rest on, each with its source). Beams' slots and slot nuts
  come in as data, so the package still does not depend on `@rulecad/frames`.

Upgrading: nothing to do; nothing that was there changes. No printed size moves.

### Fixed

- `snapPin`, `snapSocket` and `snapPinModel` (and `@rulecad/flexures`, which passes them on), `fieldShare`,
  `skirtFinger` and `fixingsFor` refuse null or a name where their sizes go, by name, where they threw a raw
  `TypeError`. `snapPin` and `snapSocket` now check their sizes as `snapPinModel` does (a diameter, length, lip,
  depth or wall of 0 or less, or no number, is refused); before, such a pin was drawn from `NaN`.

Upgrading: a program that matched a refusal's words can match its `code` instead; the words have not changed. A
`snapPin` or `snapSocket` given a size that is no number above 0 is now refused rather than drawn wrong. No printed
size moves.

## 0.6.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave. The `finding()` helper on `./internal`
  is typed with it.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/fixings').Finding` (or `import type { Finding } from '@rulecad/fixings'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

## 0.6.0: one way to tell a material's class, one list of the heads a key turns, and one outline per head; the small helpers fixings, frames and motors share come from one module, @rulecad/fixings/internal

### Fixed

- A tapped hole and a thread drawn to print (`holeModel(m, { kind: 'tap' })`, `{ kind: 'thread' }`) told the class of
  their `material` by guessing from its name (a name with steel, stainless or iron in it a steel, one starting alu an
  aluminium, anything else a plastic), while `engagement()` told it by the material's stiffness. The guess missed every
  metal of the kit's own: `al6061`, `al7075`, `ss304` and `s275` were read as plastic, so their holes were asked for 2.5
  diameters of thread. Both now read the class one way (by name, or by the material set's stiffness), and a tapped or
  threaded hole's depth, where none is given, moves:
  - in `al6061` or `al7075` (and `6061`, `6061-T6`, `7075`, `7075-T6`): 2 diameters, from 2.5 (an M5 10 mm, from 12.5;
    an M8 16 mm, from 20);
  - in `ss304` or `s275` (and `304`, `S275JR`): 1 diameter, from 2.5 (an M5 5 mm, from 12.5; an M8 8 mm, from 20).
  A hole given its own depth is warned of as short against these figures in the same way. `aluminium`, `aluminum`,
  `steel`, `stainless`, `stainless steel`, `mild steel` and the kit's plastics read as they did. The holes were deeper
  than needed, never too shallow.
- A material the kit does not know is refused by name in a tapped or threaded hole, as `engagement()` already refused
  it, where the name was guessed at. Some were taken for a plastic (`brass`, `nylon`, `PLA+`); some named a metal and
  were read as one, and are refused now too: `aluminium 6061` (was aluminium), `cast iron` and `galvanised steel` (were
  steel). The message lists the materials there are and says to give the class instead (`material: 'aluminium'`). A
  pilot hole is formed in plastic whatever its material names, as before.
- `engagement()` reads the other names as well (`6061-T6`, `stainless`, `mild steel` ...), where it refused them.
- A tapped or threaded hole reads the workspace's own material sets (`sets`), as `engagement()` does.

- A material named "constructor" (or another name every object has, such as "__proto__") is refused by name, "no
  material ... There are: ...", where it stopped with "Cannot read properties of undefined".

### Added

- `HEAD_KEYS`: the figure naming the hex key that turns each head form (cap `head_key`, button `button_key`,
  countersunk `countersunk_key`, set `set_screw_key`), read from the head forms' own figures. @rulecad/frames sizes its
  access holes from it.
- In `@rulecad/fixings/internal`: `materialClass`, the one way the kit tells a material's class, `MATERIAL_CLASSES` and
  `MATERIAL_NAMES` (the other names a material is read by). `MATERIAL_CLASSES` is now a frozen list.

- `@rulecad/fixings/internal`: the small helpers fixings shares with @rulecad/frames and @rulecad/motors (how a number
  or a value is said in a message, a finding and a rule in the kit's one shape, a step rounded up to, and the printer's
  and a material's rule sets from what a function was handed). It is for the kit's own packages and may change in any
  release: a design should not import it. Frames and motors take it from here instead of the twenty copies they each
  kept, some of which had drifted apart.

### Changed

- A screw's head outline, its top and its weight come from one table entry per head form, so a head form with none is
  refused by name rather than drawn as a cap. Every head is drawn and weighed as before.

**Upgrading:** a tapped or threaded hole in a metal set, with no depth given, is drawn shallower (above), so a printed
size moves only where such a hole was given a metal material; the kit's own designs give none and do not change. A
design that names a material the kit does not know in a tapped or threaded hole now stops with a message: give it as
its class (`'plastic'`, `'aluminium'`, `'steel'`), or hand in its rule set.

- A value given as NaN or Infinity is said as itself in a message, where fixings said `null` (what JSON writes for
  it): `holeModel('M3', { depth: NaN })` now ends "(got NaN)". No other message changes: numbers are said to the three
  decimals they always were.
  **Upgrading:** nothing to do. No check's verdict and no printed size moves.

## 0.5.0: seating() holds the pressure under a head to half the strength of what it sits on, as cad's seat check does; snapPin says that it only draws, and where its check is; Torques are in N·mm, as in every design library of the kit

### Fixed

- `seating()` passed a head as within up to the full strength of what it sits on, with no margin, though a strength
  is an estimate and a torque's clamp scatters by a quarter to a third, so it told a caller a head was fine at twice
  the pressure cad's seat check warns about. It now holds the pressure to `fixings.load_margin`, as cad does: at or
  under half the strength it passes, between half and all of it it warns (naming the most to tighten to, half what
  the seat takes bare, and the washer where that brings it under half), and over all of it it fails, even where the
  washer would bring it within (it used to warn: the bare head crushes the part as it is done up). `within`, and the
  washer's `within`, now mean at or under half the strength.
- Upgrading: `limit` and `most` do not move: they are still the full strength and what the seat takes at it, and a
  caller that tightens to `most` divides it by `fixings.load_margin` itself. A seat that used to pass at more than
  half its strength now warns, and one over its strength that a washer would have brought within now fails. The
  torques frames and cad name for a seat do not move, and no printed size moves.

- `snapPin` draws a snap pin from plain figures and checks nothing: a pin whose halves would bend past what the
  plastic takes is drawn all the same. Its description and the README now say so, and point to `snapPinModel` (the
  halves' strain at the barb) and `pinModel` by name (held to `fixings.snap_pin_brief`, finding `pin.strain`) for the
  check. In a rulecad design, `cad check` now runs that check on each snap pin drawn through `v.fixings` or
  `v.flexures`.

For someone upgrading: nothing changes in what the package draws or works out. No printed size moves.

### Changed

- Every torque `@rulecad/fixings` takes or gives is now in N·mm (newton millimetres), not N·m: `preload`'s and
  `seating`'s and `screwLoad`'s `torque`, the `torque` they give back (`preload`'s `torque` and `full.torque`,
  `torqueFor`'s `torque`, `seating`'s `most.torque` and `most.washerTorque`, `screwLoad`'s `preload.torque`), and
  `screwGroup`'s `moment` and `turns`. The design libraries work in newtons, millimetres and MPa, and `@rulecad/gears`
  and `@rulecad/flexures` already gave torque in N·mm, so a figure handed from one to the next was a thousand times
  out with every check passing (issue #493). The findings say a torque in N·mm with N·m beside it, the unit on a
  torque wrench: "500 N·mm (0.5 N·m) on an M3 screw".
- A tightening torque under a hundredth of what tightens the screw fully (1,313 N·mm on an M3), or under half a N·mm,
  is refused, saying the unit: it is a figure in N·m given by mistake far more often than a tightening.
- Upgrading: multiply every torque you give by 1,000 (`preload('M3', { torque: 0.5 })` is now
  `preload('M3', { torque: 500 })`), and read every torque given back as N·mm: figures in the old unit now differ by
  1,000. A torque in N·m now is refused rather than read as N·mm. No printed size moves.

## 0.4.1: follows @rulecad/rules 0.7.0

### Changed

- Takes @rulecad/rules 0.7.0.

## 0.4.0: A snap pin is drawn with a solid root and checked on the arm it really has

### Fixed

- A snap pin's slot used to run down three times the pin's diameter from its tip: on the default `snap pin 4x6`
  (10.8 mm tall) that is 12 mm, right through the 2 mm foot, so the two halves were joined only by the foot's rim
  either side of the cut, and the strain check took each half as a 12 mm arm when it bends over about 5 mm. Now the
  slot ends 1 mm above the foot unless `slot` is given, as the kit's printed pins have it, and each half is reckoned
  as an arm from the slot's end to the barb's widest point (the slot less the barb's lead). `pin.snap` and
  `pin.strain` say how long the arm is, and `pinModel(...).snap.arm` gives it. `pin.strain`'s values gain `arm`,
  and its `slot` is null where no slot on that shaft keeps the barb.
- A `slot` that would run into the foot, or stop inside the barb's lead, is refused by name, with the longest slot
  that ends at the foot's top.
- A snap pin's halves are held to a new rule, `fixings.snap_pin_brief`: 2.2 times the plastic's yield strain (3.2%
  for PLA), set from the launcher's fit test pins, which bent up to 3.10% by this sum and clicked through whole. It
  was the annular snap's 70% (1.02% for PLA), which every pin the kit has printed is over. It is an estimate until
  the holds coupon's six loose snap pins (MEASURE.md row 40) are pushed through.

### Changed

- **Printed sizes move.** The default snap pin's outside is the same (foot, shaft, barb and tip), but its slot is
  shorter: on `snap pin 4x6` it runs 7.8 mm down from the tip to 3 mm above the bed, not 12 mm through the foot. Its
  halves are stiffer, so it takes more to push in: about 68 N for `snap pin 4x6`, where 6.2 N was reported. A pin
  drawn with its own `slot` (the launcher's pins, the fit test plate, the holds coupon) is drawn as before.
  `v.flexures.snapPin` is the same function and changes the same way.
- Short pins with the default 0.4 mm barb now fail `pin.strain`: `snap pin 3x4` bends 5.19% (it names `barb 0.22`)
  and `snap pin 2.5x4` 3.89%. `snap pin 4x6` (3.09%) and longer pins pass.
- `snapPinModel` takes the shaft's `length` as `snapPin` does, and needs it or `slot`: without either it used to take
  a 12 mm slot for a 4 mm pin, and now says to give one. Its result also gives `slot` and `arm`.
- If you upgrade: a design that gave a `slot` reaching into the foot is refused, and the message says the longest
  that fits; leave `slot` out for the new default. Socket depths do not change: the shaft's length is the same.

## 0.3.1: snap pins and their sockets are closed solids; PLA is read at its strength across its layers

### Fixed

- `snapPin` was a union of four overlapping cylinders and cones cut by its split, and `snapSocket` a block cut by its
  hole; JSCAD's booleans left seams in both, so Manifold refused them as "Not manifold" and slicers had to repair
  them. The pin's foot, shaft and barb are now one outline turned about its axis (a square back, `back: 90`, is a flat
  step out to the lip, where it was a cone 0.01 mm high), and the seams the split and the hole leave are joined
  (`@rulecad/shapes`' `seal`), whichever `ops` cuts them. The countersinks drawn through `@rulecad/shapes` are closed
  as well.

For someone upgrading: the meshes change (cached builds and dimension diffs move); no printed size moves.

- `stripping`, `screwLoad`, `seating`, a dowel's bearing and `printedBoltModel` read PLA at its strength across the
  layers, 35 MPa, now that the kit's `pla` set gives it (they read 39 MPa along the layers, and said PLA had none). An
  M3 6 mm into PLA strips at about 1,000 N, not 1,114 N; an M8 printed bolt standing in a printed PLA nut
  strips its teeth at 1,014 N, not 1,130 N. A printed PLA part also weighs about 1.6% less (density 1.24 g/cm³, was 1.26).

Upgrading: recommended torques and margins for screws in PLA fall by about 10%. A plastic of your own with no
`strength_z` is still read along its layers, and the finding says so. No printed size moves.

## 0.3.0: the README sends you to cad coupons to measure the printer's fits; snap pin sockets take the X1C's measured clearance; holeModel and hole take printed: false, for a part that is not printed; snap pins are held to a strain limit and heads bear on their real ring; holes, seats, nut pockets and nut slots print without supports; printed threads are judged by the overlap and the hole actually drawn

### Changed

- "Measuring the printer's fits" says to add the coupons with `npx cad coupons` and write a result back with
  `cad measured x1c.pin_press=0.1`, with no assembly; it named the repository's bench example and its assembly, which
  a workspace made by `npm create rulecad` does not have. Nothing the package draws changes.

- A snap pin's socket (`pinModel`, `pinHole` and `snapSocket` with no `clearance` given) is drawn with the X1C's
  `snap_clearance` as `@rulecad/rules` now has it: 0.05 mm each side, measured on the launcher's fit test plate, where
  it was 0.2 mm, an estimate. The socket's finding says "(measured)" where it said "an estimate until the holds coupon
  measures it".

For someone upgrading: a printed size moves. A 4 mm snap pin's socket is drawn 4.1 mm across, not 4.4 (a 3 mm pin's
3.1, not 3.4), and `snapSocket`'s block is 0.3 mm smaller across outside too. Sockets drawn with `pinHole` or `snapSocket`
move with the rule; a socket drawn by hand at the old 4.4 mm is now more than the pin asks for, and `cad check` fails
it as too big, loose. To keep the old sockets, pass
`clearance: 0.2` to `snapSocket`, or hand in a printer whose `snap_clearance` is 0.2.

- `pinModel` holds a snap pin's halves to the strain their plastic may take in one brief snap, the limit an annular
  snap is held to (`fixings.snap_brief`, 70% of the yield strain, taken as strength over modulus: 1.02% for PLA). A
  new `pin.strain` finding passes or fails it, and on a fail names the longest barb that passes on that slot and the
  shortest slot that keeps the barb. The strain was worked out and printed before, never judged, so a pin bent 20 to
  40% passed. The default pins pass (`snap pin 4x6`, 0.63%).
- `seating` spreads a head's load over the flat face under it, its bearing diameter dw from its standard, where the
  rule set gives it (VDI 2230's ring), not over its whole outline or across its flats. An M3 hexagon head now bears on
  6.78 mm² round its 3.5 mm hole, where it was 14.14 mm², and an M3 cap head on 10.57 mm², where it was 14.14 mm², so
  the pressure under heads rises by about 30 to 110% and the most a seat takes falls to match. Where the rule set has
  no face (the inch sets, and the pan heads of the PT screw sets), the outline is kept and a `seating.face` warning names the missing figure. A countersunk
  head stays on its cone, and the finding says dw does not apply to it; a printed bolt's head bears on its whole face
  as drawn.

- `printedBoltModel` works out the load that shears a printed bolt's teeth from the teeth as drawn: the width each
  tooth has where its mate's tips cut it, on that cylinder, for the depth the flanks really overlap. It used the
  standard's full tooth (0.75 π D1 Le), while a printed pair overlaps only 15 to 45% of it, so the stripping load read
  1.5 to 2.7 times too high. An M8 printed bolt in a printed PLA nut now breaks at about 1130 N, its teeth first,
  where it said 1272.7 N, its root first; an M6 at about 494 N, where it said 681.8 N. The `bolt.strength` finding
  states the area and how it was found, and `strip` gives `boltArea` and `teeth` (which teeth go first) as well.
- `threadModel`'s `thread.overlap` finding warns when the flanks overlap less than half the standard's
  (`DEFAULTS.thread_overlap`, an estimate), and fails when they overlap less than half the printer's `hole_comp` on
  the radius, naming the cures (`flanks: 'standard'`, a smaller `gap`, a bought mate, a coarser thread). It was
  always info. `printedBoltModel` now keeps it among its findings; it used to drop it.

### Added

- `holeModel` and `hole` take `printed: false` for a part that is not printed (a reference, such as a bought circuit
  board drilled by its maker): the hole is drawn to its rule's figure as it stands, with no printer hole compensation,
  and its finding says so. An M2.5 clearance hole is then 2.9 mm (`m2_5.clearance`) instead of 3.0 mm. Any other value
  than true or false is refused.

For someone upgrading: nothing changes unless you pass `printed: false`; no printed size moves.

- `seating` gives `bearing`, the diameter it took the head's seat out to; a head model (`headOf`, a screw's `head`)
  gives `face`, the bearing face, where its rule set has one.

Upgrading: seats under hex, cap and button heads now take 30 to 110% more pressure, so some printed seats that passed
now warn or fail, and the torque the seat allows falls (an M3 cap head on PLA: 0.247 N·m bare, was 0.331). Snap pins
with short slots or tall barbs now fail `pin.strain`. No printed size moves.

- `DEFAULTS.bridge_share`, the share of the printer's bridge a seat's flat roof is drawn to (0.8, an estimate).
- `nutTrap` and `nutTrapModel` take `flat`: the widest flat the slot's roof is drawn to, in mm, up to the printer's
  whole bridge, for a slot with no room for the higher roof (its finding then says little margin is left).

For someone upgrading: printed shapes move, so a design's model, weight and release snapshot change. A hole going up
from the bed with no `thickness` cuts a 45° point just past its depth: where the part is exactly that thick the point
is in the air and the part is unchanged. Side nut pockets from M4 up (M4's top rises 0.05 mm) and every side nut slot
from M3 up get a slightly higher, narrower roof; the nut's own room, across its flats and along the screw, does not
change.

- `stripping` and `screwLoad` take `hole`: the hole the thread is in, as a diameter, a pilot's or tap drill's
  `holeModel`, or a threaded hole's or an internal thread's model (how far its drawn tips reach into the screw's
  crests). The shear area is scaled by the depth of tooth the hole leaves against the standard's, and a hole that
  leaves under half the standard's tooth warns (`stripping.hole`). With no hole the load is as before, and the finding says the hole was not given.
- `threadModel` gives `shear`: the width each member's tooth has where the pair would shear, and on which cylinder.
- `DEFAULTS.thread_overlap`: the share of the standard's overlap under which a thread pair is warned of (0.5).

Upgrading: printed bolts' breaking loads and margins drop, by up to about half; check any printed bolt carrying a
load. Most printed thread pairs with their flanks laid back (the default) now warn of their overlap, and a few very
shallow ones fail. The strip load `stripping` and `screwLoad` give changes only once a `hole` is passed. No printed size
moves.

### Fixed

- A hole (`hole`) or a counterbore's hole (`counterbore` with `length`) going up from the bed (`into: '+z'`) that stops
  short of the `thickness` given now ends in a 45° point, as a blind one does. One given no thickness runs out of the
  far face where the part is as thick as its depth, and past that ends in a point too. Before, either ended in a flat
  roof as wide as the hole (9.1 mm at M8) while its finding said it printed. The finding (`hole.printable`,
  `counterbore.printable`) now says how the hole ends, and the model has `point` and `beyond`.
- A hexagon or lock nut pocket lying on its side (`nutPocket` into ±x or ±y) had a flat top longer than the printer
  bridges from M6 up (5.4 to 7.2 mm on the X1C), with a warning. Its top flat now rises at 45° from each end to a flat
  no wider than 0.8 of the printer's `bridge` (4 mm on the X1C), and the finding passes. The model has `rise` and
  `flat`.
- A nut slot from the side (`nutTrap`, `squareNutSlot`) had a roof exactly as wide as the printer bridges, with no
  margin. Its roof now rises to a flat 0.8 of the bridge wide. The share is `DEFAULTS.bridge_share`, an estimate until
  the fixings coupon measures it. The model has `flat`.

## 0.2.0: a boss diameter for threads formed in plastic; an unused figure removed; the long findings and comments are written in short lines; needs Node 22.13 or later, the version the kit is tested on

### Added

- `DEFAULTS.boss_diameter`: plastic a screw forms or cuts its own thread in stands at least twice the screw's
  diameter across round the hole, a community figure from TR Fastenings' guide for thread-forming screws. `cad check`
  holds a pilot's, a tapped or a printed thread's wall to it (`fasten.wall`).

Upgrading: nothing changes in what this package draws or returns, besides the new figure. No printed size moves.

### Changed

- A constant the code never read is gone. No printed size moves, and nothing a design or a check does changes.

- No line of the package's code runs past 120 columns any more: each long finding, error message and comment is
  written in pieces of a line or so, joined, and a long pattern is built from two. Every finding, every message and
  every figure is word for word as before; nothing the package draws or works out has changed.

Upgrading: nothing to do. cad keys its cached builds on the code of the packages a design uses, so a design that uses
fixings is built afresh once, with the same results. No printed size moves.

- @rulecad/fixings now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

## 0.1.9: screwLoad's torque to tighten to keeps a plastic thread to half its stripping load

### Fixed

- With no torque given, `screwLoad` chose the preload that left a thread in plastic twice the pull, so with little pull it said to tighten to 97 to 99% of the thread's estimated stripping load, and passed. A stripping load is an estimate and a torque's clamp scatters by a quarter to a third, so a maker who followed it could strip the thread on assembly. The preload it chooses now leaves the thread `fixings.load_margin` (twice) the preload and the pull together, within half of `most` (what the seat takes) and three quarters of the proof load: never more than half the stripping load. The thread's margin is now its stripping load over the preload and the pull together (`margins.thread`, and the finding's words: "It holds 2.03 times the preload and the load, the thread first"), where it was the pull over what the preload left; with no pull it is no longer "any number of" times. The finding says how much a torque's clamp scatters. If you upgrade, the torques recommended for screws in printed threads fall by about half (M3 in PLA 6 mm deep: 0.33 N·m where it was 0.66), and where `most` sets it, for a screw in a nut or an insert too, a torque given that clamps with more than half the stripping load now warns, and some joints that passed now warn that the lighter clamp holds their shear by friction fewer than twice over. No printed size changes.

## 0.1.8: ABS, ASA and PA-CF in thread engagement
### Added

- The printed plastics ABS, ASA and PA-CF (`abs`, `asa`, `pa_cf`, from `@rulecad/rules` 0.3.23) are materials of the
  kit for engagement, stripping, seating and the other strength sums. Each is a plastic by its stiffness (2.5 diameters
  of thread) and is stripped at its strength across the layers: an M3 screw 6 mm into PA-CF strips at about 1828 N,
  0.63 of a class 8.8 screw's proof load. `@rulecad/rules` is needed at 0.3.23 or later.

### Printed sizes that moved

- None.

## 0.1.7: a slotted snap skirt and printed bolts into slot nuts
### Added

- **A slotted skirt for the annular snap** (issue 309): `annularSnapModel` takes `slots: { count, reach, width }`, the
  lid's skirt cut into fingers, each a cantilever clamped at the slots' closed end (`skirtFinger`: the exact second
  moment of a ring's sector, k = 3 E I / L³, root strain 3 c y / L²). The fingers' root strain is held to the same
  limit as a hoop strain, and the finding `snap.fingers` says what a whole skirt would take for the same bead.
  `snapSlots` cuts the slots, each ending in a full round. New rule `fixings.snap_slot` (1 mm, an estimate), and the
  printer's `print_gap` is borrowed from the X1C where a printer lacks it. Refused by name: under 3 fingers, a slot
  narrower than `print_gap`, a reach under twice the skirt or past the lid's top, fingers narrower than the skirt.
  The bead bears on each finger at the groove's bottom edge, so the finger's arm is the reach plus the groove's
  height (`slots.arm`), and a sized bead is worked at its own arm. So is `most.undercut`, the most undercut a failing
  bead's findings name: a smaller bead has a shorter, stiffer arm, so the limit at the given bead's arm would fail.
  For the 60 mm pot with its bead 14 mm under the rim, 16 fingers bring the push on from 329.9 N (a whole skirt
  there) to 31.8 N. The bench's `snap-pot` gains a `slotted` variant and the assembly `snap-pot-slotted-closed`.

### Printed sizes

- None moved: without `slots` every figure and solid is as before (checked against the pot's model before the change).

## 0.1.6: the annular snap: lids that click on (#76)

### Added

- **Annular snaps** (`snaps.mjs`, issue 76): a lid that clicks on to a round box. `annularSnapModel` gives the bead,
  the undercut, the share of it the box's wall and the lid's skirt each take as two springs in series, the hoop strain
  in each against the plastic's limit, and the forces to push the lid on and pull it off, from the Bayer snap-fit
  guide's annular joint (P = y d Es X, its geometric factors `hubFactor` and `shaftFactor`); without a bead height it
  is sized from `pull` with twice the margin. `annularBead` and `annularGroove` draw the bead and the groove (with a
  lead-in at the skirt's mouth). Findings: `snap.undercut`, `snap.strain`, `snap.least`, `snap.forces`, `snap.remote`,
  `snap.hold`, `snap.printable`. `SNAP_USES`. Bound in `fixingsFor`.
- **A closed end near an annular snap** (`boxFloor`, `lidTop`): `tubeRing` works out a ring load on a tube's wall as
  Hetényi's beam on an elastic foundation, each end free, closed or long. A lid's top within a few times 1/β of its
  groove holds the skirt round, so the skirt is stiffer and the box's wall takes more of the snap; the bending strain
  at the closed end's root is held to the same limit. Findings `snap.closed` and `snap.root`. `snap.remote` reports
  the free ends' share alone.
- Refused by name: a lead that friction locks (μ tan α of 1 or more), and a bead as deep as the skirt, whose groove
  would cut through it. `snap.skirt` fails where the groove leaves less than one of the printer's `line` behind it.
  Given `push`, `snap.push` warns where pushing the lid on square takes more.
- A sized bead is rounded up to what its pull needs and down to what its strain allows, and the strains are judged
  unrounded (they are shown to 4 places), so a bead held to the strain passes its own strain check whatever the
  limit rounds to.
- Refused by name: a closed end (`boxFloor`, `lidTop`) nearer the joint than its part's wall, 0 mm included, where
  the wall cannot give and the sums came out as NaN and Infinity.
- `DEFAULTS` gains `snap_brief` (70% of the yield strain) and `snap_often` (60% of that) and `snap_remote` (3), from
  the guide, and `snap_friction` (0.5) and `snap_least` (0.2 mm), estimates.

No printed size moved: nothing drawn before reads these.

## 0.1.5: pins, magnet seats and printed bolts (Fixings 4)

### Added

- **Pins** (`pins.mjs`): `pinModel`, `pinHole` and `pin` for a snap pin, a steel dowel (ISO 8734 or ISO 2338), a
  length of 1.75 mm filament or a printed pin, named by a grammar (`snap pin 4x6`, `dowel 3x12`, `filament pin
  1.75x12`, `printed pin 4x10`): the hole from the printer's rules (press or slip for a plain pin, a teardrop lying on
  its side), mass, shear and bearing, a snap pin's push-in and pull-out forces, and a pin too long or too short for
  its part refused by name. `parsePin`, `isPinName`, `PIN_KINDS`, `PIN_FITS`, `PIN_GRAMMAR`.
- **Snap pins moved here** from `@rulecad/flexures`: `snapPin`, `snapSocket` and `snapPinModel`, same signatures and
  defaults, with the snap-hook sums written in this package. `snapSocket`'s default clearance reads
  `x1c.snap_clearance` (0.2 mm, the figure it always drew).
- **Magnets** (`magnets.mjs`): `magnetModel` (a disc or block's pull off steel, at another grade and across a gap),
  `magnetSeatModel` and `magnetSeat` (a press, glued or crush-ribbed pocket from the printer's rules, its floor held
  to three layers, a pull-out finding), `magnet`, `parseMagnet`, `isMagnetName`, `fieldShare`, `MAGNET_GRADES`,
  `MAGNET_FITS`, `MAGNET_SIZES`, `MAGNET_GRAMMAR`.
- **Printed bolts** (`bolts.mjs`): `printedBoltModel` (breaking load in tension at the root, by how it prints, in
  thread stripping and in head shear; held to `load_margin`; refused below the printer's smallest thread, naming the
  smallest that prints), `printedBolt`, `BOLT_NUTS`. The word printed in a name (`M8x20 hex printed`) makes a screw
  printed, at any length.
- `DEFAULTS`: `snap_play`, `pin_least`, `magnet_floor`, all estimates. The printer's basics now borrow
  `snap_clearance`, `pin_press`, `pin_slip`, `magnet_press`, `magnet_glue` and `magnet_crush` from the X1C where a
  printer's set lacks them.
- `materialOf` and `weakest` are exported from `strength.mjs`; `materialOf` also returns `density` and `poisson`.
- README: sections on pins, printed bolts and magnets, where each thing lives, and measuring the printer's fits with
  the fixings coupon and the new holds coupon.

### Changed

- `screwLoad`, `preload`, `torqueFor`, `stripping`, and `seating` with no force given, refuse a printed bolt by name:
  each reads a steel screw's proof load, which a printed bolt does not have.
- `screwModel` on a printed name (`M8x20 hex printed`) keeps the word printed in its name, says `printed: true`, and
  weighs it in its plastic (`material`, PLA by default: 2.0 g, not 12.46 g of steel). `lengthFor` names a printed
  length as printed too.
- `magnetSeatModel` with no `fit` gives crush ribs for a disc standing in its pocket, and glue for a disc lying on its
  side or a block: a press warned on its wall for an 8 x 3 disc in PLA and split a 10 x 5 x 2 block's.
- `magnetModel` and `magnetSeatModel` handed a magnet's model with options build it again from its name with them
  (its own grade, gap, count, load and given pull kept where the options say none). Before, the options were ignored.

### Printed sizes that moved

A magnet pocket drawn with no `fit` given: 8.2 mm with ribs for an 8 x 3 disc, where the press was 8 mm (fixings'
own default only; frames' catch and the coupons name their fit). Otherwise none. Every snap pin and socket the kit drew before (the launcher's, the joints sampler's, the gears tensioner's) is
byte for byte the same, and frames' magnet catch pocket is 10.2 mm as it was.

### What a workspace should change

Nothing is required. To use the new fits on your own printer, print the holds coupon and write each result back with
`cad measured` (examples/bench/projects/benchmarks/MEASURE.md, rows 40 to 47).

## 0.1.4: the kit reads its screws from fixings (Fixings 3)

### What reads fixings now

This package is now where every screw size in the kit comes from:
- `@rulecad/cad`: `v.fixings` in a design, and the `fasten` relation in an assembly, which follows a screw through the
  parts, chooses its sold length and counts it in `cad list`.
- `@rulecad/motors`: a motor's mounting screws, their clearance holes and counterbores.
- `@rulecad/pcb`: a board's mounting holes, named by their thread (`mount('M2', x, y)`).
- `@rulecad/shapes` does not import this package (that would make a cycle, since this package draws with shapes'
  seats). Its seats take the screw's figures from here as plain numbers.

### Changed

- `screwGroup(places, o).turns` is `null` when the twist about a single screw rounds to 0 N m at the thousandth it is
  given in. It used to be `0`, and cad then warned "a twist of 0 N m about the one screw is held by friction alone"
  on a part held by one screw whose own weight sits a hair off the screw's axis. A test holds this.

### Printed sizes that moved

None. No hole, seat or piece of hardware this package draws changed size or shape.

### What a workspace should change

Nothing is required. Code that tested `screwGroup(...).turns > 0` keeps working; code that tested `turns !== null`
to mean "a twist" now skips a twist that rounds to nothing, which is the intent.
