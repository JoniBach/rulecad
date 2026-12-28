# Your own part

The next step after [the tutorial](https://github.com/JoniBach/rulecad/blob/main/packages/cad/TUTORIAL.md): a part of your own from the first line, with the
things most parts need. It is a peg holder that screws to a wall and holds a wooden dowel to hang things on: a plate
with round corners and a chamfered edge, two holes for countersunk screws, and a socket sized from the dowel it holds,
checked against that dowel. Every file and command here is run by the tests as written
(`packages/cad/test/own-part-guide.test.mjs`), in a workspace `npm create rulecad` makes.

Start in that workspace, as the tutorial left it or a new one:

```sh
npm create rulecad my-designs
cd my-designs
```

## 1. Draw what it fits first

A part is right when it fits the thing it is for, so draw that thing first. The dowel is bought, not printed: a
**reference** object, drawn and checked against but never exported. Its diameter is measured, and says so.

```sh
npx cad new home/dowel
```

```json projects/home/objects/dowel.json
{
  "$schema": "https://jonibach.github.io/rulecad/schemas/object.schema.json",
  "name": "dowel",
  "title": "10 mm dowel",
  "version": "0.1.0",
  "role": "reference",
  "variables": {
    "diameter": { "value": 10, "unit": "mm", "rule": "A hardwood dowel, measured with calipers", "kind": "measured" },
    "length": { "value": 80, "unit": "mm", "rule": "As far as the peg is meant to stand out" },
    "sides": { "value": 48, "rule": "Sides drawn round the dowel" }
  }
}
```

```js projects/home/objects/dowel.js
// A wooden dowel standing up from the bed: something the peg holder fits, not something to print.
import jscad from '@jscad/modeling'

export function main (v) {
  return jscad.primitives.cylinder({ radius: v.diameter / 2, height: v.length, center: [0, 0, v.length / 2], segments: v.sides })
}
```

## 2. A plate with round corners and a chamfer

```sh
npx cad new home/peg
```

The plate lies on the bed as it prints, its back down. Its thickness is whole layers of the printer the project
prints on (`printer.layer`), and the chamfer along its bottom edge is three layers: the first layers spread a little
as they are squashed onto the bed (elephant's foot), and a chamfer there keeps the edge straight.

```json projects/home/objects/peg.json
{
  "$schema": "https://jonibach.github.io/rulecad/schemas/object.schema.json",
  "name": "peg",
  "title": "Peg holder",
  "version": "0.1.0",
  "uses": ["printer", "home/dowel"],
  "material": "PETG",
  "orientation": "Back flat on the bed, the socket standing up: no supports, and the layers run across the post.",
  "variables": {
    "length": { "value": 60, "unit": "mm", "rule": "Room for a screw either side of the post", "label": "Length", "show": true, "tweak": { "min": 50, "max": 90 } },
    "width": { "value": 24, "unit": "mm", "rule": "As wide as the post, and a little more", "label": "Width", "show": true },
    "thick": { "value": "printer.layer * 25", "unit": "mm", "rule": "Twenty-five layers: stiff against the peg's lever" },
    "corner": { "value": 6, "unit": "mm", "rule": "Round corners: nothing to snag, and no sharp corner to lift off the bed" },
    "chamfer": { "value": "printer.layer * 3", "unit": "mm", "rule": "Three layers sloped in at the bottom edge, against elephant's foot" }
  }
}
```

`"material": "PETG"` is what this part is made of. A part that names its own material is judged, weighed and listed in
that one; a part that names none is in the project's (`project.json`).

`"uses": ["home/dowel"]` lets the holder read the dowel's numbers as `dowel.diameter`: step 4 sizes the socket from it.

`v.shapes.slab` draws a block on a rectangle with `round` corners, its bottom edge sloped in by `bottom` at 45° (and
its top edge by `top`, where you want one). A slope of 45° prints without support on most printers: the check says
so if it doesn't on yours.

```js projects/home/objects/peg.js
// A peg holder, step 2: the back plate, lying on the bed as it prints.
export function main (v) {
  return v.shapes.slab({ width: v.length, height: v.width, depth: v.thick, round: v.corner, bottom: v.chamfer })
}
```

```sh
npx cad check home/peg
```

## 3. Holes for its screws

A hole for a screw comes from `v.fixings`, named by its thread, never typed in as a number. A countersunk M4 screw
holds the plate to the wall, its head flush with the plate's face. Add the variable that says where each goes, with
the command that adds one to the file:

```sh
npx cad set home/peg --new "screw_x=length / 2 - corner * 2" --unit mm --rule "Each screw two corner radii in from its end, clear of the round corner"
```

`v.fixings.countersink('M4', ...)` cuts the cone for the head and the screw's clearance hole below it, going down
(`into: '-z'`) from the point `at` on the plate's top face. Other seats work the same way: `hole` (with `kind`:
`clearance`, `pilot`, `tap`, `insert`), `counterbore`, `nutPocket`, `nutTrap` and `insertBoss`.

```js projects/home/objects/peg.js
// A peg holder, step 3: the back plate and its two countersunk screw holes.
export function main (v) {
  const plate = v.shapes.slab({ width: v.length, height: v.width, depth: v.thick, round: v.corner, bottom: v.chamfer })
  const screws = [-v.screw_x, v.screw_x].map((x) => v.fixings.countersink('M4', { length: v.thick * 2, at: [x, 0, v.thick], into: '-z' }))
  return v.ops.subtract(plate, ...screws)
}
```

```sh
npx cad check home/peg
```

The check says what each hole was drawn to and the rule behind it: the head's diameter from the `m4` rule set, and
the clearance hole with the printer's `hole_comp` added, since a printed hole comes out a little small.

## 4. A socket sized from the dowel

The post stands up from the plate, and the socket runs through both. The socket's size is the dowel's, plus the
printer's sliding fit each side and what a printed hole loses: change the dowel and the socket follows.

```sh
npx cad set home/peg --new "bore=dowel.diameter + printer.fit * 2 + printer.hole_comp" --unit mm --rule "The dowel, the printer's sliding fit each side, and what a printed hole loses"
npx cad set home/peg --new "wall=printer.line * 9" --unit mm --rule "Nine print lines round the socket"
npx cad set home/peg --new "post=bore + wall * 2" --unit mm --rule "The socket and its wall" --label Post
npx cad set home/peg --new "post_h=dowel.diameter * 2.5" --unit mm --rule "Two and a half times the dowel's size deep, so it can't tip in the socket"
npx cad why home/peg.bore
```

`cad why` follows the socket's size down to the dowel's measured diameter and the printer's rules.

```js projects/home/objects/peg.js
// A peg holder: a back plate screwed to the wall, and a post with a socket for a dowel. It lies on its back to print.
import jscad from '@jscad/modeling'
const { cylinder } = jscad.primitives

export function main (v) {
  const plate = v.shapes.slab({ width: v.length, height: v.width, depth: v.thick, round: v.corner, bottom: v.chamfer })
  const post = cylinder({ radius: v.post / 2, height: v.post_h, center: [0, 0, v.thick + v.post_h / 2] })
  const tall = v.thick + v.post_h
  const socket = cylinder({ radius: v.bore / 2, height: tall * 2, center: [0, 0, tall / 2] })
  const screws = [-v.screw_x, v.screw_x].map((x) => v.fixings.countersink('M4', { length: v.thick * 2, at: [x, 0, v.thick], into: '-z' }))
  return v.ops.subtract(v.ops.union(plate, post), socket, ...screws)
}
```

```sh
npx cad check home/peg
npx cad preview home/peg
```

Look at the preview (in `.preview/`) before you print, from below too.

## 5. Check it against the dowel

An assembly places the two together, the dowel standing in the socket from the wall side, and a fit says how loose
it may be: from the printer's sliding fit to half a millimetre.

```json projects/home/assemblies/peg-on-dowel.json
{
  "title": "Peg holder on its dowel",
  "kind": "fit",
  "uses": ["printer"],
  "items": [
    { "id": "holder", "object": "peg" },
    { "id": "dowel", "object": "dowel" }
  ]
}
```

```sh
npx cad add fit home/peg-on-dowel --a holder.body --b dowel.body --min printer.fit --max 0.5 --note "The dowel in its socket"
npx cad check home/peg-on-dowel
```

```
Peg holder on its dowel (fit: peg 0.1.0, dowel 0.1.0)
  ✓ files match their schemas
  ✓ no parts overlap (2 object instances)
  ✓ The dowel in its socket: closest gap 0.227 mm
```

The gap is a little under the 0.25 mm the numbers give, as the round socket and dowel are drawn with flat sides.
Measure a thicker dowel into `dowel.json` and the socket grows with it; draw the socket from a typed number instead
and the fit fails, with the gap it found.

## 6. Make it yours

```sh
npx cad check home/peg-on-dowel --set holder.length=80
npx cad export home/peg
```

`--set` tries a value inside its `tweak` range for one run; `cad set home/peg length=80` keeps it. `export` writes
the 3MF for your slicer in `exports/`.

## Where next

- Screws that hold printed parts to each other, chosen and counted by the check:
  [Screws, pins and magnets](../cad/fasten/).
- Fit ranges, press fits and parts placed in a grid: [Fits and placing](../cad/fits/).
- Parts that move: [Joints and poses](../cad/joints-and-poses/).
- [The worked examples](https://github.com/JoniBach/rulecad/blob/main/packages/cad/EXAMPLES.md), and [the `cad` reference](../cad/),
  which lists every command.
