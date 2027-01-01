# Changelog: @rulecad/robots

What changed in each release, for someone upgrading a workspace.

## 0.6.0: arms whose joints follow one another

### Changed

- A joint that turns and follows another has no limits unless you give them, as one that slides already had none. It was
  held to -180 to 180 degrees that nobody had written, so a joint geared two to one stopped its leader at 90. No printed
  size moves.
- A chain is refused (`chain.limits`) when the limits of a following joint allow none of the poses its leader can take.
  No target could be reached on such a chain before.

Upgrading: a chain with a following joint that must stop at half a turn needs `limits: [-180, 180]` written on it.

### Fixed

- `ik` finds the poses of an arm with a joint that follows another within limits of its own. About 4 reachable targets in
  10 were refused on a plain three-link arm, and `planToolpath` failed strokes the arm can draw: the solver took the
  first pose that landed on the target, though it put the following joint past its stop. It now bends the driven joint
  no further than its followers can go.
- A target stopped by a following joint's limits names that joint and the one it follows, and the margin that `reach`
  gives counts those limits.

Upgrading: nothing to change. If you had narrowed the leading joint's limits by hand to get round this, you can put them
back.

## 0.5.0: every export described; homepage on the docs site; SVG lengths scaled rightly, poses on an arm's far side found, figures said cleanly; a written stability policy; refuse and zeros no longer exported

### Fixed

- `zeros` and `codes` say what they are in their JSDoc. Every export now has a sentence of its own on the package's
  new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an
  editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `svgToStrokes`: a length in a shape given in mm, cm or in is that size on paper in a drawing with a `viewBox`, as it
  already was without one. Before, it came out 96/25.4 (3.78) times the viewBox's scale: `r="5mm"` on a 100 mm page of
  100 units was drawn 18.9 mm. This differs from a browser, which counts such a length as CSS pixels.
- `svgToStrokes`: a percentage is of the viewport's width for an x, its height for a y and its diagonal over √2 for a
  circle's radius (SVG 1.1), where every one was of the page's longer side. One in a page whose size is not given is
  warned of (`svg.length`).
- `svgToStrokes`: a nested `<svg>`'s own size and place are read by the same rules. One of `width="50"` was drawn 13.2 of
  its parent's units wide, a percentage was not read, and with `unit` given the unit was counted twice. A page sized in
  plain numbers is that many of the `unit` given, in the `width` and `height` returned too.
- `svgToStrokes`: shapes hidden by `visibility` are not drawn, nor a drawing whose own `<svg>` says `display: none`; a
  style that shows a shape wins over an attribute that hides it, as in a browser. A `transform` in a `style` attribute,
  which is not read, is warned of (`svg.transform`).
- `ik`: the numeric solver tries again from the other side of the arm before it says a target cannot be reached. On
  six arms it missed 2 of 360,000 reachable targets, where it missed 688. A target it cannot reach takes about twice as
  long to refuse.
- `planToolpath`: on an arm the numeric solver works, a stroke it could not get to from the end of the last one is tried
  afresh, as the pen is up. Of 400 drawings of two strokes in random places on a three-joint arm, 120 were refused as out
  of reach though each stroke alone was drawn; now none is.
- Refusals say NaN and Infinity by name, where they said `null`, and `planToolpath` gives its tolerance to three
  figures (`0.1 mm`, not `0.09999999999999999 mm`).

Upgrading: a drawing with lengths in mm, cm or in, or percentages, inside its shapes plots at a different size: look at
the preview before you draw it. One that uses plain numbers and has no `<svg>` inside another, as drawing programs save, is unchanged. No printed size moves.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/robots/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Removed

- `@rulecad/robots` no longer exports `refuse` or `zeros` (#491). `refuse` was `refusal`'s old name, kept for one
  release by 0.4.0; `zeros` (a chain's home pose, a joint value of 0 for each joint) was a helper of the package's own
  that had become public by accident.

Upgrading: write `refusal` where a program used `refuse` (the same function), and `new Array(chain.dof).fill(0)` where
it used `zeros(chain)`. No result changes and no printed size moves.

## 0.4.0: Finding codes listed with their meaning and fix; refuse is now refusal; README examples run as written

### Added

- `@rulecad/robots/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- `refuse(code, text)` is now `refusal`: it gives the Error back for you to throw (`throw refusal(code, text)`), where
  @rulecad/fea's `refuse` throws it itself (#490). One name now means one thing across the kit.

Upgrading: `refuse` still works for one more release and is the same function; move to `refusal`. No result changes.

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. The chain block imports `chain`;
  the block file's shape, a description rather than code, is marked not to be run. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.3.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave. The `Finding` type in kinematics.mjs is
  now this one (it already had `info`); `between` may also hold names.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/robots').Finding` (or `import type { Finding } from '@rulecad/robots'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

## 0.3.0: Gaits fail a body that tips or falls and a leg that drags; foot loads never below zero; Step blocks warn of coarse steps, refuse a bad maxRate and hold every axis to a rate

### Changed

- `gait.stable` judges every frame on three feet or more, even where other frames rest on two (a walk's three-foot
  frames were not judged at all), and fails a gait whose centre of mass is never over its feet: a trot with its centre
  of mass half a metre ahead used to come back `ok: true` with an info finding. `summary.best` says how near it comes.
  A gait that never has two feet down together fails too, and says so.
- `summary.clearance` is now an object, `{ least, lift, leg, point, at }`: the lowest point of any swinging leg (its
  joints and its foot, by forward kinematics) over the middle third of its swing, against the lift asked. It used to be
  the peak of the foot's own lift arc, which is the lift, so it could not fail. A new finding, `gait.clearance`, fails a
  leg that goes below the ground there.
- `footLoads` never gives a foot a load below zero: a foot whose even share would go below zero carries nothing and the
  rest share the weight again. On four feet or more the loads are an assumption (the stance is statically
  indeterminate), as the comment now says. The frames' feet no longer carry a `tips` flag; `gait.stable` says whether
  the body tips.
- `ok` is false when any finding fails, `gait.clearance` included.
- Refused now, each with its own code: `steps` that is not a whole number of 1 or more (`gait.steps`; 0 used to pass
  with a margin of Infinity), a phase outside 0 up to 1 (`gait.phase`), `friction` (`gait.friction`: it was taken and
  never used, and no check reads it) and a force for `legTorques` that is not three numbers (`leg.force`; two gave NaN).
  The result no longer carries `friction`.

For someone upgrading: read `summary.clearance.least` where you read `summary.clearance`; take `friction` out of a
gait's options; some gaits that passed now fail on balance or clearance, and a frame's torques can move a little where
a foot's load used to go below zero. No printed size moves.

- A `maxRate` that is not a number above 0 (0, a string, a negative) is refused with `steps.axes`, naming the axis, as
  `gaitBlocks` already did. Before, 0 and a string removed the cap and a negative slowed every move.

For someone upgrading: a machine with a mistyped `maxRate` now throws; a coarse direct-drive arm gets a new warning;
with no `maxRate` some moves take longer. `cad plot` always gives each axis its motor's rate, so its files change only
where a step is too coarse for the drawing (a new warning). No printed size moves.

### Added

- `stepBlocks` warns (`steps.resolution`) when whole steps can put the tool further off the line than half the plan's
  tolerance: half a step times the length of each axis's Jacobian column, added up over the axes, at every pen-down
  pose. The warning gives the worst error in mm and each axis's share. An arm at 0.5 steps per degree drawing a 35 mm
  circle at 0.1 mm used to pass with no finding, nearly 3 mm out.
- An axis with no `maxRate` is held to 8000 steps/s, the example streamers' limit, and the info finding `steps.maxRate`
  names the axes that took it. Pen-up travel was timed by tool speed alone, so a joint move that barely moved the tool
  could ask for 17,600 steps/s, which the streamer refuses.

## 0.2.0: unused names removed; needs Node 22.13 or later, the version the kit is tested on; an SVG nested far deeper than a drawing needs is refused in plain words

### Changed

- Names the code set and never read are gone. No printed size moves, and nothing a design or a check does changes.

- @rulecad/robots now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- `svgToStrokes` refuses an SVG whose elements nest more than 256 deep, with `svg.input` and the limit named. Before,
  a file 20,000 groups deep stopped it with "Maximum call stack size exceeded".
- `svgToStrokes` refuses, with `svg.input`, a drawing that flattens to more than 2,000,000 points (one curve with its
  control points far off the page made 16 million and filled memory) and a comment, CDATA section, `<?…?>` or
  `<!DOCTYPE` that is never closed (a megabyte of `<!--` took minutes to read). A transform made of many openings is
  read in one pass.

Upgrading: no drawing program nests that deep, flattens that far or leaves a comment open (browsers refuse such a
file); nothing else changes. No printed size moves.

## 0.1.4: a gait as step blocks (#199)
### Added

- `gaitBlocks(sequence, { axes, cycles, period, from, approach })`: a gait's frames in time as a `rulecad.steps/1` block
  file with `kind: 'gait'`, every driven joint an axis in each block, from a start pose through the cycles and back.
  Blocks keep to the gait's period where each axis's `maxRate` allows; a joint turning back slows the run so no axis
  changes speed by more than its `jump` (default `maxRate / 8`) and ramps stay within its `accel` (default
  `4 maxRate`), both estimates. Findings `gait.period`, `steps.rate` and `steps.jump`.

## 0.1.3: blocks no shorter than their line takes (#181)

### Added

- `stepBlocks` takes `minBlockTime`, the least seconds a move lasts: a shorter move's peak tool speed is held to its
  length over `minBlockTime`, and the finding `steps.blockTime` counts the moves slowed. A streamer that takes one
  line a block over a serial line falls behind on blocks shorter than their line takes to send.

## 0.1.2: a chain of slides' reach (Frames 3)

### Fixed

- A chain of slides alone takes its reach margin from its ends of travel, not an arm's span: a carriage on a frame
  had said it fell 159.59 mm short of a line it reached all of.
