# @rulecad/printcheck

Is this mesh printable on an FDM printer? Hand it triangles and your printer's limits; get back findings in plain
words. No dependencies; browsers and Node 22.13 or later.

```js
import { check } from '@rulecad/printcheck';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42, print_gap: 0.3, foot: 0.15 };
const triangles = [                                // a 20 × 4 × 12 mm wedge; yours come from an STL or from JSCAD
  [[0, 0, 0], [0, 4, 0], [20, 0, 0]], [[0, 0, 0], [20, 0, 0], [0, 0, 12]],
  [[0, 0, 0], [0, 0, 12], [0, 4, 0]], [[20, 0, 0], [0, 4, 0], [0, 0, 12]],
];
const findings = check(triangles, printer);
// [{ level: 'pass', text: '20 × 4 × 12 mm, fits the bed' }, { level: 'pass', text: '40 mm² flat on the bed' }, …]
// and where a part needs it: { level: 'warn', text: 'an underside at z 10 starts in mid-air: needs support …' }
```

Each finding is in the kit's one shape: a `level`, its `text`, and for programs a `code` (`print.bridge`, …), the
`values` behind it and, where it is known, `at` and `box`. The level is `pass`, `info` (a note, neither a pass nor a
fault), `warn` or `fail`; a program looking for faults reads `warn` and `fail`. The type is `Finding`, in
`finding-type.mjs`.

What the levels mean, and which to act on:

- `fail`: the part cannot print as it is: it does not fit the bed, it does not sit on the bed (its lowest point is
  above z = 0, `print.off-bed`, with the gap in mm; or nothing of it lies flat there), it is turned inside out, or it
  is empty. Change the part.
- `warn`: it may print, but not as drawn without help: it needs supports (an underside or island in mid-air, a bridge
  too wide, a ledge, an overhang past the limit), it has holes in its surface, a piece of it is loose, or two parts
  join on the first layer. Read each one: supports in the slicer may be the answer.
- `pass` and `info`: what was checked and found sound, and notes. Nothing to do.

A program that stops a print, or a build, should stop on `fail` **and** on `warn`: a part that needs supports it does
not have prints badly, with nothing failed. Stopping on `fail` alone lets such a part through.

`triangles` is `[[[x, y, z], [x, y, z], [x, y, z]], …]` in millimetres, **Z up, the bed at z = 0**: the model is
checked as it will print, so its orientation is part of the design. Any CAD library's output works once
triangulated.

## From JSCAD, with the kit's printer

`triangles(solid)` turns a JSCAD solid (a geom3: what `cuboid`, `union` or `extrudeLinear` gives) into that list,
transforms and all, and takes a list of solids as well. It reads the solid as plain data, so printcheck still needs no
JSCAD of its own. The printer's limits are the kit's rule sets, read as plain values in a few lines (a cad design is
handed them as `v`; the same lines are in the [shapes](https://github.com/JoniBach/rulecad/tree/main/packages/shapes#readme),
[rules](https://github.com/JoniBach/rulecad/tree/main/packages/rules#readme) and
[variables](https://github.com/JoniBach/rulecad/tree/main/packages/variables#readme) READMEs):

```js
import jscad from '@jscad/modeling';
import { check, triangles } from '@rulecad/printcheck';
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
const v = resolve({ uses: ['x1c'] }, { sets: { x1c } }).values;

const block = jscad.primitives.cuboid({ size: [30, 30, 10], center: [0, 0, 5] }); // on the bed, z from 0
const findings = check(triangles(block), v.x1c, { slice: false });
console.log(findings.filter((f) => f.level === 'warn' || f.level === 'fail').length, 'faults');
```

```text
0 faults
```

`v.x1c` is the X1C's rule set as numbers (`bed`, `overhang`, `layer`, `line`, `bridge`, …); `mk4`, `p1s` and
`ender3-v3` are the other printers in the kit. Name each set in `uses` as its file is named and hand it in under that
name.

From TypeScript, the package's types name each of these (`npm run types` compiles this example strictly):

```ts
import { check } from '@rulecad/printcheck';
import type { Face, Printer, Finding } from '@rulecad/printcheck';

const printer: Printer = { bed: [256, 256, 256], overhang: 45, layer: 0.2, line: 0.42 };
const triangles: Face[] = [[[0, 0, 0], [0, 4, 0], [20, 0, 0]]]; // yours: the model's faces
const findings: Finding[] = check(triangles, printer, { slice: false }); // the layers left out, for a quick look
const faults = findings.filter((f) => f.level === 'warn' || f.level === 'fail');
```

What it checks:

- **Fits the bed** (`bed`, mm) and **sits on it**: lowest point at z = 0, with faces flat on the bed. `bed` is one
  number for a printer whose build volume is a cube (`256`), or three, width, depth and height, for one that is not
  (`[250, 210, 220]`; a list of any other length is refused). The part is held against it as it lies, x against the
  width and y against the depth; where it is too big that way and would fit turned a quarter turn on the bed, the
  finding says so.
- **Overhangs** steeper than `overhang` degrees from vertical (with half a degree to spare: a boolean tips a 45°
  chamfer by hundredths of a degree). This measures the sloped faces; flat undersides are left to the checks below,
  and the tick says so ("no sloped overhangs past 45°; flat undersides are checked on their own"). When the part is
  sliced (`layer` given), the layers decide and the faces' figure is a note. Neither overhang check gives a tick when
  a finding after it says part of the print needs support (a ledge, a bridge too wide, an underside or island in
  mid-air): the tick becomes a note (`info`) that says so. The faces' tick becomes a note too when the sliced layers
  lean past the limit. Both say where: the three biggest places, each with its area, a point on the overhang near its
  middle (in the part's own coordinates, as it lies on the bed) and its heights, and how many more there are. The same
  is in the finding's values, `places` (`{ area, at, z }`, `z` the lowest and highest) and `more`, and the finding's `at`
  is the point of the biggest. `islands()` gives every place, as `overhangs`.
- **Inside out**: a mesh whose faces all point inwards (corners running clockwise seen from outside) fails as that,
  before anything else is read from it.
- **Flat undersides above the bed**: each must start on something. Either it rests on a built-in **breakaway support**
  (one `support_gap` below a surface), or it **bridges** no wider than `bridge` mm. Only the part of an underside that
  lies over the support's top, seen from above, rests on it: a 40 mm slab on a 14 mm pad has 13 mm hanging free on
  each side, and that is judged as a ledge or a bridge like any other underside, wherever on the underside it lies (a
  gap between two supports as much as a rim round one). The breakaway tick gives the area covered, the gap drawn and
  the printer's own; supports that lie over each other (two solids not joined into one) hold their footprint once. A
  support drawn nearer than half a `support_gap` under the part gets no tick: no printer leaves a gap that small, so
  the two print joined, and a warning says so with the gap drawn. It is `print.breakaway` for a support that is a part
  of its own or is built into the part, and `print.pieces` for one that is a separate piece of the part's mesh. Join
  the two into one solid if they should be one, or draw the support a full gap away. Under a sloped underside, the gap
  is measured square to the slope, over a support's top that follows it. A solid of the same part that
  touches the underside holds it, and the two are one piece; a support that is a part of its own and touches warns, as
  it would not snip off. Between two parts neither of
  which is a support, it is a note. A rim left bare all round that is nowhere half a print line from the support is
  not spoken of. A support drawn in the same mesh is not joined to what
  it holds, and is not called a loose piece for that (**One piece**, below). The bridge is the widest circle that
  fits in the underside, measured to the edges held up by material below. An underside held by nothing starts in
  mid-air. One held on one side only, further out than a print line, is a **ledge**: nothing bridges it, each line is
  laid past the last in the air, and it droops (slant its underside in at 45° to the wall instead). A point of the
  underside is held on both sides when a straight line through it, no longer than `bridge`, runs from one support to
  another; a support counts for half a print line past its own ends, as a line laid there still lands on it. In the
  corner of two walls, where the lines across run long, a point is held by the two when its distances to them come to
  no more than `bridge` together. It is not when it lies on a free edge longer than `bridge`: a shelf across a square
  corner is a bridge at 3.5 mm along each wall (its free edge is 4.9 mm) and a ledge at 4 mm (5.7 mm). A free edge
  longer than that by less than a print line is let pass within two lines of a wall. A shallow lip held only at its two far ends is
  a ledge. It makes no difference how many pieces the edge of the
  wall is drawn in: a curved ledge over a long wall reads the same from a mesh of a few large triangles or of many
  small ones. A hole in an underside whose edge nothing holds, such as the ring round
  the screw's hole in a counterbore opening on the bed, is a ledge too: no line is laid across the hole, and the line
  round it hangs out from the held edge, so it reaches the ring's width. An underside that is a bridge taken whole,
  its hole filled in (a nut slot's roof with the screw's hole up through it: lines run wall to wall past the hole), is
  still a bridge, as wide as it is; so is a counterbore whose seat is no wider than `bridge`. A seat roofed over by a
  layer printed across it (drilled out afterwards) is a bridge as wide as the seat. A gap in the underside narrower
  than a print line (`line`) is a crack the slicer closes over, not a hole. What lies within a breakaway gap or two layers of the bed, or of a
  surface below it, rests on it. Undersides within a layer of each other are one height; what starts in mid-air
  and what hangs as a ledge is said once per height, with how many and the worst, and where.
  Each underside is taken on its own (the faces at a height joined where they touch), and an edge is held wherever
  it lies along the top edge of a wall below (booleans leave T-junctions; they don't matter). An underside no wider
  than a print line (`line`, 0.42 mm unless given) anywhere is a step of a slope printed in layers, or a sliver the
  slicer lays nothing on, and is not counted. That width is read to within 0.01 mm however the underside is cut into
  triangles, so a ledge half a millimetre wide is reported whether its faces are few and long or many and small.
- **The first layer**: two parts printed in place must stand `print_gap` plus twice `foot` apart on the bed (`foot`
  is how far the first layer spreads each side as it is squashed on: elephant's foot); nearer, they print as one.
  Checked when the printer gives both; lifting one part a layer off the bed takes it out of the check.
- **Islands, as the slicer sees them**: the mesh cut at every layer (`layer`), each layer's regions against the one
  below within the overhang reach; a region with nothing under it is an island the printer would lay on air. Drawn
  on a grid of the print line (`line`), so slivers narrower than a line don't count. The layer just over a breakaway
  support's gap is held by what lies the gap below it, so a part on a support is not also called an island; that
  holds for a support given as a part of its own too (`role: 'support'`, below), though each part is sliced alone.
  Also exported as `islands()`, with each island's pixels for whatever fixes it; it takes the gap as `support_gap`,
  and with none holds each layer by the one below it only.
- **Overhang, as the slicer sees it**: the area of each layer lying out past what the layer below holds (at
  `overhang` degrees and a line), and past what the layers 2, 5 and 20 below allow, so a long lean is held near the
  limit. The line's grace is taken once over two layers, not every layer, so a short steep lean warns too: the flanks
  of a trapezoidal thread drawn to the standard (Tr8x2: 75° over 1.25 mm), a collar leaning 75° over 1.15 mm. It is
  measured on the layers as they are cut, on a grid a quarter of a line wide, and under 2 mm² of it is let pass: a
  lean only just past what a line and two layers allow (75° over less than a millimetre, 60° over less than two, a
  metric thread's flank) still passes, and so can a short one round a small feature. The layer just over a flat
  underside that the checks above judge (a bridge, a ledge, a breakaway support) is left out of it there, and only
  there: bridges in one place hide nothing anywhere else. A step of a slope narrower than a line is not left out: the
  slope is this check's to judge.
- **Closed solid**: every edge is matched by a face on the other side. T-junctions count as closed, and so do hairline
  seams narrower than `HAIRLINE` (0.01 mm), which booleans leave and no printer can resolve. Wider gaps are holes. A
  face whose corners run the wrong way round, matched along its edges by edges running the same way, is said as a face
  turned inside out, with how many, not as holes; it is left out of the overhang and underside checks, where a top
  face turned would read as an underside in the air. Each open edge is measured only against the edges and faces
  near it, so a mesh with many holes or T-junctions (as booleans leave on a large part) is checked in about a second
  for 40,000 triangles, not minutes.
- **One piece**: a loose piece would print as a stray bit or fall over. A cavity inside a part (its surface faces in)
  isn't a piece. Nor is a breakaway support: a piece whose highest face is a flat top that the check above counts as
  holding up another piece of the part. One nearer than half a `support_gap` to what is over it is neither a support nor
  loose: the two print joined, and the warning says that, with the gap drawn. Nor is one a support when more than half
  of its highest face is bare and it is bigger than what lies over it: a pad lies under what it holds, while a part
  with a stray bit drawn one `support_gap` over its top lies mostly beside it, and the bit is called loose. A true pad
  that large is cleared by making it a part of its own with `role: 'support'`. The tick says how many supports there are.
- **Nothing starting in mid-air**: the lowest point of a tip hanging down (an icicle), with nothing below it to print
  on. Its faces point down, and for a millimetre above it the surface stays narrow. The face-by-face overhang check
  misses a tip like this, because each of its faces may slope at 45° or less. A shallow dip in a smoothed underside
  spreads wide, so it doesn't count.

Not checked, so a part can pass with these and still print badly or not at all:

- **Walls thinner than a print line.** A 0.3 mm wall on a 0.42 mm line passes with no finding: the slicer may leave
  it out or lay one weak line. Draw walls at least two lines thick: the kit's designs size theirs from the printer's
  `line` (the starter project's box: `printer.line * 4`).
- **Parts too small to print.** A 0.4 mm cube passes: nothing holds a part to a smallest size, and features under a
  line or two (pins, text, tips) come out as blobs or not at all.
- **Strength.** How the part bears its load, which way its layers lie against it, and whether it is stiff enough
  (`@rulecad/fea` and `@rulecad/topopt` work that out).
- **Fit.** Whether it fits what it goes with (`@rulecad/fit` measures the gap between two parts).
- **The printer's own limits beyond its rule set**: cooling, speed, the material's shrinking and warping, and how the
  slicer orders its lines.

A part off the bed is not among these: a part whose lowest point is above z = 0 fails (`print.off-bed`), whatever
else it gives, so a program that stops on `fail` stops on it.

The layer checks (islands, the first layer, overhang as sliced) are the slow part, seconds on a curved part:
`check(triangles, printer, { slice: false })` leaves them out and says so (`print.unsliced`), for a page that shows
a part at once and slices it off its own thread (the viewer does). A layer drawn the same as the one below (an upright
wall) is not measured again, so a part's height costs little where its section does not change: `islands()` says how
many layers it cut (`layers`) and how many of them it measured (`measured`), and the `print.islands` finding carries
the same two numbers in its values.

Several parts printed together (a keycap with an inlaid legend in another colour): pass
`{ parts: [{ triangles, role }] }`. Then one part resting on another isn't an overhang, and each part must be closed on
its own. A part with `role: 'support'` is printed and then removed.

Also exported: `bounds(triangles)` (`{ lo, hi, size }`), `seams(triangles)`
(`{ gaps, tjunctions, hairlines, flipped }`; `seams(triangles, eps, work)` adds to `work.looked` each edge and face an
open edge was measured against, the work it did), `flipped(triangles)` (the faces turned inside out, by their places),
`meshPieces(triangles)` (`{ pieces, tips }`; its old name, `shape`, works for one more release), `widest(polys, held, under, bridge, line)`
(the bridge measurement, the widest circle's diameter to within 0.01 mm) and `ledges(polys, held, under, bridge, line)`
(how far an underside reaches past its last support). Give these two the printer's `bridge` and `line` and they tell a
hole from a crack as `check()` does.

To run or test one check on its own: `PRINT_CHECKS` (the checks, in the order `check()` runs them), `PART_CHECKS`
(those run on each part printed), `printContext(model, printer, options)` (what the checks read; it refuses a printer
it can't read, as `check()` does) and `notedTicks(findings)` (the last step, which turns a tick another finding
contradicts into a note).

## Run it in a worker

Checking a large model takes seconds (a model of 100,000 triangles takes about six), and a page that checks on its
own thread stops answering meanwhile. `@rulecad/printcheck/worker` runs the same check in a Web Worker:

<!-- no-run: a page's code: Web Workers are a browser's, not Node's -->

```js
import { printcheckWorker } from '@rulecad/printcheck/worker';

const pc = printcheckWorker();
const printer = { bed: 256, overhang: 45, layer: 0.2 };
const findings = await pc.check(faces, printer); // as check(faces, printer) gives them
const quick = await pc.check(triangles, printer, { slice: false }); // a Float32Array from an STL: 9 numbers a triangle
pc.close();
```

`check` takes the faces as a list, as `check()` does, or as a typed array of triangles (x, y, z of each corner, nine
numbers a triangle, as an STL reader gives them); either way they go to the worker as one typed array, handed over
rather than copied corner by corner.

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

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
