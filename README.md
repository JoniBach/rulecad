# rulecad

A kit for designing physical things you can trace, check, share and print. Small pieces, each useful alone: plain
JavaScript modules, the same in a browser and in Node 22.13 or later, no build step, with types for your editor, MIT
licensed (the rule data is CC0). Most packages depend on nothing but each other; those that make solids take JSCAD as
a peer (the copy you already have), the `cad` command brings JSCAD and three.js, and `@rulecad/pcb` depends on the
tscircuit tools. The table below says what each one needs.

![The soap tray every new project starts with: front, side, top, bottom and two three-quarter views](https://raw.githubusercontent.com/JoniBach/rulecad/main/docs/gallery/soap-tray.png)

The soap tray every new project starts with, as `npx cad preview home/soap-tray` draws it (a photograph of one
printed will go beside it). [The gallery](docs/guides/gallery.md) has a picture of each of the kit's own designs:
gearboxes, a drawing arm, frames of beams, optimised parts and a keyboard board.

**Documentation:** [a page for each library](https://jonibach.github.io/rulecad/docs/), with live demonstrations of
the ones that run in a browser. [Use it in a browser](docs/guides/browser.md) says how to load the libraries in a page:
from a CDN with the kit's import map, from a CDN alone, or from your own copy of the files.

**The tool:** [`@rulecad/cad`](packages/cad) is the `cad` command that puts them together. Design in JSCAD from
rules you can trace, check for printing and fit, version by what fits, share as a link, and export for the printer:

```sh
npm create rulecad my-designs      # a project with a soap tray to start from
cd my-designs
npx cad check home/soap-tray       # printable? and every measurement a variable?
npx cad export home/soap-tray      # a 3MF for your slicer
```

[`@rulecad/viewer`](packages/viewer) is a model page you can host anywhere: it opens model links, or **drop an STL on
it** to see it, check it for printing and get a link to share. Nothing is uploaded. Try it now, with nothing to
install: [jonibach.github.io/rulecad](https://jonibach.github.io/rulecad/).

**New to it?** [The tutorial](packages/cad/TUTORIAL.md) goes from an empty folder to a part of your own, checked
against the thing it fits, in about twenty minutes.

Every new project gets an `AGENTS.md`: how an AI agent (Claude Code and others) should design there. Rules first,
look at the preview, report fits with numbers. It is short; what only some designs need (frames, machines, boards,
enclosures, gears and more) is a topic note that `npx cad agents <topic>` adds, and `cad check` names the one a design
needs. `npx cad agents` adds the core to an existing project.

Also [`@rulecad/pcb`](packages/pcb), keyboard circuit boards from rules (Gerbers and a JLCPCB BOM, no framework), and
[`@rulecad/rules`](packages/rules), researched facts (a Bambu Lab X1C, Cherry MX, OEM keycaps, the Raspberry Pi Pico,
materials for analysis) as public-domain data, each value with its source. [`examples/bench`](examples/bench)
has test blocks for the optimiser: levers (2D) and wall brackets (3D) of equal mass to print and load-test.

## Who it is for, and when to use something else

rulecad suits you if you would rather write a design than draw it, and want every number in it to say where it came
from. It is:

- **Code first.** A design is a JavaScript file (JSCAD), so it lives in git, takes parameters and can be reviewed
  like any other code.
- **Made for FDM printing, Bambu Lab first.** The checks are for printers that lay down plastic in layers; print files
  are 3MF in Bambu Studio's own project layout (or STL), and a new project prints on a Bambu Lab X1C. Rule sets for
  a P1S, a Prusa MK4 and an Ender-3 V3 come with it, most of their figures the X1C's until you measure them.
- **Traced.** Every measurement is a variable with its rule, and every rule a sourced figure; `cad check` fails a
  bare number typed into a design (other than 0, 1, 2 and an index).
- **Checks as data.** Every check gives findings in one shape (a level, plain words and a code), so a program, an
  editor or an AI agent can act on them.
- **Shared without uploading.** A model link holds the model in the address itself; nothing goes to a server unless
  you ask for a short link.
- **Ready for an agent.** Each project carries an `AGENTS.md` that tells an AI agent how to design there, and the
  commands report in a form an agent can read (`--json`).
- **Young.** Every package is below version 1.0: a minor release may still change what you use, and its CHANGELOG
  says what to change.

Something else may suit you better:

- **OpenSCAD** has its own language, a large community and libraries such as BOSL2. Choose it for those; choose
  rulecad for JavaScript, traced rules and its checks for printing and fit.
- **CadQuery and build123d** are Python on the OpenCascade kernel, which models exact curved surfaces: fillets on any
  edge, and STEP files for other CAD programs. rulecad's solids are meshes and it writes no STEP: choose those for
  machined parts or for work you hand to other CAD.
- **JSCAD** is the modeller rulecad is built on. Use it alone if you want only the modelling; rulecad adds the rules,
  the checks, versions by what fits, links and print files.
- **Fusion, Onshape, FreeCAD and other CAD you draw in** give sketches with constraints, assemblies with mates and
  drawings to send out. Choose them if you would rather point and click, or share native files with people who use
  them.

## Known limits

- **Solids are meshes.** JSCAD builds solids from flat faces, so curves are made of facets, there is no fillet on an
  arbitrary edge, and models export as 3MF and STL only, never STEP.
- **The figures are predictions.** Almost none of the kit's rule figures were measured on a print, so a margin or a
  fit from `cad check` is a prediction until you measure it ([how far to trust the numbers](#how-far-to-trust-the-numbers)
  gives the count).
- **The print checks are for FDM.** Rule sets for milling, moulding and metal printing steer what `cad optimise`
  makes, but `@rulecad/printcheck` judges a part only as a print from a printer that lays down plastic.
- **The strength sums are linear.** `@rulecad/fea` treats a part as one even material whose stiffness does not change
  as it bends: large bends, yielding and the weaker bond between printed layers are outside it. Its README lists the
  frame solver's limits ([frames of beams](packages/fea#frames-of-beams)).
- **The `cad` command needs Node 22.13 or later**, and runs on a computer, not in a browser; the small libraries run
  in both.

## The packages

Each useful alone. The table is written from each package's own files (`node scripts/readme-table.mjs`), so it
stays current:

<!-- packages: written by node scripts/readme-table.mjs from each package.json; do not edit by hand -->
| Package | What it gives you | Depends on |
|---|---|---|
| [`@rulecad/cad`](packages/cad) | The cad command: JSCAD designs from traceable rules, checked for printing and fit, versioned by what fits, shared as links and exported as Bambu 3MF. | Third-party: JSCAD and three.js |
| [`create-rulecad`](packages/create-rulecad) | Start a rulecad project: npm create rulecad my-designs. A workspace with a soap tray to start from, ready to check, preview, export and share. | None |
| [`@rulecad/viewer`](packages/viewer) | A model page you can host anywhere: open model links, or drop an STL to see it, check it for printing and share it. Plain static files; nothing is uploaded. | None |
| [`@rulecad/printcheck`](packages/printcheck) | Is this mesh printable? Bed fit, flat base, overhangs, bridges, breakaway supports and watertightness, for any FDM printer. | None |
| [`@rulecad/model-link`](packages/model-link) | Share a printable model as a link (the model lives in the URL), and write STL or multi-colour Bambu Studio 3MF files, in the browser or Node. | None |
| [`@rulecad/variables`](packages/variables) | Design values you can trace: every number says where it comes from, and expressions are parsed, never run. | None |
| [`@rulecad/fit`](packages/fit) | Do these parts fit? The closest gap between two meshes, fast enough for whole keyboards. | None |
| [`@rulecad/keyboard-layout`](packages/keyboard-layout) | A plain JSON keyboard layout format: rows of keys with widths and any per-key properties. | None |
| [`@rulecad/versions`](packages/versions) | Semver for physical parts: a change to what other parts fit against is major, so you know when an old print stops fitting. | None |
| [`@rulecad/rules`](packages/rules) | Researched rule sets as open data: a Bambu Lab X1C, Cherry MX switches, OEM keycaps, M2 inserts, the Raspberry Pi Pico, motors and servos, materials for analysis (printed PLA and PETG, aluminium, steel, titanium) and more, each value with its source. | None |
| [`@rulecad/robots`](packages/robots) | Kinematics for serial chains as plain data: forward and inverse kinematics, the Jacobian, reach over a sheet or a volume, an SVG drawing turned into joint moves and step blocks. No dependencies; runs in a browser with no build step. | None |
| [`@rulecad/shapes`](packages/shapes) | Shape helpers for printed JSCAD designs: text that prints cleanly, anchors on a face, clean local cuts, and enclosure pieces (shells, lids, rails, print-safe holes). | JSCAD (peer); Manifold as an optional peer |
| [`@rulecad/fixings`](packages/fixings) | Screws, nuts, washers and inserts by name, with sourced figures, and the holes and seats they need in printed parts: holes sized by what they are for, counterbores, nut pockets and insert bosses that print without supports, threads cut for printing, and the sums for a joint (stripping, preload). | JSCAD (peer) |
| [`@rulecad/frames`](packages/frames) | Structures from beams: profiles of any maker (extrusion, tube, angle, bar or a printed beam) as rule sets beside the maker's figures; beams cut, drilled and tapped by checked operations; joins, slot nuts, printed fittings, panels and feet; rail guides; jigs, the cut list and a sheet per beam. | JSCAD (peer) |
| [`@rulecad/flexures`](packages/flexures) | Compliant mechanisms for printed parts: leaf springs, guides, serpentine springs and notch hinges as JSCAD shapes, each with its stiffness, its strain at a travel, and how it prints. | JSCAD (peer); Manifold as an optional peer |
| [`@rulecad/gears`](packages/gears) | Gears for printed parts: involute spur gears, racks and ring gears drawn from their rules, with their numbers, how a pair meshes (centre distance, ratio, contact ratio, phase) and how they print. | JSCAD (peer) |
| [`@rulecad/motors`](packages/motors) | Motors for printed machines: steppers, DC gear motors, servos and brushless motors from their datasheets, as models with sourced figures, solids to place in an assembly, the mounts and D-bores a part takes for them, and what torque and speed reach the output. | JSCAD (peer) |
| [`@rulecad/fea`](packages/fea) | How far a part bends under load: finite elements on a grid of squares (2D) or cubes (3D), with a multigrid solver, and frames of beams (static, buckling and modes), in plain JavaScript. | None |
| [`@rulecad/topopt`](packages/topopt) | Topology optimisation for flat and solid parts: the stiffest layout of a fixed amount of material, printable without supports if asked, as outlines or a surface ready to print. | None |
| [`@rulecad/smooth`](packages/smooth) | Autorouted circuit-board tracks pulled tight: wiggles, detours and doubling-backs straightened wherever the straight run keeps its clearance. Only bend points are dropped, so ends, vias and every other track stay put. Works on Circuit JSON (tscircuit) or plain geometry. | None |
| [`@rulecad/pcb`](packages/pcb) | Circuit boards from rules: parts from rule sets or any standard footprint, quarter-turn rotation, nets and autorouting; keyboards with every matrix track drawn by rule. Gerbers, KiCad files and a JLCPCB BOM. Circuit JSON written directly: no React. | Third-party: 23 packages it names (an install of 90 packages, about 110 MB); the autorouter as an optional peer |
<!-- /packages -->

"Third-party" means installing it brings packages from outside rulecad; `@rulecad/pcb`'s README says what its install
holds and why. A peer is a package you install beside it yourself, so a design and the kit share one copy.

```sh
npm install @rulecad/printcheck
```

```js
import { check } from '@rulecad/printcheck';

const printer = { bed: 256, overhang: 45, layer: 0.2, bridge: 5 };   // mm and degrees
for (const f of check(triangles, printer)) console.log(f.level, f.text);  // pass / info / warn / fail, in plain words
```

Every check in the kit gives findings in this one shape: a `level`, `text` in plain words, and a `code` for programs,
with `values` and `refs` where they apply. The level is one of four: `pass`, `info` (a note, neither a pass nor a
fault: a weight, a figure used because none was given), `warn` or `fail`. A program that looks for faults reads `warn`
and `fail`. Each package that gives findings carries the type as `finding-type.mjs`, for editors and typed programs.

**Versions:** every package is below 1.0, and for now experimental: a patch only fixes faults, and a minor (0.8 to
0.9) may add, change or break, so a caret range such as `^0.8.1` takes only fixes. [STABILITY.md](STABILITY.md) says
what each version promises and how a part is deprecated before it goes, and [what's new](https://jonibach.github.io/rulecad/docs/whats-new/)
gives the newest changes of every package on one page.

Or with no install at all, straight from a CDN in a web page:

```html
<script type="module">
  import { check } from 'https://esm.sh/@rulecad/printcheck';
</script>
```

## How far to trust the numbers

Almost every figure in the kit is a prediction or a published figure, not a measurement on a print. `cad check`
works its margins and fits out from these figures, so they are only as good as the figures are.

<!-- trust: written by node scripts/trust-note.mjs from the rule sets and the bench ledgers; do not edit by hand -->
Of the 4,446 figures in the kit's 310 rule sets ([`packages/rules`](packages/rules)), 3 were measured on a print. Each figure carries its kind, which says how far to trust it:

| Kind | Figures | What it means |
|---|---|---|
| measured | 3 | Measured on the real part or a test print, saying how and when. |
| spec | 3,010 | From the maker’s data sheet or a standard, named in its source: it needs no test print. |
| community | 732 | A widely used figure from a shop, a wiki or a forum: likely right, never checked by the kit. |
| default | 130 | A setting that works, such as a slicer’s: `cad measured <project>/<assembly> --table` lists those a design assumes. |
| derived | 122 | Worked out from other figures, or read off someone else’s model: check it against the real thing. |
| estimate | 449 | A reasoned guess nobody has published: `cad check` names each one a design rests on, to measure. |

The bench holds the test pieces that measure the kit, and a ledger for each:

- The lever and bracket benches ([`results.json`](examples/bench/results.json)): 9 specimens predicted, 0 measured.
- The flexure samplers ([`projects/flexures/results.json`](examples/bench/projects/flexures/results.json)): 23 specimens predicted, 0 measured.
- The benchmark prints ([`projects/benchmarks/MEASURE.md`](examples/bench/projects/benchmarks/MEASURE.md)): 2 of 47 measurements have a result.

So a margin, a stiffness, a fit or a pass from `cad check` is a prediction made from these figures until a print has
measured it. Measure the figures your design rests on, on your own printer, before you rely on them.
<!-- /trust -->

### Printed and measured

The test pieces waiting to be printed and measured, each with the issue that tracks it. A row is filled in, with the
date, the figures and a photograph, as each is printed; `test/trust-note.test.mjs` fails on a row marked printed
without a photograph in the repository, or before the piece's ledger holds a reading.

| Test piece | Issue | Where its readings go | Printed | Photograph |
|---|---|---|---|---|
| The lever bench: five levers of equal mass under one load | [#32](https://github.com/JoniBach/rulecad/issues/32) | [`examples/bench/results.json`](examples/bench/results.json) | Not yet printed | — |
| The bracket bench: four wall brackets of equal mass | [#36](https://github.com/JoniBach/rulecad/issues/36) | [`examples/bench/results.json`](examples/bench/results.json) | Not yet printed | — |
| A macro focus slider on a rack and pinion: travel per turn and backlash | [#129](https://github.com/JoniBach/rulecad/issues/129) | The issue | Not yet printed | — |
| The gear sampler plate, which sets the gears' defaults | [#130](https://github.com/JoniBach/rulecad/issues/130) | The issue | Not yet printed | — |
| The motor actuator: play, holding torque and speed | [#163](https://github.com/JoniBach/rulecad/issues/163) | The issue | Not yet printed | — |
| The arm draws | [#190](https://github.com/JoniBach/rulecad/issues/190) | The issue | Not yet printed | — |
| The arm lifts | [#197](https://github.com/JoniBach/rulecad/issues/197) | The issue | Not yet printed | — |
| The leg stands and steps | [#202](https://github.com/JoniBach/rulecad/issues/202) | The issue | Not yet printed | — |
| The fixings and holds coupons | [#223](https://github.com/JoniBach/rulecad/issues/223) | [`MEASURE.md`](examples/bench/projects/benchmarks/MEASURE.md), rows 22 to 28 and 40 to 47 | Not yet printed | — |
| The slot coupon | [#251](https://github.com/JoniBach/rulecad/issues/251) | [`MEASURE.md`](examples/bench/projects/benchmarks/MEASURE.md), rows 29 to 33 | Not yet printed | — |
| The joint rig and a slot nut's hold | [#264](https://github.com/JoniBach/rulecad/issues/264) | [`MEASURE.md`](examples/bench/projects/benchmarks/MEASURE.md), rows 34 to 37 | Not yet printed | — |
| A frame built from bought beams and measured | [#276](https://github.com/JoniBach/rulecad/issues/276) | The issue | Not yet printed | — |

Measured a figure on your own printer? The "Correct a rule" issue form takes it ([CONTRIBUTING.md](CONTRIBUTING.md)),
and `cad measured` writes it into your workspace's rule set, marked as measured.

## Why it's free

Everything here was made with the help of language models, and those models were made from what people wrote and
shared in the open. What's made from the commons belongs back in the commons: use it, change it, sell things made
with it, no permission needed. If you improve it, sharing back is welcome, never required.

## Working on it

See [CONTRIBUTING.md](CONTRIBUTING.md). The most useful contribution is a measurement: if a rule is wrong for your
printer or parts, the "Correct a rule" issue form takes a minute.

Something went wrong, or a print did not match the design? There is an issue form for each
([CONTRIBUTING.md](CONTRIBUTING.md) links them). Everyone here keeps to the [code of conduct](CODE_OF_CONDUCT.md).

**Found a security problem?** Report it privately, never in a public issue: [SECURITY.md](SECURITY.md) says how.

**Releasing:** pull requests add change notes (`packages/<name>/changes/*.md`), never versions; a release pull request
made by `node scripts/release.mjs` turns a batch of them into versions and CHANGELOG sections (CONTRIBUTING.md says
how). Merging it to `main` runs the tests on Linux, macOS and Windows; once they all pass, the publish workflow
publishes every package whose version isn't on npm yet, with provenance. npm trusts that workflow for
each package (`scripts/trust.sh`, once per package, by a maintainer), so there are no tokens to keep.

```sh
npm install   # links the packages to each other; JSCAD comes in only to make test shapes
npm test      # node:test, no other tools
```

Each small package is one `.mjs` file, or a few, with its documentation at the top of each. Rules for changes to them
(all but cad, create-rulecad, pcb, rules and viewer): no dependencies but each other and a CAD kernel as a peer (a
test checks), nothing that only runs in Node, and new behaviour comes with a test.

The kit grew out of a rule-driven design project for 3D printing: a keyboard, its keycaps, case and circuit boards.
