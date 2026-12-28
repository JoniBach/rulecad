# @rulecad/topopt

Topology optimisation for flat parts (2D) and solid ones (3D): where to put a fixed amount of material in a region so
the part is as stiff as possible under its loads. Give it the space a part may fill, the bosses it must keep, the
holes it must avoid, where it's held and how it's loaded. It returns outlines ready to extrude (2D), or a closed surface
ready to print (3D). No dependencies but
[@rulecad/fea](../fea); runs in browsers and Node.

```js
import { discretise, optimise, outlines } from '@rulecad/topopt';

const spec = discretise({
  space: { at: [60, 0], size: [140, 40] },                         // where material may go (mm)
  keep: [{ at: [0, 0], r: 6 }, { at: [120, 0], r: 5 }],            // must stay solid
  avoid: [{ at: [0, 0], r: 2.8 }, { at: [120, 0], r: 2.3 }],       // must stay empty
  supports: [{ at: [0, 0], r: 2.8 }],                              // held here
  loads: [{ at: [120, 0], r: 2.3, force: [0, -20], case: 'down' }], // pushed here (N)
  material: { E: 2680, nu: 0.36 }, thickness: 6, cell: 1, volume: 0.5, filter: 2.5,
});
const result = optimise(spec, { onStep: (s) => console.log(s.step, s.compliance) });
result.unsupported; // with overhang: the share of the kept regions' material nothing holds up (0: all held up)
result.cases;      // [{ name: 'down', deflection (mm along the load), stiffness (N/mm) }]; a twist (forces adding
                   // to nothing): { name, moment (N·mm), angle (radians), torsion (N·mm a radian) }
const loops = outlines(spec.grid, result.density, spec.origin);   // closed loops, solid on the left
```

**Time and memory.** This one is a grid of 140 × 40 cells: about 200 steps, half a minute, and 130 MB (measured on a
laptop, in Node).

The material is `{ E, nu }` in MPa, or one from `@rulecad/rules` as it is: a rule set's `{ modulus, poisson }`, or the
rule set itself, read through `@rulecad/fea`'s `material()`.

### What `discretise` takes

Every length is in mm, every force in N. A problem is in 2D when its space is (a region with x and y only), else in 3D.

| Option                          | What it is                                                                                                                                                                            | Default                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `space`                         | Where material may go: a region, or a list of them                                                                                                                                    | needed                                                                                                                                             |
| `keep`                          | Regions that must stay solid (bosses round bolt holes)                                                                                                                                | none                                                                                                                                               |
| `avoid`                         | Regions that must stay empty (holes, clearances); avoid wins over keep                                                                                                                | none                                                                                                                                               |
| `supports`                      | Regions held still: each holds the nodes in it, in the directions `fix` names (`'x'`, `'y'`, `'xy'`, `'xyz'`): `fix: 'y'` is a roller, free to slide along x                          | `fix`: every direction                                                                                                                             |
| `loads`                         | Regions pushed: each `force` (N) is shared by the nodes in it, in its load `case`                                                                                                     | `case`: `'load'`                                                                                                                                   |
| `cases`                         | Each load case's weight, `{ down: 1, side: 0.5 }`; a case weighted 0 is solved only at the end, for its figures                                                                       | 1 each                                                                                                                                             |
| `material`                      | `{ E, nu }`: E in MPa, nu between -1 and 0.5; a rule set's `{ modulus, poisson }`, or the rule set itself                                                                             | needed                                                                                                                                             |
| `thickness`                     | A 2D part's thickness                                                                                                                                                                 | needed in 2D                                                                                                                                       |
| `cell`                          | The grid's cell size                                                                                                                                                                  | needed                                                                                                                                             |
| `volume`                        | The share of the space to fill, 0 to 1 (keep regions count towards it)                                                                                                                | needed, or `stress`                                                                                                                                |
| `stress`, `strain`              | A limit on von Mises stress (MPa), or a strain limit in its place: the lightest layout under it ([Stress limits](#stress-limits)); with an `output`, the mechanism checked against it | none                                                                                                                                               |
| `robust`                        | Optimise the design as made a little thin and a little thick too                                                                                                                      | false                                                                                                                                              |
| `filter`                        | The density filter's radius: about the thinnest member                                                                                                                                | 1.5 cells                                                                                                                                          |
| `penal`                         | The penalty: stiffness grows as density to this power                                                                                                                                 | 3                                                                                                                                                  |
| `projection`                    | Sharpen the result towards solid and empty (Heaviside projection)                                                                                                                     | true                                                                                                                                               |
| `steps`                         | At most this many steps                                                                                                                                                               | 300 in 2D, 500 in 3D; 700 for a mechanism with `robust` ([why](#the-same-run-on-every-machine)); 1000 for the lightest layout under a stress limit |
| `overhang`, `bridge`            | Printed this way up (`'+z'`, `'-y'`, …), with nothing past 45°; `bridge`, the widest gap the printer spans                                                                            | none                                                                                                                                               |
| `output`, `input_spring`        | A mechanism's output (`at`, a `size` or `r`, a `direction`, a `spring` in N/mm) and the spring its input pushes against ([Mechanisms](#mechanisms))                                   | none                                                                                                                                               |
| `mill`, `tool`, `cast`, `draft` | Process filters: milled from a side, with a tool's radius; cast in a mould, with a draft in degrees                                                                                   | none                                                                                                                                               |
| `symmetry`, `extrude`           | The same either side of the middle planes, or each half or quarter turn; one section all along an axis                                                                                | none                                                                                                                                               |
| `voids`                         | `'prevented'`: no enclosed empty pockets                                                                                                                                              | `'allowed'`                                                                                                                                        |
| `feature`                       | The thinnest member made (a printer's two lines)                                                                                                                                      | none                                                                                                                                               |

A region is a box (`at` its centre, `size`), a disc or ball (`at`, `r`), a cylinder (`at`, `r`, `length`, `axis`,
`teardrop`), a polygon (`points`, 2D) or a closed mesh (`triangles`, 3D; with `flat: true`, a region of a 2D problem).
`optimise(spec, { onStep })` calls `onStep` with each step's figures as it goes.

A flat problem's region can be a box (`size`, x and y), a disc (`at`, `r`), a polygon (`points`), or a cylinder along
z, which is a disc on the plate. Supports, loads and the output can be any of them: a support or load acts on the nodes
inside it or within three quarters of a cell of it (`growRegion(region, mm)` grows a region by that rule), and a load
given as a polygon acts at its middle when its twist is worked out. A region that cannot meet a flat plate, such as a
cylinder lying along x or y, or a box with three sizes, is refused by name.

### In 3D

Regions take a z. A region can be a box (`size`), a cylinder (`r`, `length`, `axis`), a ball (`r`), or a closed
triangle mesh (`triangles`). A cylinder can be a teardrop: `teardrop: '-z'` for a boss, `'+z'` for a hole, or any
direction across its axis. It gets a 45° point that way, so it prints without support. Supports and loads can be any region.

A part's mesh can be a region of a flat problem too: `{ triangles, flat: true }` is its section halfway up (a plate's
outline, its holes open), so a flat part can be optimised within the blank it's cut from.

<!-- slow: it takes about seven minutes (below) -->

```js
import { discretise, optimise, surface, printableDensities } from '@rulecad/topopt';
import { check } from '@rulecad/printcheck';

const spec = discretise({
  space: { at: [10, 0, 43], size: [40, 40, 86] },
  keep: [{ at: [10, 0, 80], r: 5, length: 16, axis: 'x', teardrop: '-z' }],
  supports: [{ at: [10, 0, 1], size: [40, 40, 2] }],
  loads: [{ at: [10, 0, 80], r: 2.4, length: 16, axis: 'x', force: [0, -20, 0] }],
  material: { E: 2680, nu: 0.36 }, cell: 2.5, volume: 0.2, filter: 5,
  overhang: '+z',                                    // optimised to print standing this way up
});
const result = optimise(spec);                       // multigrid solves each step
const keep = Uint8Array.from(spec.passive, (p) => (p === 1 ? 1 : 0)); // the kept cells always stay
const { density } = printableDensities(spec.grid, result.density, { up: '+z', keep }); // nothing left hanging
const { vertices, faces } = surface(spec.grid, density, spec.origin, { overhang: { up: '+z', angle: 45 } });
const printer = { bed: 256, overhang: 45, layer: 0.2, line: 0.42, bridge: 5, support_gap: 0.2 };
const findings = check(faces.map((f) => f.map((i) => vertices[i])), printer); // @rulecad/printcheck, on the surface
```

**Time and memory.** This one is a grid of 16 × 16 × 40 cubes: about 1.6 s a step, so a run of 100 to 250 steps takes
3 to 7 minutes (it stopped after 256 steps, in about 7 minutes, using about 200 MB; measured on a laptop, in Node: 394 s
on 2026-12-23). Its `surface` takes half a second. Watch `onStep` to tell a slow run from a stuck one. Halve a
solid's cell and there are eight times as many cells to solve each step. A grid of more than ten million cells is
refused by name: it would take hours a step and more memory than most computers have.

**Check it before printing.** The optimiser holds the cells to 45° from the bed, and `printableDensities` empties any
cell still left hanging (here none), but the smoothed surface can lean past the limit where it rounds off the cells'
steps. Printcheck, on this one's surface, finds 26.5 mm² of sliced layers past 45° and a ledge 0.5 mm wide at z 60.6:
read its findings, and support or reshape what it names.

## Run it in a worker

An optimisation takes seconds to minutes (the example at the top, half a minute), and a page that runs it on its own
thread stops answering until it ends. `@rulecad/topopt/worker` runs it in a Web Worker, tells the page of each step
as it is made, and can be stopped part way:

<!-- no-run: a page's code: Web Workers are a browser's, not Node's -->

```js
import { discretise } from '@rulecad/topopt';
import { topoptWorker } from '@rulecad/topopt/worker';

const opt = topoptWorker();
const spec = discretise({ /* as at the top */ });
const result = await opt.optimise(spec, { onStep: (s) => draw(s.density) }); // as optimise(spec) gives it
stopButton.onclick = () => opt.cancel(); // the run's promise fails with the code worker.cancelled
```

Each step comes to `onStep` with a copy of its densities. The spec is copied to the worker, as `discretise` gives it; a
`backend` cannot be sent (it is code): the worker solves with `@rulecad/fea`'s own. The docs site's topology page runs
its beam this way.

The worker starts at the first call and answers one call at a time, in turn. What a call is given is copied to it,
so it must be plain values, arrays and objects (no functions). A refusal comes back as an error with the same words
and code as the function's own. `cancel()` stops the worker at once: every call still waiting fails with the code
`worker.cancelled`, and the next call starts a new worker; `close()` does the same when the page is done with it.

The worker's module, `dist/worker.mjs`, is the package and everything it imports in one file, made when the package
is packed for npm, so it loads as published with no import map (a worker cannot use the page's import map, so a
module that imports another package by its name does not load in one as it is). It is found beside `worker.mjs`;
give `{ url }` if you serve it from somewhere else. Loaded from a CDN, the worker is started through a small module of
the page's own, as a browser starts workers only from the page's own site. It needs Web Workers: a browser, Deno or
Bun. In Node, call the package's functions directly.

## How it works

The density method (SIMP: solid isotropic material with penalisation). Each cell has a density from 0 to 1, starting
even. On each step:

1. **Analyse** the part (@rulecad/fea).
2. **Work out each cell's effect on the compliance.** Compliance is how much the part gives under its loads, so lower
   is stiffer; each cell's effect is its gradient.
3. **Move material** towards the cells that stiffen the part most, keeping the total fixed (the optimality criteria
   update).

Stiffness grows as density cubed, so part-solid cells are poor value and the result settles into solid and empty.
Two more steps shape the result:

- **A density filter** averages each cell with its neighbours. It sets the thinnest member and prevents chequerboard
  patterns. A member thinner than four cells is analysed too stiff (two cells: about 11%; one: about
  32%; see @rulecad/fea, How fine a grid), so pick a cell small enough that the thinnest member the filter allows is
  four cells across, or a result full of thin members looks better than it is.
- **Heaviside projection** sharpens the result, more on each pass, until cells are solid or empty.
- **The overhang filter** (optional, after Langelaar 2017) applies the printer's limit. Layer by layer from the bed, a
  cell can only be as solid as the material under it: the cell below and its neighbours, so nothing overhangs more
  than 45°. With `bridge` (the widest gap the printer spans, mm), a cell is also held up by a bridge: a run of solid
  cells along its own layer, up to half that long, ending on a held cell. The result prints without supports in that
  direction. Kept regions must print too: a kept cell that
  nothing holds up costs the optimiser as much as the whole part's compliance (shared over the kept cells), so it grows
  what holds it up; `result.unsupported` says how much of the kept material is still left hanging, which means there
  wasn't material enough to stand it on.

- **Process filters** (optional) hold the result to what another way of making it can make. `mill: '+z'` (the tool
  cuts from that side) and `cast: '+z'` (a mould drawn off that way) make each cell as solid as every cell between
  it and that side, by a smooth running maximum along each line (`drawFilter`, never below the larger of the two
  densities it joins and never above 1), so nothing is undercut. With
  `cast: { draw: 'z', parting }` the mould is in two halves, drawn off both ways from the parting plane (mm; the
  space's middle by default). `symmetry: { mirror: 'xy', turns: 4, axis: 'z' }` and `extrude: 'x'` tie cells
  together (`tieFilter`): each design density is the average over its mirror images, its copies turned about the
  middle, or its line along the axis, so the part is the same in each. The mirror planes are the grid's middle
  planes, which are the middle of the space and keep regions (in 3D, except along an overhang's build direction).
  A mirror or turn that swaps the tool's side, the draw or the build direction for its opposite, or a quarter turn
  that moves it onto another axis, is refused by name: the part would have to be made from both sides at once. A
  mould in two halves parted at the grid's middle maps onto itself, so it may be mirrored or half turned across its
  draw. A process filter goes after the density filter and before the projection, in
  place of the overhang filter: a part is printed, milled or cast, one of them.
  `undercuts(grid, density, { from, parting })` counts the cells a tool or a mould half could not reach (none, by
  construction, unless an avoid region or the space's own edge sits behind material); `grey(density, passive)` is
  the share of the design cells between a tenth and nine tenths solid. A clear result has a few per cent, on its
  surfaces. A section milled, cast or extruded across its own plane in 2D often comes out grey (a grey column bends as
  stiffly as a solid one of its share's height, so the optimiser has no reason to choose), and its outline at half
  density is then a guess; `voids(grid, density)` finds enclosed empty pockets,
  which a powder bed print can't empty of powder, with each one's volume and centre.
- **The tool, more sides, the draft** (with a process filter). `tool` (mm, with `mill`) is a flat end mill's radius:
  in each layer across the tool's axis the part is closed by a disc that size (`toolFilter`: dilated then eroded,
  Sigmund 2007's morphology filters as smooth maxima and minima), so no pocket is narrower than the tool and every
  inside corner seen from it is rounded to its radius. In 2D, `mill: '+z'` with a tool is a plate's profile cut
  through by an end mill along z. `mill: ['+z', '-z']` mills from several sides, a setup each (Langelaar 2019): a
  cell stays only where no side's tool reaches it, the smooth minimum of what each side leaves. `draft` (degrees, with
  `cast`) narrows the part towards the side it is drawn off: a wall steps out a cell every whole number of layers in
  1 / tan(draft), so at least the draft asked, and a grid too shallow for one step is refused by name.
- **Voids prevented** (`voids: 'prevented'`): every empty pocket is kept open to the outside as the part is optimised,
  by the virtual temperature (`virtualTemperature`, Liu and others 2015): empty cells make heat and conduct it well,
  solid ones conduct it poorly, the grid's faces are held cold, so an enclosed void runs hot. Its p-mean is kept under
  a cap as a second constraint. On a twisted block that closes into a tube freely, the prevented run vents it for a
  little stiffness (test). For the stiffest part that fills a volume.
- **The thinnest member** (`feature`, mm): a printer's two lines, a resin printer's smallest feature. Members
  narrower go as the part is optimised: after the density filter the part is opened by a ball (`featureFilter`:
  eroded then dilated) of the least whole number of cells r whose 2r + 1 cells across are as wide. Where a cell is
  already as wide (two 0.42 mm lines on 1 mm cells), every member is, and nothing changes. A ball of one cell holds
  members to three cells; a wider one is refused by name with the cells that would do it, since a 2D cantilever
  optimised under a ball of two cells came out speckled with loose cells and over twice as flexible (450 against 199).
  On a 60 × 20 cantilever with a 1.2 mm filter, a 3 mm feature on 1 mm cells took the cells in members under three
  cells from 114 to none, for 8.8% more compliance (test). `thin(grid, density, { radius })` finds the solid cells in
  members narrower than a ball (and on square outside corners, which it rounds).

Milled from above, the 3D cantilever (24 × 8 × 8 cubes, volume 0.3, 200 steps) has no undercuts from the tool's
side and a compliance of 3227 against 2989 optimised freely, 8% less stiff, with 5.3% of its cells grey; the free
design has over 100 cells hidden under material from above. A 2D cantilever (30 × 20 squares, 200 steps) milled from
its top edge has no undercuts either, but over 30% of it is grey. Mirrored across its middle, a cantilever loaded at one corner comes out the same both
sides to the last digit.

| Figure                                        | Formula                                                                                   | Source                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Smooth maximum over a disc or ball of N cells | (1/β) ln(Σ exp(β x) / N), β = 10 ln N + 10                                                | Sigmund (2007)                                                                   |
| Smooth minimum                                | 1 − smooth maximum of (1 − x)                                                             | Sigmund (2007)                                                                   |
| Tool (closing)                                | smooth minimum of the smooth maximum, over a disc of the tool's radius in each layer      | Sigmund (2007); Langelaar (2019)                                                 |
| Feature (opening)                             | smooth maximum of the smooth minimum, over a ball of r cells; r = ⌈(feature / h − 1) / 2⌉ | Sigmund (2007)                                                                   |
| Several sides                                 | smooth minimum of two: ½(a + b − √((a − b)² + ε)) + ½√ε, ε = 10⁻⁶                         | Langelaar (2019)                                                                 |
| Draft                                         | a cell's step out every ⌊1 / tan(draft)⌋ layers                                           | the draw after Gersborg and Andreassen (2011); the step is this package's choice |
| Virtual temperature                           | k = kₛ + (1 − kₛ)(1 − ρ)³, heat 1 − ρ, faces at 0; p-mean of T, p = 8                     | Liu and others (2015)                                                            |

Several load cases are optimised together by weight. A case weighted 0 is solved only at the end, for its figures.
`model(spec)` exposes the analysis and its gradient, for other update methods: `evaluate(x, beta)` gives the
`compliance` and `dc`, the gradient of what the optimiser minimises, which is the compliance plus `penalty`. With a
build direction and keep regions, `penalty` is what the kept material nothing holds up costs (10 times the compliance
times `unsupported`), and `dpenalty` its gradient with that weight held at its value at x; `dcompliance` is the
compliance's own gradient. Otherwise `penalty` is 0 and `dc` is `dcompliance`.

A slip in one number is refused by name before any maths, saying what to give: a filter, thickness (2D), modulus `E`,
stress limit or bridge that is not a number above 0, `steps` under 1, a load with no force, a case's weight below 0 (or
every case weighted 0), a `cases` entry naming no load case, a `bridge` without `overhang`, or a cell so small the grid
would pass ten million cells. The helpers that draw and check results (`outlines`, `surface`, `printableDensities`, `despike`,
`voids`, `refine`) refuse a grid that is not whole numbers of cells, densities that are not one number a cell, and a
build direction that is not a sign and an axis (`'+z'`); `mma` refuses a value or gradient that is not a number.
Each refusal is thrown by `@rulecad/fea`'s `refuse`, as an `Error` that carries `code` (`topopt.size` for a filter of
0, `topopt.material`, `topopt.load`, `topopt.grid`, ...), `field` (`filter`, `material.E`, `cases.lod`, `grid.nx`) and
`got` (what was given there): tell refusals apart by those rather than by the words. `optimise`, `model` and
`discretise` given null, or no object, refuse it the same way (`topopt.input`).

`outlines` traces a 2D result's edges at density 0.5 (marching squares), smooths them (Taubin, which keeps the size),
and drops holes and islands smaller than `minArea`.

`surface` does the same for a 3D result: a closed triangle mesh at density 0.5, by marching tetrahedra. Every cube
is split along the same diagonal, so neighbouring cubes cut their shared faces the same way and the surface has no
gaps. Then it's smoothed. Where the surface meets the grid's faces its corners are pinned to them, and a strip of it
along a face's edge can end up on the edge's line: triangles with no area, which slicers warn about. Each is taken out
by flipping its long edge (no corner moves), and a pocket made of them alone, which encloses nothing, goes whole, so the
surface has none. Where the part touches itself along an edge (two solid cells meeting only at an edge on the grid's
faces, common on an all-or-nothing result), the two pieces of surface that meet there are kept apart, each with its
own corners in the same place, so every edge is taken by one face each way round: a closed solid, as slicers expect,
not one they mend each in their own way. A piece that then encloses nothing (a fin of no thickness, or a pocket pressed
flat onto a grid face) goes. With `overhang`, the smoothed surface is made
printable: tips left hanging in mid-air (the lowest point of a dip under an edge, which a printer has nothing to lay
down on) are lifted level with their neighbours,
so nothing starts in mid-air when it is sliced. Faces left steeper than the limit stay as they are by default: on the 3D
example above (40 steps), 2.5% of the surface's area overhangs past 45°, against 0.04% with `tip`. With `tip: true` in
`overhang`, those faces are tipped back to the limit as well, the two in turn until neither finds any; it is off by
default because tipping a face can leave a new tip at a corner, which slices as an island. A result optimised with a
build direction keeps its cells to 45° (the overhang filter, and `printableDensities`), so what overhangs further comes from
smoothing their steps.

`reduce` gives a closed surface fewer triangles. It collapses edges one at a time, cheapest first, by the quadric
error of Garland and Heckbert (1997): each corner keeps the planes of the faces it came from, and the sum of its squared
distances to them must stay under the tolerance squared, so no corner moves further than the tolerance from any of
those planes. A collapse is refused if it would open or pinch the surface (the two ends must share exactly the two
corners across their edge: the link condition of Dey and others, 1999), fold a face over, or leave a sliver with no
area. Corners on the grid's faces stay on them. Given the build direction and the printer's limit, it also refuses a
collapse that adds to the area hanging past the limit or leaves a corner lower than all its neighbours (a tip, which
slices as an island). On the bracket bench's printable result, 0.1 mm (a quarter of a print line) took 75,592
triangles to 21,124, the volume from 27.808 to 27.806 cm³, with no islands before or after.

```js
import { surface, reduce } from '@rulecad/topopt';

// a ball 16 mm across, as densities on a grid of 20 × 20 × 20 cells of 1 mm: solid inside, empty outside
const grid = { nx: 20, ny: 20, nz: 20, h: 1 }, origin = [0, 0, 0];
const density = Float64Array.from({ length: 20 ** 3 }, (_, e) => {
  const [i, j, k] = [e % 20, Math.floor(e / 20) % 20, Math.floor(e / 400)];
  return Math.hypot(i + 0.5 - 10, j + 0.5 - 10, k + 0.5 - 10) < 8 ? 1 : 0;
});
const { vertices, faces } = surface(grid, density, origin);
const lo = origin, hi = origin.map((o) => o + 20 * grid.h);                     // the grid's corners
const fewer = reduce({ vertices, faces }, { tolerance: 0.1, lo, hi, overhang: { up: '+z', angle: 45 } });
console.log(faces.length, 'triangles to', fewer.faces.length);
```

```text
7584 triangles to 2600
```

On the 3D example's surface (17,820 triangles to 9,498) it takes about a second.

| Figure                | Formula                                                                         | Source                                              |
| --------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| A corner's error at p | Σ over its faces' planes (n · p + d)², n the unit normal                        | Garland and Heckbert (1997)                         |
| Collapse allowed      | error ≤ tolerance², ends share exactly two corners, no face turned over 70°     | Garland and Heckbert (1997); Dey and others (1999)  |
| A face hangs          | its normal points down more than sin(limit) from level, and it isn't on the bed | the printer's overhang limit, degrees from vertical |

`printableDensities` (called `printable` until #490, a name kept for one more release: every other library's
`printable(model, printer)` gives findings, and this rewrites densities) makes a result printable before it's drawn,
the hard way: built up layer by layer from the bed, a cell stays only if something holds it up (a cell in the layer below, straight under it or next to that along one axis of the layer,
the five cells the overhang filter uses; a cell that touches one below only at a corner leans 54.7° and is not held; or,
within `reach` cells along its own layer, one that is: a short bridge); kept regions always stay. Whatever's left
hanging is emptied, and with it, layer by layer, whatever rested on it. It's what `cad optimise` does to every 3D result
with a build direction.

## Stress limits

Stiffness alone puts material in sharp inside corners, where stress concentrates and cracks start. Give a stress limit
(MPa) instead of a volume, and `optimise` finds the lightest layout that keeps every cell's von Mises stress under it:

<!-- slow: it takes three and a half minutes (below) -->

```js
import { discretise, optimise } from '@rulecad/topopt';

const problem = {                                                   // the first example's
  space: { at: [60, 0], size: [140, 40] },
  keep: [{ at: [0, 0], r: 6 }, { at: [120, 0], r: 5 }],
  avoid: [{ at: [0, 0], r: 2.8 }, { at: [120, 0], r: 2.3 }],
  supports: [{ at: [0, 0], r: 2.8 }],
  loads: [{ at: [120, 0], r: 2.3, force: [0, -20], case: 'down' }],
  material: { E: 2680, nu: 0.36 }, thickness: 6, cell: 1, filter: 2.5,
};
const spec = discretise({ ...problem, stress: 13 }); // pla.strength / 3, in place of a volume
const result = optimise(spec);
result.stress;     // { peak, limit, held, within, runs, drawn: { peak, surface, at, beside, away, judged }, copies }: MPa
result.grey;       // the share of design cells neither empty nor solid: under 0.1 is a clear part
```

**Time and memory.** On the first example's problem (140 × 40 cells) at 13 MPa: about 1,500 steps over two runs,
three and a half minutes, 135 MB (measured on a laptop, in Node).

`peak` is the largest stress in the cells at least half solid, analysed as the optimiser sees the design, grey cells
and all. `drawn` analyses the part an outline drawn at half density gives (each cell solid or empty): `drawn.peak` at
the cells' centres, as the limit reads it, and `drawn.surface` at the part's surface, as cad's strength checks read it
(fea's surface stress), with `drawn.at` where the surface peak is (mm). Where the result ends more than a tenth grey,
`result.warnings` says so: its peak is a blurred part's; check it again on smaller cells.

The limit is judged at the surface, as cad's `min_safety` reads a part: `drawn.judged` is the surface peak, or, when
that peak is beside a support or load (`drawn.beside`, `'support'` or `'load'`: within 3 mm of a held or loaded node,
never under one ring of cells, fea's `besideHolds`), the surface peak away from them (`drawn.away`, `{ stress, at }`,
null if every cell is beside one). Stress where a support or load acts on a few cells reads higher the smaller the
cells, so a peak there means little on its own; cad's analysis says it the same way. `within` is true when
`drawn.judged` and `peak` are both no more than 2% over the limit. A settled run whose part reads over at its surface
is optimised again from the start, holding the cells' centres to the limit scaled down by as much as the surface read
over (`held`), up to twice more (`runs`, 1 to 3), stopping at the first that keeps to it or does not settle; the run
that reads lowest at its surface is kept, and `steps` counts every run's. If that is still over, `within` is false and
`result.warnings` gives the figure, where it is and by how much.

- **How:** each cell's stress at its centre, as if solid, gets its own limit, scaled by its density so an empty cell's
  limit vanishes (Senhora, Giraldo-Londoño, Menezes, Paulino 2020). An augmented Lagrangian keeps them all: every 5
  steps its multipliers are raised where a limit is broken, and its penalty grows. Each step is a step of the method
  of moving asymptotes (`mma`, also exported: written from Svanberg's 1987 paper and his 2007 notes), and needs one
  more solve, for the adjoint.
- **Sharpening:** the projection settles at a sharpness of 8, where about a third of the cells were still grey (the
  tests' cantilever at 40 MPa: 45%). Then it is raised to 16, 32 and 64, up to 25, 50 and 50 steps, with the
  multipliers held and the move limit halved, and stops once under a tenth of the design is grey and the limit holds
  (the cantilever: 8% grey, with about a fifth less material). If no step does both, the least grey design that kept the limit
  is kept, and reported as grey. A run stopped by its step count before it settled is not sharpened.
- **Cost:** about a thousand steps, each with two solves, against about two hundred with one for the stiffest layout,
  and two or three times that for a part optimised again to bring its surface within the limit. Start on coarse cells.
- **Supports and loads:** every cell is limited, those where the part is held and loaded too, so give them some area
  (a hole's edge, a pad): a force on a point is an unlimited stress there.

The L-bracket ([`reference/lbracket.mjs`](https://github.com/JoniBach/rulecad/blob/main/packages/topopt/reference/lbracket.mjs), in the repository), the usual test: a 100 mm square less its top-right 60 mm, held along the
top of its upright arm and pushed down with 100 N at the end of its lower one, PLA 2 mm thick, on 1 mm cells. Each
result is re-analysed as it would be made: its smoothed outline, on 0.5 mm cells.

|                       | Space used | Grey | Compliance | Peak stress, on its cells | As drawn: centres, surface | As made  |
| --------------------- | ---------- | ---- | ---------- | ------------------------- | -------------------------- | -------- |
| Stiffest at 40%       | 40.0%      | 0.3% | 373 N·mm   | –                         | –                          | 67.2 MPa |
| Lightest under 25 MPa | 37.5%      | 9.2% | 433 N·mm   | 26.2 MPa                  | 28.5, 34.8 MPa             | 37.8 MPa |

![The L-bracket, stiffest and stress-limited](https://raw.githubusercontent.com/JoniBach/rulecad/main/packages/topopt/reference/lbracket.svg)

For the same material, the stress-limited bracket draws its members together with filleted joints, and its peak stress
falls by 44%. Two things to know:

- **A sharp corner in the space stays sharp.** The domain's inside corner is where both arms meet, and both results
  keep material there; on finer cells its stress keeps rising. The limit holds to within 5% on the optimiser's own
  cells, not on finer ones. Check the final part on finer cells (cad's `analysis` with a `cell`), and set the limit
  with that margin in mind.
- **It may not settle within its steps.** This one ran its 1,000 steps with the peak hovering 5% over the limit, so
  it was not sharpened (it ended 9.2% grey all the same). As drawn, its peak is 28.5 MPa at the cells' centres and
  34.8 MPa at the surface, at the inside corner, the reading cad's `min_safety` uses: its result says it is over
  (`within` false, and a warning: 39% over the limit). A run that did not settle is not optimised again; on 2 mm
  cells, where the first run settles 23% over at its surface (30.8 MPa, on the upright arm, 43% of the space), the
  third run keeps to it (24.8 MPa) with 69% of the space.
- **The limit is held at each cell's centre, which reads low in bending.** fea's surface stress, which cad's analysis
  and every strength check of the kit read, is higher in a member that bends, by about a cell's share (27% on four
  cells through, 10% on ten). The limits keep the centre reading, as each one's gradient comes from its own cell's
  movements, where the surface stress averages each corner over the cells round it, and is not smooth in the
  densities. So the result is judged at the surface, and optimised again under a lower centre limit where it reads
  over (above). How far the surface reads over is not steady from one limit to the next (the tests' cantilever on
  2 mm cells, one run each: 4% under to 26% over between 21 and 30 MPa), so a run again can come out much heavier, and
  a run under a limit too low to settle in its steps (the cantilever at 17 MPa: not in 1,000) is not kept. Check the part
  as made (cad's `analysis` with `min_safety`).
- **Stress at each cell's corners does not round it either.** Limiting every cell at its four corners, where a sharp
  corner's stress shows, in place of its centre, was tried on 2 mm cells: at 25 MPa the peak as made fell from 33.7 to
  28.9 MPa, but the corner stayed solid, and at 20 MPa the run did not settle (a peak of 109 MPa). It is not built in.

### Robust stress limits

A part is never printed exactly as drawn: an edge comes out a little in or a little out. Give `robust: true` with the
limit and the layout is optimised as three copies at once: the design as made, an eroded copy (thinner, projected at
0.7) and a dilated one (thicker, at 0.3), with the limit held on every cell of all three (Wang, Lazarov and Sigmund
2011; with stress limits, da Silva, Beck and Sigmund 2019). The lightest of the design as made is what's sought.
`result.stress.copies` gives the eroded and dilated copies' peaks for every lightest layout, robust or not.

| The cantilever of the tests, 20 MPa, 2 mm cells | Space used | Peak as made | Made thin | Made thick |
| ----------------------------------------------- | ---------- | ------------ | --------- | ---------- |
| Plain                                           | 73.3%      | 20.2 MPa     | 555 MPa   | 19.9 MPa   |
| Robust                                          | 92.1%      | 19.8 MPa     | 20.1 MPa  | 19.8 MPa   |

The plain layout keeps a member that is just thick enough as drawn; a little thinner, it comes apart (its peak is
over 25 times the limit). On the L-bracket at 25 MPa, re-analysed as made on cells half the size:

| L-bracket, 25 MPa    | Space used | Grey | Peak as drawn (centres, surface) | Peak as made (half cells)                 | Settled        |
| -------------------- | ---------- | ---- | -------------------------------- | ----------------------------------------- | -------------- |
| Plain, 2 mm cells    | 45.1%      | 8.0% | 25.7, 31.3 MPa                   | 32.6 MPa                                  | yes, 930 steps |
| Robust, 2 mm cells   | 56.5%      | 3.7% | 23.7, 27.3 MPa                   | 32.3 MPa                                  | yes, 533 steps |
| Plain, 1.6 mm cells  | 41.3%      | 6.1% | 25.5, 30.4 MPa                   | 719 MPa (a member left too thin to carry) | yes, 753 steps |
| Robust, 1.6 mm cells | 53.1%      | 2.7% | 24.5, 28.0 MPa                   | 27.9 MPa                                  | yes, 564 steps |

Robust costs three solves and three adjoints a step, and more material. What it buys is a result that is what it
claims to be when made: on 1.6 mm cells the plain result came apart as made, the robust one stayed 12% over the limit,
at the inside corner. That corner still stays sharp: robustness does not round the space's own corners, since the
filter counts the cut-out as empty and the design as made keeps a solid cell there. Three more ways were tried on
2 mm cells with the robust copies, and none is built in: limiting each cell at its four corners (the corner cell
emptied and the peak as made fell to 23.9 MPa, but the space used rose to 76%, and 1,000 steps did not settle), at its
four Gauss points (21.3 MPa as made, the corner cell emptied, 72% of the space, 1,500 steps unsettled, the space used
still rising) and at the space's inside corners only (68%, unsettled). Each limit at a sharp corner is a stress that
rises without end as cells shrink, so it keeps the augmented Lagrangian's penalty growing, and the optimiser answers it
with material everywhere. A rounded inside corner with the peak under the limit as made, as the published results
show, is still to be met.

## Mechanisms

A compliant mechanism is a part that moves by bending: push here, and there moves, with no joints. Give the problem an
`output` (where it should move, along one axis, against a spring) and the first load becomes the input (with
`input_spring`, a spring it pushes against); the optimiser then makes the layout that moves the output furthest
(Sigmund 1997), by the method of moving asymptotes under the volume. The travel it maximises is divided by the first
step's, so the run goes the same way whatever the part's size, stiffness or force.

```js
import { discretise, optimise } from '@rulecad/topopt';

const spec = discretise({
  space: { at: [20, 10], size: [40, 20] }, cell: 1, volume: 0.3, filter: 1.5, material: { E: 1, nu: 0.3 }, thickness: 1,
  supports: [{ at: [0.5, 0.5], size: [1, 1] }, { at: [0.5, 19.5], size: [1, 1] }],
  loads: [{ at: [0.5, 10], size: [1, 2], force: [1, 0] }], input_spring: 0.1,   // pushed to the right at the left edge
  output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 0.1 },    // the right edge should move left
});
const result = optimise(spec);
result.mechanism;  // { travel (mm, the output along its direction), input (mm, the input along the push), advantage (travel / input),
                   //   firstTravel (mm, how far the first step moved the output, either way), barelyMoves (true or false) }
```

**Time and memory.** 40 × 20 cells: about 200 steps, 4 seconds, 70 MB (measured on a laptop, in Node).

That one is the force inverter, the classic test: a block pushed at its left edge whose right edge moves the other
way. The springs matter: the output's stands for what the mechanism works against, the input's for what pushes it;
softer springs give more travel and a smaller advantage. The travel's gradient (an adjoint solve with the output's
direction as the load) agrees with finite differences.

**Check that it moves.** Where a mechanism's run ends is sensitive to what you ask for: under a stress limit, or
without `robust`, a small change in the volume can turn a layout that moves its output well into one that hardly moves
([The same run on every machine](#the-same-run-on-every-machine)). A layout that does not move keeps any stress limit,
so it can look like a good result. The run starts from an even block, whose output
moves a little the way it is pushed; if the output of the design as made travels less than that first step's
(`firstTravel`), the wrong way or hardly at all, `result.mechanism.barelyMoves` is true and `result.warnings` says
so. Run it again with the volume a hair either side (0.3001 or 0.2999 in place of 0.3), or a looser limit. A working
inverter's output moves 7 to 34 times as far as the first step's; the PLA inverter below, optimised under a strain
limit, once ended moving a sixth as far.

Left to itself, mechanism synthesis makes point hinges: a joint one cell wide and half empty is the most compliant
there is, and no printer makes it. So a mechanism is optimised robustly (Wang, Lazarov and Sigmund 2011): its travel
on an eroded copy of the design (projected at a threshold of 0.7), its volume on a dilated one (0.3), the design as
made between them. A hinge that survives erosion has real width, and the result is one piece, cell to cell. The
price: the design as made is stiffer than the eroded copy it was optimised on, by a hinge width's worth of
stiffness (which goes as the width cubed), so `result.mechanism` reports what the design as made does, and it moves
less than the run's progress figures suggested. `result.mechanism.copies` gives the eroded and dilated copies' travels.

The eroded copy alone leaves the dilated one free to stiffen: made a little thick, the hinges of the PLA inverter
below fill in and its output moves 0.014 mm against 1.54 mm as made. With `robust: true` the worst of the three copies
is optimised, by the bound formulation (Bendsøe, Olhoff and Taylor 1983, as Wang, Lazarov and Sigmund 2011 use it):
one more variable z is minimised under each copy's minus travel over the first step's, z for each, so whichever
copy moves least is the one improved. Two more things come with it, as in da Silva, Beck and Sigmund (2019): the filter
counts the cells past the grid's edges as empty (Clausen and Andreassen 2017), else a member one cell thick along an
edge survives erosion and the copies cheat there; and so the cells at the supports, input and output are kept solid.

| PLA inverter, 1 mm cells, 10 N | Travel as made | Made thin | Made thick | Space used |
| ------------------------------ | -------------- | --------- | ---------- | ---------- |
| Eroded copy (default)          | 1.54 mm        | 16.5 mm   | 0.014 mm   | 29.8%      |
| Worst of three (`robust`)      | 1.74 mm        | 1.74 mm   | 1.74 mm    | 27.9%      |

The worst copy moves about 120 times as far. (Made a little thin, the default layout's hinges all but part, so it
moves far and weakly.) The robust layout leaves some of its volume unused (more material would not move the worst copy
further). On these cells, with a 1.5 mm filter, it still has joints where cells meet only at a corner: a hinge a node
wide. A wider filter is the cure in principle; at 2.5 mm on 1 mm cells the inverter's worst copy moved 0.02 mm, so on
cells this coarse the robust inverter is a layout to read, not a part to print: some of its members are one and two
cells wide, and the smoothed outline (`outlines`) loses them, drawing it in pieces.

### The same run on every machine

A run is thousands of sums, and the last digits of a sum differ a little from one kind of computer to another. A
mechanism has many layouts that move its output nearly as well, so that hair's difference could lead the run to
another one, as a volume of 0.300001 in place of 0.3 did. Two things were changed for it, and they settle what a
`robust` run improves, the copy that moves least, though not every figure of a mechanism.

**A mechanism takes steps half as long as the other layouts'**: a step changes a cell's density by 0.1 at most, not
0.2, and the design counts as still at a change of 0.005, not 0.01. (`optimise(spec, { move, tol })` sets them
yourself.) The inverters above, at three volumes a hair apart, with each setting tried (the output's travel as made
in mm, on Linux; for the `robust` run its copy that moves least too, where it was measured):

| Longest step, still at                               | PLA inverter at 0.29999, 0.3, 0.300001 | The same, `robust`   | Its copy that moves least | Force inverter (E 1) |
| ---------------------------------------------------- | -------------------------------------- | -------------------- | ------------------------- | -------------------- |
| 0.2, 0.01 (before)                                   | 0.12, 0.35, 0.70                       | 2.54, 2.53, 4.84     | 1.44, 1.49, 1.72          | 1.53, 1.58, 1.55     |
| 0.1, 0.01                                            | 1.40, 1.05, 1.28                       | 3.06, 3.06, 3.07     | 1.78, 1.78, 1.78          | 1.55, 1.58, 1.58     |
| **0.1, 0.005 (now)**                                 | **1.61, 1.54, 1.63**                   | **1.73, 1.74, 1.74** | **1.70, 1.74, 1.74**      | **1.49, 1.60, 1.56** |
| 0.05, 0.0025                                         | 1.93, 1.23, 1.46                       | 1.79, 1.78, 1.77     | 1.30, 1.28, 1.28          | 1.65, 1.66, 1.67     |
| 0.2, 0.01, the penalty raised in stages (1, 2, 3)    | 2.04, 0.11, 4.37                       | 4.32, 4.99, 4.94     | not recorded              | 0, 0, 0              |
| 0.2, 0.01, the edges sharpened in stages half as big | 0.15, 0.34, 0.19                       | 2.63, 2.17, 2.72     | not recorded              | 1.54, 1.55, 1.56     |

(The trials were run before the rule below changed. With it, the second and fourth rows' `robust` runs give the same
figures as shown; the last two rows' cannot be run again, as `optimise` has no such settings.)

**A `robust` run ends only once its figure has held.** When the edges are last sharpened, the travel of the copy made
thin falls to nothing, then climbs back over some 50 steps, in fits and starts. The run is done when the travel of the
copy that moves least has stopped improving: within 0.1% over 10 steps. It used to compare only the first of those
steps with the last, so a step that happened to match the one 10 before it ended the run part way up the climb. On
Linux a volume of 0.300011 stopped the inverter above so, its figure 0.85% apart over those steps and its thin copy at
1.57 mm; on Windows, with its equations solved by multigrid, it ended with its thin copy at 1.55 mm, where the other
runs there gave 1.73 to 1.75 mm. Now the figure must hold within 0.1% at every one of the 10 steps, and the Linux run
ends at 1.75 mm. The other kinds of run still compare the first step with the last, as they always have.

That takes more steps: 238 to 298 at the 121 volumes below with Node 22, where it took 226 to 290, and at 73 of them the
old run had ended with its figure still changing (by up to 3.2% over those 10 steps). Every run here was given
`steps: 400`.

**So a robust mechanism is given 700 steps where none are asked for**, flat or solid, with a stress or strain limit or
without. A flat part's 300 left no room: the longest run above used 298 (303 with Node 24), one of the tests' runs took
304 on macOS, and other robust mechanisms take more. A mechanism without `robust`, and every part that is not a
mechanism, is given what it was. What robust mechanisms took to settle, each allowed 2,000 steps (Linux, Node 24):

| Robust mechanisms, no limit                                                                                                                                                                                                            | Runs | Steps to settle        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------- |
| This README's and the tests': the PLA inverter above (at 0.29999, 0.3, 0.300001 and 0.300011, and at 0.3 by `mg`), the force inverter, and the PLA inverter on 2 mm cells (which does not move on cells that coarse)                   | 7    | 246 to 295             |
| The PLA inverter above at the 121 volumes below                                                                                                                                                                                        | 121  | 241 to 303             |
| `reference/inverter.mjs`'s inverter (0.5 mm cells, a 1.5 mm filter) with `robust` added                                                                                                                                                | 1    | 342                    |
| Others like them: the two inverters at other volumes (0.15 to 0.5), with other springs, filters, cells, block sizes and outputs, a penalty of 4, a mirror, no projection, the equations solved other ways, and a slab three cells deep | 47   | 39 to 520, and one 960 |

Of the 47 others, 19 took more than 300 steps, and 2 of them more than 500: 520 (a 2.5 mm filter on 1 mm cells) and 960
(the reference script's inverter on 1 mm cells with a 3 mm filter), whose worst copies ended moving 0.02 and 0.03 mm.
The slab, the one solid tried, took 469 of the 500 a solid is given. So 700: twice the reference script's 342, and a
third above the 520 (and more than twice the 304 seen on macOS). The same inverter's count varies by a quarter for a
hair's difference in volume (241 to 303), so less room than that above the slowest seen would not hold. Of these, only
the run of 960 does not fit. With Node 22, whose sums differ in their last digits, the first row's six not solved by
`mg` took 243 to 288, the reference script's 330, and the PLA inverter with a 2 and a 2.5 mm filter 448 and 469 (493 and
520 with Node 24).

**A wide filter on coarse cells can take more, or never settle.** The two inverters on 1 mm cells were run again with
filters of 2, 2.5, 3 and 4 mm, at seven volumes from 0.2 to 0.5: 56 runs, each allowed 2,000 steps. 40 settled within
700 steps, 4 more at 734 to 960, and 12 had not settled at 2,000, so no figure near these would let every run finish.
On 0.5 mm cells, at a volume of 0.3 with filters of 2, 2.5 and 3 mm, all six settled: five within 429 steps, one at 828. The force inverter above with a 2 mm filter is one of the 12. The figure of such a run can swing up and down, so
what it ends with rests on the step it stops at, and more steps need not make it better. That inverter's worst copy
moved 1.50 mm at 300 steps and at 700, but at a volume of 0.35 it moved 1.51 mm at 300 and 1.18 mm at 700, and with a
3 mm filter 0.28 and 0.18 mm. When `converged` is false, try finer cells or another volume before giving it more steps.

On other systems only the tests' runs of the inverter have been counted, in CI. Five (at 0.29999, 0.3, 0.300001, 0.3 by
`mg` and 0.300011) took 264 to 304 steps on macOS, 262 to 283 on Windows, and 246 to 295 on Linux. At a volume of 0.2
the count differs far more from one machine to another: 311 steps on macOS, 329 and 374 on Linux (Node 22 and 24) and
500 on Windows. So a run that takes over about 440 steps on one machine may run out of 700 on another.

A run stops when it settles, so the steps it is allowed cost it nothing: the inverter above takes its 246 steps, about 5
seconds, and comes out the same to the last digit given 300, 700 or 2,000. A run that never settles uses every step, as
a robust mechanism under a stress or strain limit most often does ([A mechanism's strength](#a-mechanisms-strength)),
and as some with a filter of two cells or more do with no limit: it now takes 700 steps where it took 300, 18 seconds
where it took 7 for the inverter under a limit. A solid that never settles takes 700 where it took 500, and solids are
slow: the slab's 469 steps took an hour and a half, beside other work on four processors. A run whose steps ran out says
so (`converged` false), and may have stopped part way up the same climb.

**With `robust: true` the copy that moves least holds.** That copy is what the run improves, and what a maker can
count on: `Math.min(travel, copies.eroded, copies.dilated)` of `result.mechanism`. On Linux, at each of the 121
volumes from 0.29994 to 0.30006 a millionth apart, it moved 1.64 to 1.75 mm, and 1.68 to 1.75 mm at all but one of
them (1.57 to 1.75 mm before the rule changed). With the equations solved two other ways, whose last digits differ as
another machine's do (`method: 'mg'` at 0.29999, 0.3 and 0.300001, and `'cg'` at the last two; at 0.29999 `'cg'` gives
up on a step, as it did before), it moved 1.73 to 1.78 mm. topopt's tests hold it within a tenth, from run to run and of
1.74 mm, at five runs on each kind of machine they run on, and print what each gave: 1.70 to 1.75 mm on Linux (Node 22
and 24), 1.72 to 1.75 mm on Windows and 1.74 to 1.75 mm on macOS. A tenth is not far off: the least and the most of
all the Linux runs above, 1.64 and 1.78 mm, are 8.9% apart.

**Its travel as made holds less well.** As made the output moves at least as far as that copy, and most often the
same: 1.69 to 1.76 mm at 114 of the 121 volumes. At the other 7 (0.300003 is the nearest to 0.3) it moved 2.68 to
3.05 mm, and 3.07 mm by `'cg'` at 0.300001: another layout, whose thin and thick copies move as far as the others' do
while its copy as made moves nearly twice as far. A robust run improves only the copy that moves least, so nothing in
it chooses between the two layouts, and a hair's difference still does. No setting has been tried against this, so
plan on the copy that moves least, and read `travel` as what this one run gave.

**Without `robust` the travel as made does not hold, and no setting tried makes it.** The three volumes in the table
agree at the kept setting, but 0.300002 moved the output 1.02 mm, 0.300005 1.80 mm, and `method: 'cg'` at 0.3 0.94 mm.
The reason is what that run improves: only the copy made a little thin, which moved 16.1 to 16.5 mm in every one of
them. Many layouts serve that copy equally well and move differently as made, so the travel as made rests on where the
run happens to stop: kept going to 800 steps, it fell to 0.14 mm while the thin copy still moved 16.5 mm. Shorter steps
do narrow it (0.94 to 1.80 mm, where it was 0.12 to 0.70 mm), and the tests hold the thin copy's travel within a tenth
and the travel as made to at least 0.8 mm.

A bigger change in the volume can lead further away. Without `robust`, a volume of 0.301 or 0.3001 moved the output
1.72 or 1.53 mm, but 0.2999 moved it 0.87 mm and 0.299, 0.40 mm. With `robust` the same four volumes gave 1.74 to
2.53 mm as made, and no copy moved less than 1.48 mm. So use `robust` for a mechanism you mean to make.

### A mechanism's strength

A mechanism bends, so its hinges are where it breaks. Give a mechanism a `stress` limit (MPa), or a `strain` limit (a
share of the length, times the material's E: a printed plastic's strain at yield is about its strength over its
modulus), and once optimised it is checked against it at its input force:

```js
import { discretise, optimise } from '@rulecad/topopt';

const inverter = {                                                  // the force inverter above, in PLA 4 mm thick
  space: { at: [20, 10], size: [40, 20] }, cell: 1, volume: 0.3, filter: 1.5, thickness: 4,
  supports: [{ at: [0.5, 0.5], size: [1, 1] }, { at: [0.5, 19.5], size: [1, 1] }],
  loads: [{ at: [0.5, 10], size: [1, 2], force: [10, 0] }], input_spring: 0.268,
  output: { at: [39.5, 10], size: [1, 2], direction: [-1, 0], spring: 0.268 },
};
const result = optimise(discretise({ ...inverter, material: { E: 2680, nu: 0.36 }, strain: 0.003 })); // PLA, 0.3%
result.stress; // { peak, limit, strain, strainLimit, within, force, travel, copies, drawn: { peak, surface, at, beside, away, judged, apart } }
```

**Time and memory.** The inverter above with its strength checked: about 220 steps, 8 seconds, 75 MB.

`peak` is the largest von Mises stress at the cells' centres in the design as made (cells at least half solid) under the
input force. A bar that bends has its stress at its surface and almost none at its middle, and a mechanism's bars are one
to three cells thick, so the centres can read several times too low. So the result also reads the part as drawn at its
surface, as `cad check` does: `drawn.judged`, away from supports and loads ([Stress limits](#stress-limits) says how).

`force` is the input force that takes the part to the limit, and `travel` how far the output moves then. **They rest on
the larger of the two readings.** The part is linear, so both are the input force and the output's travel times the limit
over that reading. `within` is true when both readings are no more than 2% over the limit at the input force. When it is
false, `result.warnings` says by how much, where, and the force it may be pushed with.

For the PLA inverter above (40 by 20 mm, 4 mm thick, pushed with 10 N against springs of 0.268 N/mm), `peak` is 17.9 MPa,
the surface reads 15.0 MPa and the output moves 1.54 mm. So at 0.3% (8.04 MPa) it may be pushed with only
10 × 8.04 / 17.9 = 4.5 N, its output then 0.69 mm along. (These are one run's figures: without `robust`, a hair's
difference in the volume or the sums peaked it at 11 to 30 MPa.)

With `robust: true` added to that call, `peak` is 8.32 MPa, 3.5% over the limit, but the surface reads 43.5 MPa, at
(5.5, 19.5), on the top edge 5 mm from the held corner. The output moves 2.51 mm at 10 N. So it may be pushed with only
10 × 8.04 / 43.5 = 1.85 N, its output then 0.46 mm along. By the centres alone, as it was worked out before, it was given
9.66 N and 2.42 mm: 5.2 times too much. On finer cells the same shape's surface settles at about 57 MPa (1, 0.5, 0.25 and 0.125 mm cells read 43.5, 53.4,
56.3 and 56.8 MPa), so leave room, and check the part on finer cells before making it. (Linux, Node 24. With Node 22 the
run ends in another layout, whose surface reads 48.1 MPa: 1.67 N and 0.54 mm.)

**When the part as drawn comes apart, there is no force.** `drawn` takes each cell as solid at half density or more, else
empty. In a run stopped early, or one whose hinges are still grey, that can leave the push joined to nothing. Its surface
then reads next to nothing at any push, so `force` and `travel` are null, `within` is false, and a warning says so.
`drawn.apart` names what the push is not joined to: `'output'` or `'support'`, or `'push'` when nothing solid takes it.

Without `robust`, the limit checks the layout and does not shape it. With `robust: true` the mechanism is optimised
under it, as in da Silva, Beck and Sigmund (2019): every cell's limit on each of the three copies, kept by the
augmented Lagrangian the lightest layout uses (its penalty starting at 1), added to z. Two choices make it work, each
found by trial on the inverter: the cells at the supports, input and output are not limited (a force on a small pad
is a stress there, whatever the layout, as the paper also sets it), and each limit is relaxed by the cell's density
cubed rather than its density. With density alone the empty cells between moving parts, which stretch far and as if
solid carry huge stresses, held the output still: the travel went to 0 at every limit tried, 2% included.

| PLA inverter, 10 N, limit 0.15% (4.02 MPa) | Peak as made (centres) | Surface as drawn | Made thin | Made thick | Travel as made | Worst copy |
| ------------------------------------------ | ---------------------- | ---------------- | --------- | ---------- | -------------- | ---------- |
| Checked only (default)                     | 17.9 MPa               | 15.0 MPa         |           |            | 1.54 mm        | 0.014 mm   |
| Optimised under it (`robust`)              | 1.30 MPa               | none: in pieces  | 0.09 MPa  | 4.78 MPa   | 0.071 mm       | 0.067 mm   |

**The limit is held at the cells' centres, not at the surface.** So a mechanism optimised under a limit can end well over
it at its surface, as the robust inverter at 0.3% above does. Nothing in the run corrects that: the `force` reported
does. Running it again under a lower limit, as is done for a lightest layout, was tried on six such inverters. It did not
help. Five read over at their surface at first. Within two more runs, four of them moved their output less than the run's
first step did, and the fifth moved a tenth as far as it had and did not settle.

**Experimental: the figures above are one machine's.** A mechanism optimised under a limit is still sensitive to a
hair's difference, in the volume or in the sums of the machine it runs on: shorter steps settle a mechanism without a
limit (above), not this one. The run in the table ends well under the limit but moves little, and its 400 steps ran
out with its travel still changing (a tenth over the last 10); with a volume of 0.300001 or 0.29999 in place of 0.3 its
output moves 0.55 or 0.12 mm (0.57 and 0.93 mm with the longer steps).
More steps do not settle it: given 1,200 it ran them all, the travel of its copy that moves least never within 1.4%
over 10 steps (0.1% would end the run), and `converged` was false as it is at 400. Before, it ended at step 369 and
said it had settled, on a step that happened to match the one 10 before it.
With no steps asked for it is given 700 (300 before), and its figures move again: 1.47 MPa and 0.081 mm as made, on the
machine the table's are from (Linux, Node 22). With Node 24 there, 300 steps gave 3.29 MPa and 0.88 mm, inside the limit
of 4.02 MPa as made; 400 gave 4.08 MPa and 0.72 mm, and 700 give 4.13 MPa and 0.26 mm, both just over it. The surface of
all three reads 2.6 MPa. (With Node 22 the runs of 300, 400 and 700 steps all come apart as drawn.) None of these runs
settled, so more steps are not a better result here: read `converged` and `within` before using one. Of nine robust
mechanisms tried under a limit, three settled within 300 steps, one took 443, and five had not settled at 1,000.
It cuts the checked-only layout's peak, but check the result as drawn (`cad check` finds loose pieces) before printing
it, read `within`, `force` and `drawn` in `result.stress` and its travel in `result.mechanism`, and try a volume a hair
either side when it hardly moves. Making it hold the same on every machine is left: topopt's own test that this inverter still moves is kept
as a known failure (marked to do) until it does.

Before the method of moving asymptotes was rewritten (0.4.0), on one machine, the design as made kept to the limit (4.03
MPa) and still moved its output 1.9 mm. Made a little thick, its peak was 66% over: the dilated copy's limits are in the
problem but did not hold by the time it settled (its stopping test is the travel, not the limit). So read
`result.stress.copies` before trusting a thick print, and keep the input force under the `force` reported. Earlier
tries, without the three copies: the augmented Lagrangian added to the eroded copy's travel (the travel went to 0), and
the stresses' p-norm (p = 8) as a second limit after de Leon, Alexandersen, Fonseca and Sigmund (2015), with Le et al.'s
(2010) correction (the final peaks missed the limit by up to 80%).

## Checked against the published code

With projection off, it matches the 88-line MATLAB code of Andreassen and others (2011), top88.m, step for step:

- **The MBB beam** (60 × 20, volume 0.5): 127 steps to a compliance of 218.80.
- **A short cantilever** (48 × 24, volume 0.4): 100 steps to 99.49.

The MBB beam, as `discretise` takes it. The published code optimises the half beam: its left edge is the line of
symmetry, so it is held across only (`fix: 'x'`), and its bottom right corner rests on a roller (`fix: 'y'`). The
code has no projection and a filter of 1.5 cells, and its material has E 1 and ν 0.3. It takes about two seconds:

```js
import { discretise, optimise } from '@rulecad/topopt';

const spec = discretise({
  space: { at: [30, 10], size: [60, 20] },             // 60 × 20 cells of 1 mm
  supports: [
    { at: [0, 10], size: [0.1, 20], fix: 'x' },        // the left edge, the line of symmetry: held across
    { at: [60, 0], r: 0.1, fix: 'y' },                 // a roller under the bottom right corner: held up
  ],
  loads: [{ at: [0, 20], r: 0.1, force: [0, -1] }],    // a unit load down on the top left corner
  material: { E: 1, nu: 0.3 }, thickness: 1, cell: 1, volume: 0.5, filter: 1.5, projection: false,
});
const result = optimise(spec);
console.log(result.steps, 'steps, compliance', result.history.at(-1).toFixed(2));
```

```text
127 steps, compliance 218.80
```

The docs site runs the same MBB beam live in the browser, in a worker, to the same 127 steps and 218.80.

In 3D it matches Liu and Tovar's top3d.m (2014) step for step: a cantilever of 24 × 8 × 8 cubes, 145 steps to
4906.73. The overhang filter's gradient agrees with finite differences.

The numbers in the tests were worked out with Python copies of the two MATLAB codes, kept outside this repository:
top88.m's authors reserve all rights to it, and top3d.m's terms were not checked. To work them out again, fetch the
original codes, which each paper prints in full (top88.m is also offered at www.topopt.mek.dtu.dk), and run them on
the problems the comments in `test.mjs` give. Both papers are listed under References.

Its gradients agree with finite differences through the filter and the projection.

## Adding a strategy

`optimise` is one loop over a strategy's steps, in `optimise.mjs`. There are five strategies, one for each kind of
problem: the lightest layout under a stress limit (`lightestLayout`), a mechanism (`mechanismTravel`), the worst of a
robust mechanism's three copies (`worstOfThree`), the stiffest part with its voids prevented (`ventedStiffest`) and
the stiffest part that fills a volume, by the optimality criteria (`optimalityCriteria`). The loop counts the steps,
tells `onStep`, and stops when the strategy says to; the strategy analyses the design and moves it.

A strategy is a function of the run's context (the problem, the model, its cells and free cells, the volume to fill)
that keeps its own state (its optimiser, multipliers, scales and arrays) and gives:

- `initial`: the density the free cells start at;
- `step(state)`: one step. It reads the loop's state (the design `x`, which it must not change, the sharpness `beta`,
  the step, the steps since the sharpness changed, and the figures so far in `history`) and gives the step's record:
  `figure` (the number kept in `history` for the step), `compliance`, `report` (more for `onStep`) and `x`, the next
  design as a new array (none when the step does not move it), with `converged`, `stop` or a new `beta` when the step
  decides one;
- `running(state)` and `steps(state)`: whether to take another step, and the step count `onStep` reports;
- `next(state, change, record)`: after a step that moved the design, a new `beta`, or `stop`; most strategies use the
  shared `settles` (sharpen when the design settles, stop when it stops changing);
- optionally `finish()`, an earlier design to keep in place of the last, and `firstTravel()`, a mechanism's first
  travel.

Add it to `STRATEGIES` and choose it by its kind in `problemOf`. Every array the model gives (`physical`, `evaluate`,
`volumeGradient`, `drawn`) is the caller's to keep (no later call changes it), so a strategy can analyse as many copies
of the design as it needs, in any order, and keep what it is given. The one thing carried between the model's calls is
the solver's start (it starts from the last answer, which can move an iterative solve's last figures), so analyse the
copies in the same order each step. `test/history.test.mjs` holds one problem of each strategy, every step, to 6
significant figures: a change that should not move any number must leave them all as recorded.

## Glossary

- **Compliance:** the load times how far it moves (N·mm); the inverse of stiffness.
- **Volume:** the share of the space the result fills, 0 to 1.
- **Filter radius:** about the thinnest member, in mm.
- **Undercut:** material the tool or mould can't reach, because other material lies between it and the side the tool
  comes from or the mould is drawn off to.
- **Parting plane:** where a two-part mould's halves meet.
- **Draft:** a slight taper on faces along the draw, so a part slides out of its mould.
- **Eroded, dilated:** copies of the design projected at a higher or lower threshold (0.7, 0.3): the part as if made a
  little thin or a little thick all round.
- **Bound formulation:** making the worst of several measures best, by minimising one extra variable that each of
  them must stay under.
- **Feature:** the thinnest member a process makes, mm.
- **Von Mises stress:** one number for how hard a point of material is worked, from all its stresses together; it's
  compared with the material's strength.

## Sources

- Sigmund, O., "On the design of compliant mechanisms using topology optimization", _Mechanics of Structures and Machines_ 25(4), 1997: the output-travel objective and its adjoint.
- Wang, F., Lazarov, B. S., and Sigmund, O., "On projection methods, convergence and robust formulations in topology optimization", _Structural and Multidisciplinary Optimization_ 43, 2011: the eroded, intermediate and dilated designs.

- Bendsøe, Sigmund (2003). _Topology Optimization: Theory, Methods and Applications_. Springer.
- Andreassen, Clausen, Schevenels, Lazarov, Sigmund (2011). Efficient topology optimization in MATLAB using 88 lines
  of code. _Structural and Multidisciplinary Optimization_ 43, 1–16.
- Wang, Lazarov, Sigmund (2011). On projection methods, convergence and robust formulations in topology optimization.
  _Structural and Multidisciplinary Optimization_ 43, 767–784.
- Liu, Tovar (2014). An efficient 3D topology optimization code written in Matlab. _Structural and Multidisciplinary
  Optimization_ 50, 1175–1196.
- Langelaar (2017). An additive manufacturing filter for topology optimization of print-ready designs. _Structural and
  Multidisciplinary Optimization_ 55, 871–883.
- Langelaar (2019). Topology optimization for multi-axis machining. _Computer Methods in Applied Mechanics and
  Engineering_ 351, 226–252.
- Sigmund (2007). Morphology-based black and white filters for topology optimization. _Structural and
  Multidisciplinary Optimization_ 33, 401–424.
- Liu, Li, Chen, Tong, Cheng (2015). An identification method for enclosed voids restriction in manufacturability
  design for additive manufacturing structures. _Frontiers of Mechanical Engineering_ 10, 126–137.
- Gersborg, Andreassen (2011). An explicit parameterization for casting constraints in gradient driven topology
  optimization. _Structural and Multidisciplinary Optimization_ 44, 875–881.
- Taubin (1995). A signal processing approach to fair surface design. _SIGGRAPH '95_, 351–358.
- Garland, Heckbert (1997). Surface simplification using quadric error metrics. _SIGGRAPH '97_, 209–216.
- Dey, Edelsbrunner, Guha, Nekhayev (1999). Topology preserving edge contraction. _Publications de l'Institut
  Mathématique (Beograd)_ 66 (80), 23–45.
- Senhora, Giraldo-Londoño, Menezes, Paulino (2020). Topology optimization with local stress constraints: a stress
  aggregation-free approach. _Structural and Multidisciplinary Optimization_ 62, 1639–1668.
- Le, Norato, Bruns, Ha, Tortorelli (2010). Stress-based topology optimization for continua. _Structural and
  Multidisciplinary Optimization_ 41, 605–620.
- de Leon, Alexandersen, Fonseca, Sigmund (2015). Stress-constrained topology optimization for compliant mechanism
  design. _Structural and Multidisciplinary Optimization_ 52, 929–943.
- da Silva, Beck, Sigmund (2019). Stress-constrained topology optimization considering uniform manufacturing
  uncertainties. _Computer Methods in Applied Mechanics and Engineering_ 344, 512–537.
- da Silva, Beck, Sigmund (2019). Topology optimization of compliant mechanisms with stress constraints and
  manufacturing error robustness. _Computer Methods in Applied Mechanics and Engineering_ 354, 397–421.
- Clausen, Andreassen (2017). On filter boundary conditions in topology optimization. _Structural and
  Multidisciplinary Optimization_ 56, 1147–1155.
- Bendsøe, Olhoff, Taylor (1983). A variational formulation for multicriteria structural optimization. _Journal of
  Structural Mechanics_ 11, 523–544.
- Svanberg (1987). The method of moving asymptotes: a new method for structural optimization. _International Journal
  for Numerical Methods in Engineering_ 24, 359–373.
- Svanberg (2007). MMA and GCMMA, two methods for nonlinear optimization. Notes, KTH Royal Institute of Technology,
  Stockholm.

## Licence

MIT (see [LICENSE](LICENSE)), all of it. The method of moving asymptotes (`mma`) is written from Svanberg's published
papers, his 1987 paper and his 2007 notes (in the references above), since version 0.4.0. Versions 0.2.2 to 0.3.9 carried
a translation of his MATLAB code, which is under the GNU General Public License version 3 or later: if you copied `mma`
from one of those, take it again from a later version.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
