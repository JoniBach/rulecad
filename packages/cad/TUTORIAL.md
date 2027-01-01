# Your first parts with cad

A walk from an empty folder to a part of your own, checked against the thing it fits. It takes about twenty minutes
and needs Node 22.13 or later. Every file and command here is run by the tests as written, so what you type is what works.

![Where it ends: a wall hook of your own, checked against the screw that holds it up](https://raw.githubusercontent.com/JoniBach/rulecad/main/docs/gallery/tutorial-hook-on-screw.png)

The words used:

- **Workspace**: the folder your designs live in.
- **Project**: a group of designs that belong together (`home`).
- **Object**: one design: a `.json` of its variables and a `.js` that draws its shape.
- **Rule set**: facts shared by designs, each with its source: a printer's limits (`x1c`), a screw's sizes (`m4`). A
  design names the printer it prints on as `printer`, whichever that is.
- **Assembly**: objects placed together, to check how they fit.

## 1. Start a workspace

```sh
npm create rulecad my-designs
cd my-designs
npx cad check home/soap-tray
```

The workspace comes with two designs: a soap tray, and a box with its lid screwed on (`home/lidded-box`, an assembly
of the objects `box` and `lid`; its README says more). `check` builds the soap tray and tests it for printing:

```
copied the x1c rule set into rules/x1c.json: yours to keep and edit
Soap tray 0.1.0
  ✓ files match their schemas
  · 4 of 10 variables are bare numbers, not worked out from a rule set or another variable: a figure two designs share belongs in a rule set (rules/<set>.json), with its kind and source
  ✓ every measurement is a variable
  ✓ 110 × 75 × 12 mm, fits the bed
  ✓ 6955.8 mm² flat on the bed
  ✓ no sloped overhangs past 45°; flat undersides are checked on their own
  ✓ one piece
  ✓ nothing starts in mid-air
  ✓ on the first layer, nothing printed in place stands within 0.6 mm of another part (the first layer spreads 0.15 mm each side)
  ✓ every layer lies within 45° and a line of the one below (sliced at 0.2 mm; flat undersides are checked on their own)
  ✓ no islands in 60 layers of 0.2 mm
  ✓ closed solid
  orientation: Flat side down on the bed. Walls are straight up, so it prints without supports.
  11 pass, 1 note
```

The line that starts with `·` is a note: something to know, not a fault. This one counts the sizes typed in as plain
numbers, here 4 of the tray's 10 variables, and every design's check has one like it. There is nothing to do about it
yet: a size that only one design uses is fine as a number. Section 2 shows where the others come from.

The last line is the tally: how many checks passed, and how many notes, warnings and failures there were where there
are any. A long check (an assembly's) says its warnings and failures again just above it, and `--fails` prints only
those and the tally. The first check also copies the printer's rule set into `rules/x1c.json`, as its first line says. It is yours now:
when you measure your own printer, correct the values there and every design follows.

The workspace prints on a Bambu Lab X1C: `cad.config.json` says `"printer": "x1c"`. The kit also has the Bambu Lab
P1S (`p1s`), the Original Prusa MK4 (`mk4`) and the Creality Ender-3 V3 (`ender3-v3`): name yours there instead, or
for one project only with `npx cad set home printer=mk4`. For any other printer, `npx cad rules draft printer <name>`
writes a set to edit; the guide "Your printer" on the docs site
(https://jonibach.github.io/rulecad/docs/your-printer/) takes you through it.

## 2. See where a number comes from

Open `projects/home/objects/soap-tray.json`. Each variable has a value and a `rule` saying why. A value can be a
number, or arithmetic over other names:

```json
"wall": { "value": "printer.line * 4", "unit": "mm", "rule": "Four print lines: stiff, and no gaps between lines" }
```

`printer.line` is the line width of the printer the project prints on, from its rule set (`uses: ["printer"]` at
the top of the file says the design reads it). Ask what any value rests on:

```sh
npx cad why home/soap-tray.wall
npx cad rules home/soap-tray
```

`why` follows one value down to the rules and their sources; `rules` lists every variable of the design and each
rule it reads, and says how many more the printer's set has (`--all` lists those too).

## 3. Change it

Variables with a `tweak` range can be changed for one run, without touching the file, or for good:

```sh
npx cad check home/soap-tray --set length=140
npx cad set home/soap-tray length=120
```

`set` edits the `.json` and keeps the rest of the file as it was. It refuses a change that would leave the design
broken.

## 4. A part of your own

A wall hook: a back plate with a hole for an M4 screw, and an arm.

```sh
npx cad new home/hook
```

That makes `projects/home/objects/hook.json` and `hook.js` from a template. Replace the `.json` with the hook's
variables. The screw's hole comes from the shape below, which asks `v.fixings` for it by the screw's thread:

```json projects/home/objects/hook.json
{
  "$schema": "https://jonibach.github.io/rulecad/schemas/object.schema.json",
  "name": "hook",
  "title": "Wall hook",
  "version": "0.1.0",
  "uses": ["printer"],
  "material": "PETG",
  "orientation": "On its side, so the layers run along the arm and it can't snap off across them.",
  "variables": {
    "width": { "value": 20, "unit": "mm", "rule": "Wide enough for a coat's loop", "label": "Width", "show": true, "tweak": { "min": 10, "max": 60 } },
    "plate": { "value": 50, "unit": "mm", "rule": "The back plate: room for a screw above the arm", "label": "Plate", "show": true },
    "reach": { "value": 30, "unit": "mm", "rule": "How far the arm stands out from the wall", "label": "Reach", "show": true, "tweak": { "min": 15, "max": 60 } },
    "thick": { "value": "printer.line * 10", "unit": "mm", "rule": "Ten print lines: stiff enough for a coat" },
    "screw_x": { "value": "plate / 4", "unit": "mm", "rule": "The screw halfway from the plate's middle to its free end, clear of the arm" }
  }
}
```

Then the shape. `main(v)` gets the variables as `v`, with the rule sets (`v.printer.line`), print-aware shapes
(`v.shapes`), screws, nuts and inserts (`v.fixings`) and booleans (`v.ops`). Z is up and the bed is z = 0: draw the
part the way it will print.

`v.fixings.hole('M4', ...)` is a clearance hole for an M4 screw, sized from the `m4` rule set: 4.5 mm, the normal
clearance ISO 273 gives, plus the printer's `printer.hole_comp` (0.1 mm on the X1C), since a printed hole comes out small. Lying on
its side, it is drawn as a teardrop, so its roof needs no support. The check says what it was drawn to.
Where the hole goes along the plate is a variable too, `screw_x`, with its rule: a quarter of the plate written as
`v.plate / 4` in the `.js` would be a number the check refuses (section 5), and `v.plate / 2 / 2` would only hide it.

```js projects/home/objects/hook.js
// A wall hook: a back plate with a hole for an M4 screw, and an arm. It lies on its side to print (z is its width).
import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives

export function main (v) {
  const plate = cuboid({ size: [v.plate, v.thick, v.width], center: [0, v.thick / 2, v.width / 2] })
  const arm = cuboid({ size: [v.thick, v.reach, v.width], center: [(v.thick - v.plate) / 2, v.thick + v.reach / 2, v.width / 2] })
  // the screw's hole across the part as it prints, from the plate's face out through its back: v.fixings sizes it
  // from the thread's rule set and draws it as a teardrop, so its roof needs no support
  const screw = v.fixings.hole('M4', { depth: v.thick, at: [v.screw_x, v.thick, v.width / 2], into: '-y' })
  return v.ops.subtract(v.ops.union(plate, arm), screw)
}
```

```sh
npx cad check home/hook
npx cad preview home/hook
npx cad export home/hook
```

`preview` draws six views as a picture in `.preview/` (it needs Chrome or Chromium). Look at it before you print.
`export` writes a 3MF for your slicer in `exports/`, the part standing in the middle of the bed and its material
named. Any slicer opens it; Bambu Studio also puts each part on its filament. For PrusaSlicer, Cura or another slicer
that you would rather give an STL, `npx cad export home/hook --stl` writes one in `exports/` instead.

## 5. When something is wrong

The check names mistakes rather than drawing something else. The ones everyone makes first:

| You wrote | The check says |
|---|---|
| a number in the `.js`: `v.plate / 4` | `numbers in hook.js that should be variables: line 10: 4` |
| a variable that isn't there: `v.thik` | `v.thik: the design has no variable "thik" (did you mean "thick"?)` |
| a rule that isn't there: `printer.lien` | `"printer.lien": no rule "lien" in printer (did you mean "line"?) (hook.json: variables.thick.value)` |
| a thread that isn't there: `v.fixings.hole('M44', ...)` | `fixingModel: no thread "M44" (did you mean M4?)`, with the threads there are |
| a misspelt key in the `.json`: `"lable"` | `variables.thick.lable: not allowed here (did you mean "label"?)` |
| nothing returned from `main` | `main() returned no shape: return a JSCAD solid, or named parts` |

The check's message goes on to say what to write in the number's place. Only 0, 1 and 2, and an index into a list
(`list[3]`), may be written as numbers in a design: everything else is a variable, so that every measurement can be
traced. To see a value while you work, `console.log` it in `main`: it comes out with the check's output.

## 6. Check it against what it fits

A part is right when it fits the thing it is for. Model that thing as a **reference** object: drawn and checked
against, never printed. Here, the screw's shank:

```sh
npx cad new home/screw
```

```json projects/home/objects/screw.json
{
  "$schema": "https://jonibach.github.io/rulecad/schemas/object.schema.json",
  "name": "screw",
  "title": "M4 screw",
  "version": "0.1.0",
  "role": "reference",
  "variables": {
    "length": { "value": 16, "unit": "mm", "rule": "Long enough to go through the plate into a wall plug" },
    "sides": { "value": 32, "rule": "Sides drawn round the shank" }
  }
}
```

```js projects/home/objects/screw.js
// An M4 screw's shank, lying along y: something the hook fits, not something to print. Its diameter is the thread's
// own, from the same rule set as the hook's hole.
import jscad from '@jscad/modeling'

export function main (v) {
  const thread = v.fixings.fixingModel('M4')
  return jscad.transforms.rotateX(Math.PI / 2, jscad.primitives.cylinder({ radius: thread.major / 2, height: v.length, segments: v.sides }))
}
```

An assembly places objects together. Positions are expressions over the items' own variables, so the screw stays in
the hole when the hook changes (`hook.screw_x` is where the hook's `.js` put its hole):

```json projects/home/assemblies/hook-on-screw.json
{
  "title": "Hook on its screw",
  "kind": "fit",
  "uses": ["printer"],
  "items": [
    { "id": "hook", "object": "hook" },
    { "id": "screw", "object": "screw", "at": ["hook.screw_x", "hook.thick - screw.length / 2", "hook.width / 2"] }
  ]
}
```

Now say how they should fit: the gap between the screw and its hole, between the printer's sliding fit and half a
millimetre. An object that returns one shape has one part, `body`.

```sh
npx cad add fit home/hook-on-screw --a hook.body --b screw.body --min printer.fit --max 0.5 --note "The screw in its hole"
npx cad check home/hook-on-screw
```

```
Hook on its screw (fit: hook 0.1.0, screw 0.1.0)
  ✓ files match their schemas
  ✓ no parts overlap (2 object instances)
  ✓ The screw in its hole: closest gap 0.295 mm
```

Ask `v.fixings` for an M3 hole in the hook and the check fails with the number: the M4 screw overlaps it. That is
the loop: rules, a shape from them, and a check against the thing it meets.

A screw that holds printed parts to each other gets more than a fit: a `fasten` says which parts it passes through
and what it ends in, and the check chooses its length, finds its holes, and puts it on the shopping list. The worked
examples screw a board into its case with one (chapter 6) and explain it in full in chapter 15.

## 7. Share it

```sh
npx cad link home/hook --md
```

That prints one link that opens the model in a browser, with its rules and downloads. The model travels in the link
itself: nothing is uploaded.

## Where next

[Your own part](https://jonibach.github.io/rulecad/docs/your-own-part/) (`docs/guides/your-own-part.md` in the
repository) is the next step: a part of your own from the first line, with round corners, a chamfer, holes for
countersunk screws from `v.fixings`, and a socket sized from the dowel it holds, checked against that dowel.

[The worked examples](EXAMPLES.md) carry on from there, one for each of these, with the files to write and the
commands to run, tested the same way as this page. Each is also described in [the reference](README.md), in a section
of its own or a topic page it links to:

- **Parts**: a design that returns several named parts, supports that break away, a second colour.
- **Variants**: named sets of inputs, side by side (`home/hook:long`).
- **Joints and poses**: things that move, checked in every position and swept for collisions.
- **Versions**: `cad release` compares a design with its last release and says whether an earlier print still fits.
- **Models from elsewhere**: measure someone else's STL into rules, and match your design against it.
- **Optimised parts**: the stiffest layout for a load, and an analysis of what you drew.
- **Boards**: circuit boards from the same rules as the case around them.
- **Mechanisms printed flat**: springs, catches and triggers in one print, checked through their whole cycle.
- **Frames**: beams of an aluminium profile placed by their ends, joined, with feet and a motor-driven axis, cut,
  drilled and printed on one plate (chapter 16).
