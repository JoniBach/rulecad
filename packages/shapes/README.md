# @rulecad/shapes

Helpers for [JSCAD](https://github.com/jscad/OpenJSCAD.org) designs that get printed. JSCAD is a peer dependency: use
the one you already have.

Every helper here takes plain dimensions in mm and holds no screw size of its own. Anything named by a thread (a hole
for an M3 screw, the seat for its head, its nut or its insert) comes from
[`@rulecad/fixings`](https://github.com/JoniBach/rulecad/tree/main/packages/fixings#readme), which reads the thread's
rule set and the printer's and calls this package's `countersinkCut`, `teardropHole`, `nutPocketCut` and
`wallOpening` with the figures. So `fixings.countersink('M3', ...)` and `countersinkCut({ hole, head, ... })` draw the
same cone; the first also says where each size came from. Shapes never imports fixings, so the two have no cycle.

The names that fixings and frames also use for another thing end in what they draw here (#490): `countersinkCut`,
`nutPocketCut` and `nutTrapCut` (fixings' `countersink`, `nutPocket` and `nutTrap` take a thread by name),
`beltComb` (frames' `beltClamp` draws a clamp from its model), `rectOutline` (frames' `outline` is a profile's section)
and `planSize` (flexures' `size` is its sizers). The old names (`countersink`, `nutPocket`, `nutTrap`, `beltClamp`,
`outline`, `size`) are the same functions and work for one more release.

```js
import jscad from '@jscad/modeling';
import { text, anchor, cut } from '@rulecad/shapes';

const line = 0.42;                                                           // your printer's line width
const legend = text({ text: 'Esc', height: 3.5, stroke: line * 2 });         // a 2D outline
const [x, y] = anchor({ width: 18, depth: 18 }, [8, 4], 'tl');               // where it goes on an 18 mm face
const inlay = jscad.transforms.translate([x, y, 0], jscad.extrusions.extrudeLinear({ height: 0.6 }, legend));
const body = jscad.primitives.cuboid({ size: [18, 18, 8], center: [0, 0, -3.4] }); // a block, its top face at z 0.6
const cap = cut(body, inlay);                                                // only the faces near the legend are cut
```

- `text({ text, height, stroke, segments })` uses JSCAD's single-line font, scaled so a capital's lines are `height`
  apart from the centre of one stroke to the centre of the other. Every line is thickened to `stroke` wide, so make it
  whole print lines: a capital stands `height` plus one `stroke` on the part (3.5 mm with a 0.84 mm stroke stands
  4.34 mm). `text` may be a number, which is written as its figures. Punctuation keeps its size, and the arrows
  the font lacks (↑ ↓ ← →) are drawn in the same stroke.
- `anchor({ width, depth }, [w, d], at)` places something `w` × `d` on a face at one of nine anchors: `tl tc tr / ml
  mc mr / bl bc br`. The face is centred on 0, with y to the back.
- `cut(a, b, margin)` is `subtract(a, b)`, but only the faces near `b` are cut. JSCAD's subtract splits every face of
  `a` along `b`'s planes, however far away, and those splits can leave hairline gaps that slicers dislike.
- `planSize(geom)` gives an outline's or a solid's size in plan, `[width, depth]`.

## Enclosures

The pieces cases are made of, drawn one way everywhere, so a family of parts looks like one system. Footprints are in
x and y, centred on 0, z up from the bed; every slope is 45 degrees, so they print without supports as drawn.

```js
import jscad from '@jscad/modeling';
import { shell, lid, dovetail, gabled } from '@rulecad/shapes';

const box = shell({ width: 72, height: 72, depth: 17, round: 6, wall: 2.1, floor: 1.6, bottom: 0.4 }); // open at the top
const front = lid({ width: 72, height: 72, round: 6, thick: 2.4, edge: 2, wall: 2.1, fit: 0.2, lip: 2, ring: 1.26 }); // printed face down
const rail = jscad.extrusions.extrudeLinear({ height: 17 }, dovetail({ base: 6, height: 1.6 })); // and its slot: dovetail({ ..., gap: 0.4 })
const window = gabled([-1, 1], [-1, 4], [10, 13]);                                     // an opening in an upright wall
```

- `rectOutline(w, h, { round, bevel })`: a rectangle with rounded or cut corners (2D).
- `slab({ width, height, depth, round, bevel, bottom, top })`: a block on that outline, its lower and upper edges
  sloped in by `bottom` (against elephant's foot) and `top` (a bevelled front edge).
- `shell({ ...slab, wall, floor })`: a slab hollowed from `floor` up, open at the top.
- `lid({ width, height, round, bevel, thick, edge, wall, fit, lip, ring })`: a lid printed face down, its front edge
  sloped by `edge`, with a lip `ring` wide that drops `lip` deep inside a shell's walls, `fit` away. Place it turned
  over (an assembly item's `"rotate": [180, 0, 0]`).
- `dovetail({ base, height, gap })`: a rail's profile rising from y = 0, flanks at 45 degrees; with `gap`, the slot
  that takes it. The slot's sloping flanks stand `gap` clear of the rail's, measured square to the flank (so the slot
  is `gap` × 1.41 wider each side across), and its top `gap` above the rail's. Give your printer's sliding fit as
  `gap`.
- `gabled([x0, x1], [y0, y1], [z0, z1], axis)`: a box with a 45 degree gabled roof, for openings in upright walls.
- `diamond(size, axis, length)`: a square hole turned 45 degrees, for small holes in upright walls.
- `vents({ count, width, pitch, length, depth })`: slots side by side along x.

Every helper here refuses a size that is missing, 0 or less where it must be a length, or at odds with another (a wall
too thick for its box, a shell's slope that would cut through its wall, a range given high end first, a countersink head
narrower than its hole, a crush rib standing further out than its radius), naming the helper and the size, before it
draws anything.

## Seats for bought parts

The printed side of a bearing or a shaft. Each one prints without supports in the orientation it is drawn for, and takes
its sizes from rules: the bearing's from its rule set, the fit from the printer's (`hole_comp`, `fit`, `press`, `slip`).
Going up from the bed (`into: '+z'`), every bore ends in a 45° cone, never a flat roof: a blind seat's, a plain
bearing's or a pulley's bore, and a linear bearing's rod hole. One that goes through (`through: true`) runs out of the
far face, `thickness` from the face it starts at (`bearingSeat` and `lm8uuPocket`; a plain bore's `length` is its
thickness), and past it still ends in a cone, so a part thicker than that there gets no roof to bridge.

The sizes come from the kit's rule sets, read as plain values (see [The kit's rule sets as plain
values](#the-kits-rule-sets-as-plain-values) below; a cad design is handed them as `v`):

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import bearing608 from '@rulecad/rules/bearing-608.json' with { type: 'json' };
import { bearingSeat, plainBearing, shaftShoulder, clipGroove } from '@rulecad/shapes';
const v = resolve({ uses: ['x1c', 'bearing-608'] }, { sets: { x1c, 'bearing-608': bearing608 } }).values;

const seat = bearingSeat(v['bearing-608'], { fit: 'press', printer: v.x1c, at: [0, 0, 12], into: '-z', through: true, thickness: 12 })
console.log(seat.seat.pocket)                        // 22.05: the diameter as drawn; clearance -0.05 once printed
plainBearing(8, { length: 10, printer: v.x1c, at: [0, 0, 10], into: '-z', through: true })    // a bore to subtract
plainBearing(8, { length: 10, wall: 2, printer: v.x1c })                                      // a bush, standing up, to add
shaftShoulder(8, { shoulder: 12, height: 3, at: [0, 0, 20] })                                 // a collar: flat top, 45 degree underside
clipGroove(8, { width: 1, depth: 0.5, at: [0, 0, 30] })                                       // a groove: flat lower face, sloped top
```

```text
22.05
```

| Figure | How it is worked out |
|---|---|
| Pocket, as drawn | outer + `hole_comp` - `press` (or + `slip`, or + a clearance you give, in mm across) |
| Ledge (`lip`) | a quarter of the races' radial depth by default, so it carries the outer race only; at most half |
| Shaft bore, as drawn | shaft + 2 × the fit each side + `hole_comp` (`shaftBore`): `slide` 0.05 mm (measured), `press` -0.02 mm (estimate), `run` the printer's `fit`, or a gap in mm |
| Plain bore, as drawn | a shaft bore at `run` by default: the printer's `fit` each side |

Every bore for a bought shaft reads its fit from one place, `shaftBore` and its table `SHAFT_FITS`: `plainBearing`,
`pulleyBore` and the motor's bore in `@rulecad/motors`. So a new measurement of the slide fit moves them all at once.
The slide fit was measured on the fit bar's D-bores (examples/bench/projects/benchmarks/MEASURE.md row 3, PLA on the
X1C, 2026-11-10): a 5 mm shaft slides comfortably in a bore drawn 5.2 mm, is tight in 5.1 mm and will not go in 5.0 mm.

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import { shaftBore, pulleyBore, plainBearing } from '@rulecad/shapes';
const v = resolve({ uses: ['x1c'] }, { sets: { x1c } }).values;

shaftBore(5, { printer: v.x1c })                        // { diameter: 5.2, each: 0.05, kind: 'measured', ... }: a hub that slides on
shaftBore(5, { fit: 'press', across: 4.5, printer: v.x1c })    // 5.06 across, 4.56 across a D flat
pulleyBore({ bore: 5 }, { length: 12, printer: v.x1c })          // 5.2: a pulley's grub screw bears on the shaft
plainBearing(8, { length: 10, printer: v.x1c })                  // 8.5: a bore that turns on its shaft, at run
```

`lm8uuPocket`, `nutTrapCut`, `pulleyBore` and `beltComb` are the same idea for a linear bearing, a lead-screw nut's
flange and body, a pulley on its shaft and a GT2 belt's grip. Of these only `nutTrapCut` has screws, the ones that hold
the nut's flange. Their hole is a plain figure too: `hole`, the hole as drawn, from fixings (whose diameter already
has the printer's `hole_comp` in it), or else the nut's own `hole_diameter` (`mount_hole_diameter` in its rule set)
plus `hole_comp`. Given neither, `nutTrapCut` refuses: there is no default screw.

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import t8 from '@rulecad/rules/t8-nut.json' with { type: 'json' };
import { holeModel, load } from '@rulecad/fixings';
import { nutTrapCut } from '@rulecad/shapes';
await load(['m3']); // (fixings loads a thread's rule set when asked)
const v = resolve({ uses: ['x1c', 't8-nut'] }, { sets: { x1c, 't8-nut': t8 } }).values;

const screws = holeModel('M3', { printer: v.x1c })                                    // an M3 clearance hole, as drawn
nutTrapCut(v['t8-nut'], { hole: screws.diameter, printer: v.x1c, at: [0, 0, 20] })  // or leave hole out: the nut's own 3.5 mm
```

The screws stay out of this package on purpose. Shapes cannot read a thread's rule set without depending on fixings,
and fixings already depends on shapes, so a seat takes the screw's figure and the design passes it from fixings.

`press` and `slip` are estimates until they are measured with the seats coupon in the bench project: print it once per
filament, press a bearing into each pocket, and write the one that holds without cracking into the printer's rules.

## Print-aware features

Holes, pockets and ribs drawn so they print without supports with the part lying as drawn (z up from the bed).
Each starts at a point on a face (`at`) and goes into the material (`into`: `'+x'`, `'-x'`, `'+y'`, `'-y'`, `'+z'` up
from the bed, `'-z'` down from a top). Sizes come from your rules; nothing is built in. For a screw by its thread,
call the same seats through fixings (`fixings.countersink('M3', { length: 16, at, into })`, `fixings.nutPocket('M3', ...)`,
`fixings.hole('M3', { into: '+x', depth: 20 })`): they read the thread's figures and the printer's, and draw with
these. The calls below are for sizes you have in hand.

```js
import { countersinkCut, teardropHole, nutPocketCut, crushRibs, wallOpening } from '@rulecad/shapes'

const hole = 3.5, head = 6.9, flats = 5.7, height = 2.6, wall = 2, bridge = 5 // your sizes as drawn, in mm
const [x, y, z] = [10, 5, 8]                                                     // where each goes on the part

countersinkCut({ hole, head, length: 16, at: [x, y, 0], into: '+z' })      // flat head flush with the face
teardropHole({ d: hole, length: 20, at: [-10, 0, 5], into: '+x' })         // across a part: a 45° pointed roof
nutPocketCut({ flats, height, hole, at: [x, y, 0], into: '+z' })
nutPocketCut({ flats, height, hole, at: [-10, 0, 5], into: '+x', bridge: 4 }) // on its side
crushRibs({ at: [[-9.4, 5], [9.4, 5]], into: [[1, 0], [-1, 0]], z: [3, 5], radius: 0.84, protrude: 0.5 }) // to add
wallOpening({ width: 12.75, height: 6.9, depth: wall, at: [x, 0, z], into: '-y', bridge }) // the printer's bridge
```

- A countersink from the side (`into` ±x or ±y) is a teardrop: its round parts get a 45° ridge on top.
- A nut pocket going up from the bed gets a 45° hexagonal roof to the hole; across a part, a flat top as long as the
  hexagon's side, and given `bridge`, a longer one rises at 45° from each end to a flat that wide (`@rulecad/fixings`
  gives 0.8 of the printer's bridge, for a margin).
- A wall opening is centred on `at`: `at` is the middle of the opening's square part on the face it enters by, so the
  opening runs `height / 2` below `at` and `height / 2` above it. Wider than the printer's `bridge`, its roof then rises
  at 45° each side to a flat that wide, a further `(width - bridge) / 2` above. The opening above, 12.75 wide and 6.9
  tall with a 5 mm bridge, reaches from 3.45 below `at` to 3.45 + 3.875 = 7.325 above it. Put `at` on the centre of
  what passes through (a plug's), never on the opening's bottom edge: there it sits 3.45 mm low.
- A crush rib's centre sits `radius - protrude` behind the wall, so `protrude` is at most `radius`: further out, the
  rib would float clear of the wall. `z` runs low to high. A countersink's head is wider than its hole, and a nut
  pocket's hole narrower than its flats; anything else is refused by name.
- Cutters start a little outside the face they enter by, so no faces lie on each other.
- Every solid here is closed: each edge of each face has exactly one edge running back along it, so Manifold reads it
  and slicers need not repair it. A cutter with steps (a countersink, a bearing's seat, an LM8UU's pocket) is one
  outline, turned about its axis or with a teardrop section along it, not a union of overlapping pieces.

## Cable plugs: checking a port

A port is only right if the cable's plug goes through it, so check it by fitting the plug. `plug(set, { at, into })`
draws a cable's plug pushed home in its socket, as a reference solid (never printed), from a connector's rule set in
`@rulecad/rules`: `usb-c`, `usb-a`, `micro-usb` or `barrel-jack-5-5`. `at` is the centre of the socket's mouth and
`into` the way the plug goes in: its metal shell runs on into the socket and its overmould (the moulded grip, at the
largest size the connector's rules allow) back out of the mouth, `length` long (the set's `overmould_length` unless
given): make it reach out past the wall's outside face, so the fit tests the whole port. `overmould_length` is an
estimate, so `cad check` warns that the design rests on it until you measure your cable or give `length` yourself, as
the example below does. A flat plug lies flat whichever way it goes in. The overmould's front face is drawn at the
mouth, a little deeper than a real plug goes, so a recessed port passes only with room to spare.

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import usbc from '@rulecad/rules/usb-c.json' with { type: 'json' };
import { wallOpening, plug } from '@rulecad/shapes';
const v = resolve({ uses: ['x1c', 'usb-c'] }, { sets: { x1c, 'usb-c': usbc } }).values;

// a USB-C port in a 2 mm wall, centred on the socket's mouth, the overmould and the printer's fit each side
const c = v['usb-c'], wall = 2, [x, z] = [0, 6], at = [x, 0, z]
wallOpening({ width: c.overmould_width + 2 * v.x1c.fit, height: c.overmould_height + 2 * v.x1c.fit, depth: wall, at, into: '+y', bridge: v.x1c.bridge })
plug(c, { at: [x, wall, z], into: '+y', length: 20 }) // in a reference object, fitted against the case with min the printer's fit
```

The example enclosure `usb-box` (examples/bench, project enclosures) does this: its assembly fits the plug through the
box's port, so `cad check` fails a port placed wrong. The USB-C figures are the USB-IF's; the others are community
figures or estimates until measured, so measure your own cables.

## Booleans: JSCAD or Manifold

`ops(engine)` gives `union`, `subtract` and `intersect` behind one interface. Designs get it as `v.ops`, so they say
what they mean and the workspace picks the engine: JSCAD's own (the default, exactly as before) or
[Manifold](https://github.com/elalish/manifold) (much faster, always watertight), with `"engine": "manifold"` in an
object's JSON, the same in the workspace's cad.config.json for every design that names none (a new workspace has it),
or `CAD_ENGINE=manifold` for one run. Manifold needs manifold-3d, version 4, in the workspace:
`npm install manifold-3d@4` (a new workspace lists it).

```js
export function main (v) {
  return v.ops.subtract(body, holes, pockets) // arrays are fine, as with JSCAD
}
```

Outside a design, call `ops` yourself. It returns a Promise (Manifold's engine loads before it can work), so `await` it:

```js
import jscad from '@jscad/modeling';
import { ops } from '@rulecad/shapes';

const { subtract } = await ops();                    // JSCAD's engine; await ops('manifold') for Manifold's
const plate = subtract(jscad.primitives.cuboid({ size: [30, 20, 4] }), jscad.primitives.cylinder({ radius: 2, height: 10 }));
```

With Manifold, `gap(a, b, within)` gives the least distance between two solids' surfaces (Manifold's `minGap`), in
mm: 0 where they touch or cross, `within` where nothing is nearer than that. cad checks parts printed in place with it.
JSCAD has no distance query, so `gap` on the JSCAD engine refuses by name.

A shape Manifold can't read as a closed solid falls back to JSCAD for that operation (`stats.fallbacks` counts them).

JSCAD's own booleans leave seams: where a face of one piece meets another part way along its edge (a T-junction),
the solid looks whole, but that edge has nothing on its other side. Manifold refuses such a solid, printcheck can see
holes or points in mid-air that are not there, and slicers repair it. `seal(solid)` joins them: corners within a
hundred-thousandth of a mm become one (up to 30 times that, where it is needed), slivers thinner than that go, and a
corner lying on another face's edge is put into that edge. A solid with no seams comes back as it was. Every solid
this package draws is closed already; `seal` is for a design's own JSCAD unions and cuts.

```js
import jscad from '@jscad/modeling';
import { seal } from '@rulecad/shapes'

const body = jscad.primitives.cuboid({ size: [30, 20, 6] })
const holes = [-8, 8].map((x) => jscad.primitives.cylinder({ radius: 1.7, height: 10, center: [x, 0, 0] }))
const case_ = seal(jscad.booleans.subtract(body, holes)) // a closed solid, for Manifold or a slicer
```

## The kit's rule sets as plain values

A cad design is handed the rule sets it names as `v` (`v.x1c.line`, `v['bearing-608'].outer_diameter`). Anywhere
else, four lines give you the same plain values: import each set's file from `@rulecad/rules`, and resolve them with
`@rulecad/variables`, which works out every expression in them and checks their units.

```js
import { resolve } from '@rulecad/variables';
import x1c from '@rulecad/rules/x1c.json' with { type: 'json' };
import bearing608 from '@rulecad/rules/bearing-608.json' with { type: 'json' };
const v = resolve({ uses: ['x1c', 'bearing-608'] }, { sets: { x1c, 'bearing-608': bearing608 } }).values;

console.log(v.x1c.line, v['bearing-608'].outer_diameter); // the printer's line width and the bearing's outside, mm
```

```text
0.42 22
```

Name each set in `uses` as its file is named (`bearing-608` for `bearing-608.json`), and hand it in under that name.
`npx cad rules list` lists every set in the kit; the [rules README](https://github.com/JoniBach/rulecad/tree/main/packages/rules#readme)
lists them too, with what each holds.

## Refusals

Every refusal is an `Error` whose message says, in words, what is wrong and what to give instead. For a program it
carries a `code`, the `field` refused and the value it `got`. Branch on `code` and `field`, never on the words, which
may change between releases.

```js
import { shell } from '@rulecad/shapes';

for (const wall of ['2', 11])
  try {
    shell({ width: 20, height: 20, depth: 10, floor: 1, wall });
  } catch (e) {
    console.log(e.code, e.field, e.got);
  }
```

```text
shapes.input wall 2
shapes.fit wall 11
```

`shapes.input` is one thing given wrong: a size missing, below 0 or not a number, or a name that is not one.
`shapes.fit` is sound sizes that do not go together, as walls that leave no room. `engine.missing` and `engine.gap` are
about the boolean engine (`engine.missing` names no field). `codes`, from `@rulecad/shapes/codes`, lists them all with
what to do about each.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
