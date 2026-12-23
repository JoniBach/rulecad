# rulecad

A kit for designing physical things you can trace, check, share and print. Small pieces, each useful alone: plain
JavaScript modules with **no dependencies** (shapes uses the JSCAD you already have), the same in a browser and in
Node 22.13 or later, no build step, with types for your editor, MIT licensed (the rule data is CC0).

![The soap tray every new project starts with: front, side, top, bottom and two three-quarter views](https://raw.githubusercontent.com/JoniBach/rulecad/main/docs/gallery/soap-tray.png)

The soap tray every new project starts with, as `npx cad preview home/soap-tray` draws it (a photograph of one
printed will go beside it). [The gallery](docs/guides/gallery.md) has a picture of each of the kit's own designs:
gearboxes, a drawing arm, frames of beams, optimised parts and a keyboard board.

**Documentation:** [a page for each library](https://jonibach.github.io/rulecad/docs/), with live demonstrations of
the ones that run in a browser.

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

**The pieces**, each useful alone:

| Package | What it gives you |
|---|---|
| [`@rulecad/printcheck`](packages/printcheck) | Is this mesh printable? Bed fit, flat base, overhangs, bridges, breakaway supports, watertightness, for any FDM printer. |
| [`@rulecad/model-link`](packages/model-link) | Share a model as a link (the model lives in the URL, nothing is uploaded), and write STL or multi-colour Bambu Studio 3MF files. |
| [`@rulecad/variables`](packages/variables) | Design values you can trace: every number says where it comes from; expressions are parsed, never run. |
| [`@rulecad/fit`](packages/fit) | Do these parts fit? The closest gap between two meshes, fast enough for a whole keyboard. |
| [`@rulecad/keyboard-layout`](packages/keyboard-layout) | A plain JSON keyboard layout: rows of keys with widths and any per-key properties. |
| [`@rulecad/versions`](packages/versions) | Semver for physical parts: a change to what other parts fit against is major, so you know when an old print stops fitting. |
| [`@rulecad/shapes`](packages/shapes) | For JSCAD designs: text that prints cleanly, anchors on a face, cuts that leave no hairline gaps. Needs JSCAD (peer). |
| [`@rulecad/flexures`](packages/flexures) | Parts that move by bending: leaf springs, guides, serpentine springs and notch hinges, each with its stiffness, its strain at a travel, and how it prints. Needs JSCAD (peer) |
| [`@rulecad/gears`](packages/gears) | Gears that print: involute spur gears, racks and ring gears from their module and teeth, with how a pair meshes (centre distance, ratio, contact ratio, phase) and how they print. Needs JSCAD (peer). |
| [`@rulecad/motors`](packages/motors) | Motors for printed machines: steppers, DC gear motors, servos and brushless motors from their datasheets, with the mounts and D-bores a part takes for them, and what torque and speed reach the output. Needs JSCAD (peer). |
| [`@rulecad/robots`](packages/robots) | Kinematics for serial chains as plain data: forward and inverse kinematics, the Jacobian, reach over a sheet or a volume, and an SVG drawing turned into joint moves and step blocks. No dependencies, runs in a browser. |
| [`@rulecad/fixings`](packages/fixings) | Screws, nuts, washers and inserts from rule sets: a fixing by name (`M3x12 cap`, `1/4-20`) as a model with sourced figures, holes sized by what they are for (clearance, pilot, tapped, insert, a printed thread) with the printer's compensation, counterbores, nut pockets, nut slots and insert bosses that print without supports (a hole going up from the bed that stops inside the part ends in a 45° point, and a nut's roof on its side rises to a flat narrower than the printer bridges), countersinks, light solids of the hardware for an assembly, threads cut for printing (ISO metric, unified and trapezoidal, with a clearance and flanks from the printer's rules), and the first sums on a joint: thread engaged, the load that strips it, clamp force from torque, pressure under a head, and the sold length that fits a stack. Every screw size in the kit comes from it: `v.fixings` in cad designs, the `fasten` relation in assemblies (which checks a screw end to end and puts it in `cad list`), motors' mounts and pcb's board holes. Needs JSCAD (peer). |
| [`@rulecad/frames`](packages/frames) | Structures from aluminium beams. Profiles of any maker's as rule sets (MISUMI, Bosch Rexroth, item, Motedis, OpenBuilds, 80/20, MakerBeam, unbranded stock, tube, angle, channel and bar), each section worked out beside the maker's figures; beams placed in cad assemblies by addresses on their faces; operations on a beam (cut, mitre, tap, drill, counterbore, pocket, notch) checked and cut into its solid; the cut list packed into the lengths sold, and a cut-and-drill sheet per beam; the bought slot nuts each slot takes, the nut for a face, and printed carriers that hold a nut or an insert in the slot. Joins, fittings and guides follow ([plan](https://github.com/JoniBach/rulecad/issues/240)). Needs JSCAD (peer). |
| [`@rulecad/fea`](packages/fea) | How far a flat part bends under load: finite elements on a grid, in plain JavaScript, checked against beam theory. |
| [`@rulecad/smooth`](packages/smooth) | Autorouted circuit-board tracks pulled tight: wiggles, detours and doubling-backs straightened wherever the straight run keeps its clearance. |
| [`@rulecad/topopt`](packages/topopt) | Topology optimisation for flat parts: the stiffest layout of a fixed amount of material, as outlines ready to extrude. Matches the published 88-line code step for step. |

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
| derived | 122 | Read off someone else’s model: check it against the real thing. |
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

Each small package is one `.mjs` file, or a few, with its documentation at the top of each. Rules for changes: no dependencies but each other and a CAD kernel as a peer (a test checks),
nothing that only runs in Node, and new behaviour comes with a test.

The kit grew out of a rule-driven design project for 3D printing: a keyboard, its keycaps, case and circuit boards.
