# rulecad review: a JavaScript developer using the libraries alone (unit: journey-libraries)

STATUS: all seventeen libraries done (printcheck, fit, model-link, variables, versions, keyboard-layout, shapes, gears,
fixings, motors, robots, fea, topopt, flexures, frames, smooth, rules). Written 27 November 2026.
A second pass on 27 November replayed findings 1 (fit flush overlap) and 4 (flexures NaN) from the saved scripts: both
reproduce exactly as recorded. Only the JSON result was missing; it is now saved beside this file.

This report is one unit of an independent review of rulecad (github.com/JoniBach/rulecad, commit `e71ed25`). It
covers one journey: a JavaScript developer who installs the published npm packages and uses each library on its own,
from its README as published, without the `cad` command and without reading source. Source was read only afterwards,
to explain a finding.

- Replayable workspace: `/tmp/rulecad-review/scratch/journey-libraries/all/` (a fresh ESM project with the seventeen
  packages from npm). Scripts are in `all/tasks/` (30 of them). Each README's code blocks, extracted and run as
  written, are in `all/tasks/readme/<package>/` with a `summary.txt` in each. The TypeScript consumer is in
  `all/ts/`. The browser test is in `/tmp/rulecad-review/scratch/journey-libraries/cdn/` (`page.html`, `drive.mjs`,
  `page.out`). The notes I kept as I went are in `/tmp/rulecad-review/scratch/journey-libraries/running-log.md`.
- Run any script from `all/`, for example `node tasks/05-gears.mjs`.
- Versions used (npm, 27 Nov 2026): printcheck 0.3.3, fit 0.4.0, model-link 0.3.2, variables 0.3.7, versions 0.1.6,
  keyboard-layout 0.1.5, shapes 0.4.9, gears 0.3.4, fixings 0.1.8, motors 0.1.7, robots 0.1.4, fea 0.2.14,
  topopt 0.3.6, flexures 0.5.15, frames 0.1.13, smooth 0.2.2, rules 0.3.29; @jscad/modeling 2.12; Node 24.21 and
  Node 20.20.2; TypeScript 7.0.2 and 5.9.3; Google Chrome 158, headless.

## Assessment

Used alone, these libraries are much better than a 0.x version number suggests. Installing all seventeen takes
2.5 seconds, pulls in one third-party package and prints no warning. Every engineering number I could check by hand
came back right, usually to the last digit: a gear pair's centre distance and contact ratio, an M3 insert boss and an
M4 clearance hole, a NEMA 17's mount and torque curve, a three-joint arm's kinematics, a cantilever in the beam
solver, the textbook 60 by 20 MBB beam (127 steps, 218.80, as the published MATLAB code gives), a leaf spring, a
2020 beam's mass and a twelve-beam cut list. Where a README prints its example's output, the output I got matched it
line for line (12 blocks of 12). Wrong input is mostly refused by name with the valid values listed, which is rare in
any library. Every figure says where it comes from and how far to trust it.

What holds it back is the edges between the libraries and between the code and its documents, not the mathematics:

- Two results are wrong or unsafe without saying so. `@rulecad/fit` does not report an overlap when the two solids'
  faces are flush, which is the usual case in CAD. `@rulecad/fea`'s grid stress under-reads bending stress by about
  30% at the grid size its own README recommends.
- The libraries do not share conventions where they meet. A motor's torque is in N·m and a gear's strength takes
  N·mm (a silent thousandfold error, which I reproduced). Young's modulus is `E` in four packages and `modulus` in
  three. Six packages export a `printable` with four different meanings.
- The READMEs are of two kinds. The newer ones (fixings, gears, motors, robots, frames) are complete, runnable and
  exact. The older ones (shapes, model-link, smooth, topopt) each leave out something a stranger needs: shapes
  assumes a `cad` design's `v`; model-link never says how to read a decoded model; smooth does not give its point
  format and silently does nothing with the obvious one; topopt's headline check needs two options its README never
  names.
- TypeScript: declaration files ship with every package and many types are real, but four documented usages do not
  compile under `--strict`, and the declaration files themselves have 58 errors unless `skipLibCheck` is on.
- In a browser, twelve packages import from esm.sh and work. fixings, motors, frames and flexures do not, from
  either common CDN, without a bundling flag.

None of this needs redesign. Most of it is a week or two of tightening, and it is worth doing before advertising,
because these are the places a new user touches first.

## Scores (1 poor, 2 weak, 3 acceptable for a 0.x library, 4 good, 5 excellent)

| Dimension | Score | Why |
|---|---|---|
| install | 5 | 2.5 s, 18 packages, 12 MB, no warnings, no vulnerabilities; `require` and `import` both work on Node 20.20 and 24; types included; the heavy kernel (manifold-3d) is an optional peer. |
| discoverability | 3 | Names are guessable (`xModel` beside `x`) and the new READMEs have function tables, but four READMEs omit what a stranger needs, and there is no reference beyond READMEs of up to 1,645 lines. |
| readme_accuracy | 4 | Every number and every documented output I checked reproduces. The slips are small (one figure, one stale sentence, one un-awaited promise), but nearly half of all code blocks are fragments that cannot run as written. |
| types | 3 | A `.d.mts` for every module and real types for most models; but documented calls fail to compile, key results are `any` or `object`, and 58 errors appear without `skipLibCheck`. |
| api_ergonomics | 4 | Within one library the shape is consistent and the refusals are excellent. Across libraries, units, material keys and shared names disagree, and flexures and smooth accept bad input silently. |
| result_trustworthiness | 4 | Hand calculations matched everywhere and limits are stated honestly. Marked down for the flush-overlap miss in fit, the unannounced stress under-read in fea, and NaN results in flexures. |

## Strengths worth protecting

1. **Install is as light as it gets.** `npm install` of all seventeen: 2.5 s, 18 packages (the seventeen and
   @jscad/modeling), 12 MB, 0 warnings, 0 vulnerabilities. printcheck alone is one package and 80 KB. manifold-3d,
   which by itself brings 38 packages and about 50 MB, is an optional peer and is asked for by name only when used
   (`the manifold engine needs manifold-3d: npm install manifold-3d`).
2. **The numbers are right.** Checked against hand calculations and published references (listed at the end):
   gears, fixings, motors, robots, the beam solver, flexures, frames and topopt all agreed, most to rounding.
3. **The libraries agree with each other.** Two printed gears placed at `mesh().centre` and turned by `phase()`
   measure 0.0714 mm apart with `@rulecad/fit`; 0.15 mm of backlash at 20° is 0.0705 mm in theory. Manifold's own
   `minGap` and `fit.closest` agree to 3e-8 mm. A leaf spring's stiffness is the same in flexures and in the beam
   solver to sixteen digits.
4. **READMEs that print their output are exact.** fixings: 15 of 15 blocks run as written and 10 of 10 printed
   outputs match line for line. The same holds for the gears, motors and robots examples.
5. **Refusals by name.** `fixingModel('M3x13 cap')` answers "an M3 screw is not sold 13 mm long: the nearest are
   12 mm and 16 mm (m3.lengths: …). For a length you know you can buy, pass { anyLength: true }". Of about 140 wrong
   inputs I tried across the kit, roughly four in five were refused this way or answered with a finding; the
   exceptions are findings 4, 7 and 18.
6. **Provenance on every figure.** `m.figures.clearance` carries its value, unit, kind (`spec`, `measured`,
   `community`, `estimate`), source and date. Results say what they rest on (`rests`), and READMEs say what was not
   read at first hand ("VDI 2230 … Neither was read at first hand for this package").
7. **Honest limits.** fea's README has a table of how stiff a grid is against cells through the depth, and I
   measured the same figures (−11.9%, −3.5%, −0.8%). robots says its numeric solver is local. topopt reports what did
   not work (three stress-limit attempts) beside what did.
8. **Browser and Node from one file.** Twelve packages load from esm.sh in headless Chrome with no build step and
   do real work: a 3MF written in the page, the MBB beam optimised in 2.1 s.

## Findings, most severe first

Confidence: **reproduced** (I ran it and saw it), **read** (the code or document shows it), **suspected**.

### 1. `@rulecad/fit` does not report an overlap when the overlapping solids' faces are flush (high, correctness, reproduced)

Where: `packages/fit/fit.mjs:172-195` (`overlapAt`, `overlap`); the fit README.

`all/tasks/02b-fit-overlap.mjs`. Cube A is 10 × 10 × 10 on the bed at the origin. `vol∩` is the true intersection
volume from JSCAD.

```
flush overlap 2mm along x (same y,z extents)   vol∩ 200   closest 0  closestAt {"gap":0,"at":[5,-5,0]}    overlapAt null
same footprint, shifted in x and z (y flush)   vol∩ 160   closest 0  closestAt {"gap":0,"at":[5,5,10]}    overlapAt null
identical cube (coincident)                    vol∩ 1000  closest 0  closestAt {"gap":0,"at":[-5,-5,0]}   overlapAt null
thin bar through the middle, flush ends        vol∩ 40    closest 0  closestAt {"gap":0,"at":[-5,-1,4]}   overlapAt null
general overlap (offset all axes)              vol∩ 112   closest 0  closestAt {…,"overlap":true}         overlapAt [5,5,2]
bar poking through both faces                  vol∩ 40    closest 0  closestAt {…,"overlap":true}         overlapAt [-5,-1,4.29]
```

The README says "Two solids that run into each other … `closestAt` says `overlap: true` and where … Touching faces
are not an overlap." The code looks for an edge of one passing through the inside of a face of the other, or a
corner strictly inside the other. With flush faces the edges lie in the other's face planes and the corners lie on
its surface, so neither test fires. `closest()` still returns 0, so a check of "gap at least x" stays safe. What is
lost is the difference between touching (fine) and interfering (a fault), which is the question an assembly asks.
Axis-aligned parts with shared planes are the normal case in CAD.

Fix: add a test with points that are inside when solids overlap flush. Take each face's centroid, moved a few
micrometres along the inward normal, and test it with `inside()` against the other solid, both ways. Add the four
failing cases above as tests.

### 2. The grid solver's `stress` under-reads bending stress and the README gives no figure for it (medium, borderline high; result trust; reproduced)

Where: `@rulecad/fea` README lines 21 and 39 to 60; `packages/fea/fea.mjs:596` (`centreStress`) and `:648`
(`analyse`).

`all/tasks/09-fea.mjs`. Cantilever 100 × 10 × 5 mm, E 2680 MPa, 10 N at the tip, the load spread over the end face.
Hand root stress 6FL/bh² = 12.00 MPa. Largest value in `r.stress[0]`:

```
2 cells through the depth   4.98 MPa  (−58%)        4 cells   8.43 MPa  (−30%)
10 cells                    10.55 MPa (−12%)        20 cells  12.20 MPa (+2%, the clamped corner)
```

`stress` is each cell's value at its centre, so the outer fibre of anything that bends is read at (1 − 1/n) of its
half depth, on top of the grid being too stiff. The README has a careful table for stiffness against cells through
the depth and says "give every member that bends at least four cells". It has nothing for stress. At those four
cells a strength check made with `r.stress` is about 30% on the unsafe side. topopt's stress limits rest on the same
quantity (its README does say the limit holds "on the optimiser's own cells, not on finer ones"). The beam solver in
the same package returns 12.000 MPa. I rate this medium because the number is what its label says; the harm is that
a reader takes it for the part's peak stress.

Fix: add a stress column to the "How fine a grid" table. Say in the `r.stress` comment that it is a cell-centre
value. Consider returning a surface estimate beside it (extrapolated to the free face, or recovered at the nodes),
and a finding when the peak sits in a member under about eight cells thick, as `thin` already does for stiffness.

### 3. Documented usage does not compile in strict TypeScript, and the shipped declarations have 58 errors of their own (medium, types, reproduced)

Where: `all/ts/consumer.ts`, `all/ts/probe.ts`, `all/ts/all.ts`; the generator is `scripts/types.mjs`.

Good first: every package ships a `.d.mts` for every module (102 files for 102 modules), `exports` carries `types`,
and a strict consumer gets real types for most models (`GearModel`, `Fixing`, `Hole`, `Profile`, `Beam`, `Motor`,
`Chain`, `Finding[]`, `StaticResult`, the `ik` result with its literal unions). Misspelt keys are caught:
`'modul' does not exist in type 'GearSpec'. Did you mean to write 'module'?`. `leafModel({ length, width })` is
refused at compile time for its missing `thickness`, which the run time lets through (finding 4).

But, with `npx tsc --noEmit --strict` (TypeScript 7.0.2 and 5.9.3 give the same):

```
closestAt(a, b).overlap                 TS2339 Property 'overlap' does not exist on type '{ gap: number; at: Point | null; }'   (the fit README documents it)
hole('M4', { depth: 4 }).model          TS2339 Property 'model' does not exist on type 'object'                                 (fixings README, first example)
insertBoss('M3').model.outer            TS2339 Property 'outer' does not exist on type 'object'                                 (fixings "Start here")
check(tris, printer, { slice: false })  TS2353 'slice' does not exist in type '{ eps?…; parts?… }'                              (printcheck README)
mesh(a, b)                              any            discretise(p: any): any
spur(…), leaf(…), shell(…), hole(…)     object         (every JSCAD solid)
findings in fixings, motors, frames,    object[]       so `m.findings[0].text` does not compile
  gears models, and smooth()'s result
beamModel('2020-misumi-hfs5')           compiles with no length; throws at run time
```

With `skipLibCheck: false`, which is TypeScript's default, `npx tsc -p ts/tsconfig.all.json` reports 58 errors inside
`node_modules/@rulecad`: frames 45 (TS2304 "Cannot find name 'kind'" and TS2686 "'text' refers to a UMD global", in
generated blocks such as `export namespace BELT_DEFAULTS { namespace tension { export { text as rule }; export { kind }; … } }`),
flexures 4, topopt 3, shapes 2, printcheck 2, smooth 1, gears 1 (TS2339: an option the function destructures but its
JSDoc type omits, for example `gears/core.d.mts(145)`: `{ centre, width }?: { centre?: number }`). With
`skipLibCheck: true` all is clean.

Fix: in CI, after `scripts/types.mjs`, type-check a consumer file with `skipLibCheck: false`, and compile each README
example as TypeScript. Give `Finding` one exported type and use it everywhere. Type JSCAD solids as `Geom3` from
@jscad/modeling, with an intersection for `.model`. Add `@returns` to `mesh` and apply the existing `Problem` typedef
to `discretise`. Add the missing options (`slice`, `onLayer`, `width`, `overlap`) to their JSDoc types. Write rule
tables like `BELT_DEFAULTS` with `/** @type {Record<string, Rule>} */` so the generator emits a type, not a namespace.

### 4. flexures models return NaN, not a refusal, when a required dimension is missing or misspelt (medium, robustness, reproduced)

Where: `packages/flexures/core.mjs:30-35`. `need` skips a key that is absent:
`if (!(k in p) || p[k] === undefined) continue;`.

`all/tasks/11b-flexures-missing.mjs`:

```
leafModel({ length: 40, width: 8 }, pla)          -> stiffness NaN, travel(0.02) NaN, strain(5) NaN
leafModel({ length: 40, thick: 1.26, width: 8 })  -> NaN  (a misspelt key)
fixedGuidedModel, parallelGuideModel, serpentineModel, notchHingeModel, livingHingeModel, snapHookModel,
bistableModel, cartwheelModel with only { length, width } -> NaN
printable(…) with that model -> "warn undefined mm thick is NaN lines of 0.42 mm …", "fail … the material sees NaN% strain …"
leaf({ length: 40, width: 8 })   -> JSCAD's own "size must be an array of width, depth and height values"
leafModel(spring) (no material)  -> "TypeError: Cannot destructure property 'E' of 'm' as it is undefined."
```

A value that is present and wrong is refused well ("leafModel: thickness is a size above 0 (got -1)"). One that is
absent passes, and NaN then compares false with every limit a caller sets. gears, fixings, motors and frames refuse
the same mistake by name ("gearModel: module is a size above 0 (got nothing)").

Fix: give each model the list of sizes it requires and have `need` refuse an absent one with the same sentence ("got
nothing"). Refuse a missing material by name. One helper and one test per model.

### 5. Torque is N·m in motors and fixings and N·mm in gears, with nothing to catch the mix (medium, API consistency, reproduced)

Where: gears README, "How strong it is" ("Given a torque (N·mm)"); motors README (figures in "N m"); fixings README
("torques in newton metres").

`all/tasks/17-cross-library.mjs`, the natural pipeline of a motor driving a printed pinion:

```
motors: performance(nema17, { speed: 300 }).output.torque = 0.4172            (N m)
gears.strength(pinion18, { width: 6, material: PLA, torque: 0.4172 })   -> pass | at 0 N·m the teeth see 0 MPa at their roots …: 1559.8× under PLA's 39 MPa
gears.strength(…, torque: 417.2)                                        -> warn | at 0.417 N·m the teeth see 25 MPa …: 1.6× under PLA's 39 MPa, under the 2× asked
```

Each library is right by its own README. Together, the obvious composition turns a warning into a pass with a
margin of 1,560. The only clue is "at 0 N·m" in the finding's text.

Fix: choose one unit for torque at every public surface (N·m, which two of the three already use and which the
findings print) and convert inside gears and `fea/frame` where N·mm is natural. Failing that, name the unit in the
key (`torqueNmm`), and have `strength` warn when a torque rounds to "0 N·m".

### 6. fixings, motors, frames and flexures do not import from a CDN's default URL in a browser (medium, packaging, reproduced)

Where: `cdn/page.out`, `cdn/page2.out`, `cdn/page3.out`. The JSON imports are in `fixings/model.mjs`,
`frames/catalogue.mjs`, `motors/motors.mjs` and eight more modules (304 imports).

```
FAIL esm.sh fixings          | Failed to fetch dynamically imported module: https://esm.sh/@rulecad/fixings   (also motors, frames, flexures)
FAIL jsdelivr +esm fixings   | Unexpected identifier 'assert'                                                 (also motors, frames, flexures; esm.run too)
OK   esm.sh fixings ?bundle  | M4 hole 4.6        (motors?bundle, frames?bundle, flexures?bundle also work)
```

These read their figures with `import m3 from '@rulecad/rules/m3.json' with { type: 'json' }`, which is standard and
right. esm.sh's build drops the attribute (`import Bs from "/@rulecad/rules@^0.3.28/m3.json"`) and serves that URL as
`application/json`, which a browser refuses as a module. jsDelivr rewrites it to the withdrawn `assert { … }` form.
None of these four READMEs claims browsers, so no claim is false, and the seven READMEs that do claim browsers
(printcheck, variables, keyboard-layout, model-link, fea, topopt, robots) are all true. It matters because the two
CDNs a stranger tries first both fail with an opaque message, and because a web front end is one of the two next
steps being considered.

Fix: the smallest is a line in each of the four READMEs ("in a page: `https://esm.sh/@rulecad/fixings?bundle`") and a
browser test that imports each package the way the kit's own pages do. More robust: have `@rulecad/rules` also
publish each set as a module (`m3.mjs` with `export default`), generated at release, and import those; JSON stays
the source.

### 7. `smooth()` returns a route of plain `{x, y}` points unchanged, with no error, and the README does not give the point format (medium, usability, reproduced)

Where: the smooth README ("`tracks` are `{ route, net }`"); `packages/smooth/core.mjs:16` (the format, in a comment)
and `:95`.

`all/tasks/13-smooth.mjs`:

```
route of { x, y }                 11 -> 11 points      route of { route_type: 'wire', x, y }   11 -> 2 points
route of { x, y, layer, width }   11 -> 11 points      route of [x, y] arrays                  11 -> 11 points
```

Every point must carry `route_type: 'wire'`, which is in a source comment and not in the README. The return value
(an array of routes in the order given) is not in the README either. Wrong input is raw here, unlike the rest of the
kit: `smooth()` gives "TypeError: obstacles is not iterable"; a track with no route gives "Cannot read properties of
undefined (reading 'length')"; `shape: { circ: … }` gives "Cannot read properties of undefined (reading 'map')";
`clearance: -1` is accepted; `smoothCircuit({})` gives "json is not iterable".

Once the format is right it works well (`all/tasks/13b-smooth.mjs`): a zig-zag of 22.36 mm becomes a straight
20.00 mm; a pad of another net on the straight line is passed with 0.354 mm of copper gap against the 0.15 asked;
same-net and other-layer pads are ignored; a via stays where it is.

Fix: state the point and return formats in the README with a ten-line runnable example. Treat a point with `x` and
`y` and no `route_type` as a wire, or refuse it by name. Validate tracks, obstacles and clearance.

### 8. The shapes README cannot be followed outside a `cad` design (medium, docs, reproduced)

Where: the shapes README, every code block (`all/tasks/readme/shapes/summary.txt`: of 7 blocks, 6 fail as written
and the seventh only defines a function).

The examples use `body`, `extrudeLinear`, `v['608']`, `v.x1c`, `v.hole`, `fixings.…` and `v.ops` with no word on
where they come from. I got there by guessing from the variables README:

```js
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import b608 from '@rulecad/rules/bearing-608.json' with { type: 'json' };
const v = resolve({ uses: ['x1c', 'bearing-608'], variables: {} }, { sets: { x1c, 'bearing-608': b608 } }).values;
bearingSeat(v['bearing-608'], { fit: 'press', printer: v.x1c, … }).seat.pocket   // 22.05, as the README says
```

The same recipe is what lets printcheck take the kit's printer (`check(tris, v.x1c)`), and it is written down
nowhere (`all/tasks/14-shapes-rules.mjs`). Passing the rule set itself is refused, clearly, by printcheck and
shapes, while fixings takes it as `{ name, rules }`: three ways to hand over the same printer. Also `ops()` returns a
Promise and the README does not say to await it (`Object.keys(ops())` is `[]`).

Fix: one short section, repeated in rules, shapes, printcheck and variables: "the kit's rule sets as plain values in
your own code", with the four lines above. Make shapes' examples self-contained. Say `await ops()`.

### 9. topopt's headline check cannot be set up from its README, and five of its six code blocks have no imports (medium, docs, reproduced)

Where: the topopt README; the options are only in a comment at the top of `topopt.d.mts`.

The README's proof of correctness is "The MBB beam (60 × 20, volume 0.5): 127 steps to a compliance of 218.80 … with
projection off". A half MBB beam needs roller supports. Neither `fix: 'x'` on a support nor `projection: false`
appears in README.md; I found both in the declaration file. With them and a filter of 1.5, which the README also
does not give, I got exactly 127 steps and 218.80 in 2 s, in Node and in Chrome (`all/tasks/10-topopt-mbb.mjs`). The
README also never says how `result.density` is laid out (my first picture of it was scrambled), and it uses
`surface` and `reduce` in blocks that import nothing.

The 3D example, with an import line added (`all/tasks/10b-topopt-3d.mjs`), ran 282 steps in 460 s of solving on
this loaded eight-core machine. The README gives no idea of the time. Its result is one closed piece with no
islands, but the kit's own printcheck gives it three warnings: `print.ledge` twice (0.8 and 0.9 mm) and
`print.overhang.sliced 34.7 mm² of layers lie out past what the layer below holds at 45° and a line … needs supports
or another orientation`, where the README's comment says "printable standing this way up: no supports". (The README
does describe a further `printable()` clean-up that `cad optimise` applies; the example does not call it.)

Fix: a table of every `discretise` option in the README (it exists as a typedef; apply it as the function's type
too). The MBB beam as a runnable block with its output. Imports on every block. A line on run time. Call
`printable()` in the 3D example, and test that example's surface with printcheck.

### 10. model-link's README never says how to read a decoded model (low, docs, reproduced)

`back.parts` is `[["tray","part","tray",0,28],["logo","part","logo",28,192,2]]` (positional tuples, typed `any[]`),
and `back.p`, `back.t` are quantised integers. The functions needed, `triangles(model, part)`, `partsOf(model)` and
`fromSTL(bytes)`, exist and work (`all/tasks/03b-model-link-reread.mjs`: all 660 corners back within 0.01 mm; STL
volume 8262.338 against 8262.316 in) but are not in README.md. I found them by listing the module's exports. An STL
reader is worth advertising. There is no 3MF reader; I re-read mine with `unzip` (228 triangles, 2 objects, extruders
1 and 2). The writers add 8 triangles to my 220 with the volume unchanged, and the README does not say why.

Fix: add three lines to the example (`partsOf(back)`, `triangles(back, part)`, `fromSTL(bytes)`), and one sentence on
what the writers do to the mesh.

### 11. Material keys differ between the data and the libraries that use it (low, API consistency, reproduced)

`@rulecad/rules` materials are `{ modulus, modulus_z, strength, poisson, density }`. frames and fixings read those
names. fea, topopt, flexures' models and `gears.toothStress` want `{ E, nu }`; `gears.strength` wants `strength`;
flexures' lamina functions want `{ modulus, strength }` again. `all/tasks/17-cross-library.mjs`:

```
flexures.leafModel(spring, rules' pla values)  -> Error: leafModel: the material needs a modulus E above 0 MPa (got undefined)
gears.toothStress(…, material: rules' pla)     -> Error: toothStress: the material needs a modulus E (MPa) and a Poisson's ratio nu
```

The errors are clear, so this costs minutes, not correctness. Fix: accept both spellings everywhere through one small
`material()` normaliser (in variables or rules) and document one.

### 12. Shared names mean different things in different packages (low, API consistency, reproduced)

Eighteen names are exported by more than one package. The ones that will confuse: `printable` in six packages with
four meanings (gears `(model, printer, width)`, flexures `(shape with travel, printer, material, model)`, fixings,
frames and motors `(model)`, and topopt's, which rewrites a density field); `beamModel` in flexures and frames
(different things); `mesh` in gears (a gear pair) and model-link (a triangle mesh); `check` in printcheck and
model-link; `outline`, `size`, `inside`, `bounds`. Findings use `level: 'info'` in fixings, frames and robots, beyond
the `pass | warn | fail` the project states. `mountModel('nema17', …)` refuses a name ("give a motor's model
(motorModel), not "nema17"") where every fixings function takes "a model or a name".

Fix: keep `printable(model, printer?)` for "findings about how this prints" and rename topopt's (`makePrintable`).
Accept a name wherever a model is taken. Add `info` to the stated convention.

### 13. Nearly half of all README code blocks cannot run as written (low, docs, reproduced)

`all/tasks/readme/<pkg>/summary.txt`: 85 blocks, each run with `node` exactly as extracted; 48 run and do
something.

| Package | Run as written | Notes |
|---|---|---|
| fixings | 15 of 15 | 10 of 10 printed outputs match |
| frames | 16 of 23 | 6 have no import line; 1 throws on purpose (a documented refusal, mid-block) |
| flexures | 9 of 14 | 4 have no import; 1 uses `pla` and `x1c` defined in an earlier block |
| fea | 2 of 4 | 2 use a `model` or `tubes` described in a comment |
| motors, gears, robots | 2 of 3, 1 of 2, 1 of 3 | the rest are one-line fragments or a format description |
| topopt | 1 of 6 | 5 have no import |
| shapes | 0 of 7 | finding 8 |
| printcheck, fit, model-link, versions, smooth | 0 of 1 each | need the reader's `triangles`, `shapeCode`, `circuitJson` |
| keyboard-layout | 0 of 2 | need `layout`, `rawData` |
| variables | 1 of 1 | |

No block that is complete in itself fails. The gap is that the small, older READMEs never show how to make their
input. printcheck's says "Any CAD library's output works once triangulated" and leaves the ten lines of JSCAD to
triangles to the reader; I needed them in most scripts of this journey.

Fix: export one helper, `triangles(geom3)`, from shapes or printcheck and use it in every README. Extend whatever
keeps fixings' examples exact to every package (extract, run, compare).

### 14. The numeric inverse kinematics calls about 0.5% of reachable targets unreachable (low, correctness, reproduced)

`all/tasks/08b-robots-ik-rate.mjs`: a yaw, shoulder, elbow arm; 3,000 targets made by `fk` from poses inside the
limits. `ik` with no start returned `ok: false, code: 'limits'` for 16. One of them
(`all/tasks/08-robots.mjs`): target [-100.69, -5.93, -72.83], made from q [3.4, 83.1, 104.6], answered "stopped at
the limit of joint "base", 11.644 mm from the target". The README says a numeric solution is local and that several
starts are tried, and the error is on the cautious side, so `reach()` under-reports a little. The closed-form
two-link solver had 0 wrong in 3,000.

Fix: add starts that mirror the first joint (q1 ± 180° with the arm folded back) before giving up with `limits`.
Give the measured rate in the README.

### 15. printcheck says nothing about what it does not check, or what `warn` and `fail` mean (low, docs, reproduced)

`all/tasks/19-printcheck-cases.mjs`. It caught every case that should be caught: a 30 mm arm in mid-air, a 20 mm
bridge, a floating cube, a sphere, a 60° slope, an open mesh, an inside-out mesh, a part bigger than the bed. Two
things a stranger would not expect. A wall 0.3 mm thick (thinner than a 0.42 mm line) and a 0.4 mm cube pass with
nine passes and no finding. A cube floating 10 mm above the bed is three `warn`s and no `fail`, so a caller who gates
on `fail` lets it through. Neither is wrong by the README, which lists what is checked. It has no list of what is
not (wall thickness, small features, warping) and no line on how to read the levels.

Fix: a "Not checked" list and a sentence on levels ("fail: cannot print as it is; warn: prints only with supports or
care"). Consider a thin-wall check from `line`.

### 16. The GitHub README runs ahead of npm for flexures and topopt (low, process, reproduced)

`all/tasks/18-drift.mjs`. Each package's npm page links to the README on `main`, which today documents 15 flexures
functions (`kreslingTube`, `waterbomb`, `youngBistable`, …) and 6 topopt functions (`processFilter`, `toolFilter`,
`thin`, …) that the npm releases (0.5.15 and 0.3.6) do not export. The `publish` workflow failed or was cancelled on
26 November and was in progress when I looked. Fix: a publish step that fails loudly, and a line at the top of each
README naming the version it describes.

### 17. Small slips in the documents (low, docs, read)

- motors README: the prose says the D-bore is "4.8 mm over its flat"; its own output block and the code say 4.7.
- rules README, near the end: "Not yet here: item's profiles, the 5 mm slot, V-slot, the small 10 and 15 mm beams,
  inch series and plain sections". All six are in the table above it and in the package.
- topopt README: `[@rulecad/fea](../fea)` and `reference/lbracket.svg` are relative, and `reference/` is not in the
  published tarball (6 files), so the link and the picture depend on how npmjs.com resolves them (suspected broken;
  I did not load the page). The same question for `drawings/*.svg` and `vocabulary.json` in rules, though those
  files are in its tarball.
- motors: the mount's 22.5 × 2.4 mm boss pocket opens at z = 0, so a plate printed as drawn gets `warn 16.6 mm bridge
  at z 2.4 … needs supports` from printcheck. Neither the README nor `mountModel().findings` says to print it the
  other way up (`all/tasks/07-motors.mjs`).

### 18. A handful of raw TypeErrors where the rest of the kit names the fault (low, robustness, reproduced)

`fromParts()` gives "Cannot read properties of undefined (reading 'flatMap')"; `stl(rawTriangles)` gives "…
(reading 'length')"; `versions.compare({}, {})` gives "… (reading 'variables')"; `keyboard-layout.keys()` gives "…
(reading 'rows')"; `fit.closest([], a)` returns `null` (not Infinity, not a throw); `fea.grid({ nx, ny })` with no
`h` silently takes 1 mm, and `analyse` with no `thickness` takes 1 mm.

## The journey, library by library

| Library | Task | Result | Script in `all/tasks/` |
|---|---|---|---|
| install | all seventeen into a fresh ESM project | 2.5 s, 18 packages, 12 MB, 0 warnings, 0 vulnerabilities; printcheck alone 0.9 s, 1 package, 80 KB | `../install-nopeers.log` |
| printcheck | check a JSCAD L-bracket with two holes | first try; 412 triangles in 1.1 s; one sensible warning for the horizontal hole's roof | `01-printcheck.mjs` |
| fit | peg r 2.5 in hole r 2.7 | 0.19904 mm, the exact answer for 32-sided circles; 0.19994 at 128 sides | `02-fit.mjs` |
| model-link | link round trip; STL and 3MF written and re-read | first try; 1,552-character link; corners within 0.01 mm; 3MF has two parts on extruders 1 and 2; identical bytes with a fixed date | `03-…`, `03b-…` |
| variables, versions, keyboard-layout | README examples | every documented value (137.48; major, "interface slot 4.2 → 4.25"; width 4, depth 2); `process.exit(1)` in an expression refused | `04-…`, `04b-…` |
| gears | 20 and 40 teeth, module 1.5 | centre 45 (hand: 45), ratio −0.5, contact ratio 1.635186 (hand: the same to 12 digits); solid print-checks clean | `05-gears.mjs` |
| fixings | M3 insert boss and M4 clearance hole | boss hole 4.0, depth 6.7, wall 1.6, outer 7.2 (CNC Kitchen); M4 hole 4.6 = ISO 273's 4.5 + 0.1 compensation; part print-checks clean; screw chosen: M3x8 | `06-fixings.mjs` |
| motors | NEMA 17 mount in a 5 mm plate | holes at ±15.5 (31 mm), pocket 22.5, M3 × 9 with 4 mm engaged; the motor's solid touches the plate with no overlap; torque curve equals hand calculation | `07-…`, `07b-…` |
| robots | inverse kinematics of a three-joint arm | `fk` equals my closed form to 2e-14 mm; Jacobian equals central differences; 0.2 ms a solve; 0.5% false "limits" (finding 14) | `08-…`, `08b-…` |
| fea | cantilever against hand calculation | beam solver exact (3.00943 mm with shear; rotation; 12.000 MPa; Euler buckling within 0.2%); grid as its README's table says; grid stress low (finding 2) | `09-…`, `09b-…` |
| topopt | 60 × 20 MBB beam | 127 steps, 218.80, as published; needed undocumented options (finding 9) | `10-…`, `10b-…` |
| flexures | leaf spring against the closed form | 0.16753149 N/mm = E w t³/4L³ = the beam solver; NaN on a missing size (finding 4) | `11-…`, `11b-…` |
| frames | 2020 beam and a cut list | 147.8 g = 182.5 mm² × 300 mm × 2.7 g/cm³; twelve beams from one 4000 mm bar, 834 mm left (hand: the same) | `12-frames.mjs` |
| smooth | a zig-zag track | 11 points to 2 once the point format was guessed (finding 7) | `13-…`, `13b-…` |
| shapes, rules | README examples standalone | work once `v` is made by hand (finding 8) | `14-shapes-rules.mjs` |
| manifold-3d | the optional engine | 7.4 s, 38 more packages, about 50 MB (its own dependencies: sharp, esbuild-wasm, gltf-transform); same volumes as JSCAD; `gap()` equals `fit.closest` | `16-manifold.mjs` |
| CommonJS | `require()` of each package | works on Node 24.21 and 20.20.2 (both can require ES modules); there is no `require` export condition, so a Node before 20.19 or 22.12 gets ERR_REQUIRE_ESM | `15-cjs.cjs` |
| Node 20 | the journey scripts | all thirteen exit 0 on Node 20.20.2 | the same scripts |
| browser | import from esm.sh in headless Chrome | 12 of 16 code packages work; 4 need `?bundle` (finding 6) | `../../cdn/page.html` |
| TypeScript | strict consumer of five packages, then all | real types; four compile errors on documented usage; 58 declaration errors without skipLibCheck (finding 3) | `../ts/` |

Moments of confusion, with their cause:

1. printcheck: "how do I get triangles from JSCAD?" The README says any output works "once triangulated" and stops.
2. model-link: "what is `back.parts`, and how do I get my triangles back?" Not in the README (finding 10).
3. motors: `mountModel('nema17', …)` was refused; fixings had taught me a name works everywhere (finding 12).
4. topopt: "how do I hold only x?" and "how do I turn projection off?" Not in the README (finding 9). Then the
   density array's order.
5. topopt 3D: the example ran for nearly eight minutes with no output and no word in the README. I thought it had
   hung.
6. smooth: the first call returned my zig-zag untouched with no message (finding 7).
7. shapes: where `v` comes from (finding 8), and `ops()` being a Promise.
8. Composing motors and gears: the torque unit (finding 5).
9. Composing rules and flexures: `modulus` against `E` (finding 11).
10. Chrome: "Failed to fetch dynamically imported module" for fixings, with no reason given (finding 6).

## References I checked formulas and figures against

- Gears: centre distance a = m (z1 + z2) / 2 and the contact ratio from tip and base radii (ISO 21771; Dudley,
  *Handbook of Practical Gear Design*); Lewis bending σ = F_t / (b m Y), Y(18) = 0.309 (Shigley, table 14-2);
  normal backlash j_n = j_t cos α.
- Fixings: ISO 273 clearance holes (M3: 3.2, 3.4, 3.6; M4: 4.3, 4.5, 4.8); CNC Kitchen's heat-set insert sheet (M3
  standard: hole 4.0, wall 1.6, length 5.7); stress area A_t = π/4 (d − 0.9382 P)² = 5.03 mm² for M3; class 8.8 proof
  stress 580 MPa (ISO 898-1), giving 2,918 N; thread shear area 0.875 π d L_e; T = K d F with K = 0.2. The numbers
  of the README's strength example reproduce by hand (1114.1 N, 2917.9 N, 833.3 N, 58.9 MPa).
- Motors: the NEMA 17 face (31 mm holes, 22 mm boss, M3, 5 mm shaft); stepper corner speed 60 V / (2 L I N) =
  600 rpm for 24 V, 3 mH, 2 A, 200 steps; A4988 V_ref = 8 I R_s with R_s 0.068 Ω.
- Robots: the planar two-link inverse (Craig, ch. 4); my own closed-form forward kinematics for yaw, shoulder,
  elbow; a central-difference Jacobian.
- fea: Euler-Bernoulli F L³ / 3EI and Timoshenko's shear term F L / (κ G A), κ = 5/6; end rotation F L² / 2EI;
  σ = 6 F L / b h²; Euler's fixed-free load π² E I / (2L)².
- topopt: Andreassen et al. (2011), the 88-line code's MBB beam (the README's 127 steps and 218.80, reproduced).
- Flexures: cantilever k = 3EI / L³ = E w t³ / 4L³; root strain 3 t δ / 2L²; fixed-guided 12EI / L³.
- Frames: mass = area × length × density; first-fit packing with a 3 mm kerf on every cut and a 10 mm trim.

## Coverage

Read in full, as published in `node_modules/@rulecad/*/README.md`: the READMEs of printcheck, fit, model-link,
variables, versions, keyboard-layout, shapes, gears, motors, robots, fea, topopt, smooth and rules;
`model-link.d.mts`; the head of `topopt.d.mts`.

Read in part: the fixings README (lines 1 to 512 and the formulas table; pins, printed bolts, magnets and annular
snaps only as run code blocks); the frames README (lines 1 to 300 and 545 to 610; the other sections only as run
code blocks); the flexures README (lines 1 to 75; the rest only as run code blocks). Source read afterwards, only to
explain findings: `fit.mjs` lines 172 to 195, `flexures/core.mjs` lines 24 to 56, `smooth/core.mjs` lines 16 and 95,
`fea.mjs` signatures.

Not covered, or too thinly to judge: fixings' pins, printed bolts, magnets, annular snaps and printed threads beyond
"the README block runs"; frames' joins, fittings, guides, belts, panels, jigs, squaring and generators beyond the
same; flexures' 140 other exports (lamina, lattices, kirigami, its beam solver, the catalogue); gears' planetary,
compound, worm, bevel and `contact()`; topopt's stress limits, mechanisms and process filters; `fea/layout`, `sizing`
and `fea/threads`; robots' toolpaths, step blocks and gaits beyond the README example; `smoothCircuit` and
`finishCircuit` on a real board; keyboard-layout's `fromKLE` beyond one case; how npmjs.com renders each README;
Windows; Firefox and Safari; bundlers (Vite, webpack, esbuild); Deno and Bun; whether Bambu Studio opens the 3MF (I
checked its structure, not a slicer).

Experiments: 30 scripts and about 20 one-off commands, plus 85 README code blocks run as written, three browser
pages and three TypeScript projects.

Limits: the machine was shared and heavily loaded (load average 9 to 10 on 8 cores), so timings are upper bounds,
most of all the 460 s 3D optimisation. That one task ran past the three-minute guideline, in the background. Node 20
was tested at 20.20.2 only, not at the stated floors of 20.0 and 20.10. The severity of finding 2 is a judgement: a
reader who counts an unannounced 30% under-read of stress as "a wrong engineering number" would rate it high.

REPORT COMPLETE
