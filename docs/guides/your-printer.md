# Your printer

rulecad sizes every printed part from your printer's figures: how wide it lays a line, how tall a layer is, how much
smaller a printed hole comes out, how far apart two parts must stand to print apart. This guide takes the owner of any
printer from a set of starting figures to figures measured on their own machine. It takes an afternoon, most of it
the printer's.

The words used:

- **Rule set**: a file of figures, `rules/<name>.json`, each with where it comes from. A printer has one.
- **`printer`**: the name a design gives the printer its project prints on, whichever that is. A design that writes
  `printer.line * 4` draws four of your printer's lines.
- **Kind**: how far to trust a figure. `spec` is read from the maker's own document, named in its `source`; `estimate`
  is a reasoned guess, to measure; `measured` is your own test print, and beats the rest.
- **Coupon**: a test print that prints one feature at several sizes, each marked with its figure, so you can find the
  one that works on your printer.

## 1. Pick your printer

The kit has four printers, each with its stock 0.4 mm nozzle:

| Name | Printer | What is published | Measured |
|---|---|---|---|
| `x1c` | Bambu Lab X1 Carbon | the slicer's settings (its build volume and nozzle are from a university makerspace's page) | three fits, on the kit's own prints |
| `p1s` | Bambu Lab P1S | build volume, nozzle | none |
| `mk4` | Original Prusa MK4 (and MK4S) | build volume, nozzle | none |
| `ender3-v3` | Creality Ender-3 V3 | build volume | none |

Every figure of `p1s`, `mk4` and `ender3-v3` that is not in the table's middle column is an estimate, most of them the
X1C's. They are a fair start for a 0.4 mm nozzle, and your prints will tell you where they are wrong.

A new workspace prints on the X1C. Name yours in `cad.config.json`, for every project and for the coupons (section 3):

```json
{ "printer": "mk4" }
```

or for one project only:

```sh
npx cad set home printer=mk4
```

The designs that name `printer` follow at once: `npx cad check home/soap-tray` now checks the tray against the MK4's
bed and draws its walls from the MK4's line. The first check copies the set into `rules/mk4.json`: that copy is yours
to correct.

So do an assembly's checks of a hub on a motor's shaft, a bearing in its seat, a joint that turns on a pin and a printed
beam: they read the printer the project names, and say which figure they read (`mk4.hole_comp 0.1 mm`).
A beam printed standing up with a captive nut in its end is drawn for your printer's `line`, and a wider line can mean a
smaller nut: its `beam.end` finding names the nut.

A design written for one printer by name (`"uses": ["x1c"]`, `x1c.line * 4`) keeps reading that printer whatever the
project says. To make it follow the project's, write `"printer"` in its `uses` and `printer.` in place of `x1c.` in
its expressions, and `v.printer` in place of `v.x1c` in its code.

## 2. A printer the kit does not have

Draft a set from the X1C's:

```sh
npx cad rules draft printer mk3s
```

It writes `rules/mk3s.json` with every rule the X1C has, each figure the X1C's, marked `estimate`, with a source that
starts `DRAFT` and says to measure it. Open it and put in what your printer's maker publishes:

- **`bed`**: the build volume's shortest side, in millimetres. A part that fits a square this size fits the bed.
- **`nozzle`**: the nozzle's diameter.
- **`line`** and **`layer`**: the line width and layer height your slicer uses for that nozzle (its profile says).
- **`foot`**: your slicer's elephant foot compensation, if it has one.

For each figure you take from the maker's document, set `"kind": "spec"`, write the document and where to find it in
`source` (`"Prusa Research, Original Prusa MK3S+ product page, technical specifications, https://…"`), and today's
date in `checked`. For a figure from your slicer, write the slicer and profile in `source` and leave it an estimate.
Then check it, and name it in `cad.config.json` as in section 1 (`{ "printer": "mk3s" }`), so the coupons below are
drawn for it too:

```sh
npx cad rules check mk3s
```

`cad rules check` warns of each figure still the draft's, by name, until you have set it or measured it.

## 3. Print the calibration coupons

The figures nobody publishes (the hole compensation, the fits, the gaps) come from your own prints. The kit's coupons
print each at the figure the kit draws and a step or two either side:

```sh
npx cad coupons
```

That adds `projects/coupons`, with three coupons and a `MEASURE.md` that says what to buy, what to print, and how to
read each row. The coupons are drawn from your printer's set, so they step round your printer's figures. Print them in
your usual plastic, read each row as `MEASURE.md` says, and write each result back:

```sh
npx cad measured printer.pilot_m3=2.9 --source "fixings coupon, row M3, PLA"
```

`printer.` writes into the set of the printer `cad.config.json` names (`rules/mk3s.json`), as `measured`, with the
date. A figure far from the one it replaces is refused as a likely slip: measure again, and give `--force` only if it
is right. `npx cad history` lists what you have measured.

## 4. Check what is left

```sh
npx cad check home/soap-tray
npx cad measured home/lidded-box --table
```

A design that still rests on an estimate says so by name (`uses estimates, not measurements: printer.fit`), the riskiest
first. The check's last lines say which to test first and on what small print. `--table` lists every figure an assembly
assumes with the coupon that measures it. When the figures you rely on are measured, the warnings go.

`npx cad measured --export` prints what you measured as a change to the kit's rule sets. Send it to the kit with the
printer and plastic, and the next owner of your printer starts from your figures.

## What each figure is

| Rule | What it is | Where it comes from |
|---|---|---|
| `bed` | The build volume's shortest side | The maker's specification |
| `nozzle` | The nozzle's diameter | The maker's specification |
| `line` | The width of one printed line | Your slicer's profile |
| `layer` | The height of one layer | Your slicer's profile |
| `wall_min` | The thinnest wall worth printing: two lines | Follows from `line` |
| `hole_comp` | How much smaller a printed hole comes out across | A hole of a known size, printed and measured across with calipers: the difference |
| `fit` | The gap between parts that slide together | Two printed parts that slide together; the fixings coupon's counterbore (row 26) says when to raise it |
| `press`, `slip` | A bought part pressed into, or sliding in, a printed bore | The seats coupon in the rulecad repository (`examples/bench`, row 21) |
| `print_gap` | The narrowest gap that prints apart, between parts printed in place | The fit test plate's leaves in the rulecad repository (`examples/bench`, the launcher project) |
| `slide_gap` | The gap a loose part slides along a printed channel with | The same fit test plate |
| `overhang` | The steepest overhang that prints without supports | Common practice; your prints |
| `bridge` | The widest gap a flat underside spans with no support | Common practice; your prints |
| `support_gap` | The gap under a breakaway support: one layer | Follows from `layer` |
| `chamfer` | The chamfer on bottom edges, against the first layer's spread | Common practice |
| `foot` | How far the first layer spreads each side | Your slicer's elephant foot compensation |
| `thread_gap` | The gap between a printed thread and its mate | The fixings coupon, rows 27 and 46 |
| `snap_clearance` | The gap round a snap pin's peg | The holds coupon, row 41 |
| `pin_press`, `pin_slip` | A plain pin pressed into, or turning in, a printed hole | The holds coupon, rows 42 and 43 |
| `magnet_press`, `magnet_glue`, `magnet_crush` | A magnet pressed, glued or held by ribs in a pocket | The holds coupon, rows 44 and 45 |
| `pilot_m3` | The hole an M3 screw forms its own thread in | The fixings coupon, row 22 |
| `print_flow` | The plastic laid per second over a whole print, for estimating minutes | A real print's time |

## Sources

- The four printers' sets: `packages/rules/x1c.json`, `p1s.json`, `mk4.json` and `ender3-v3.json` in the rulecad
  repository. Each published figure names the page it was read on: Prusa Research's MK4/S specification
  (https://help.prusa3d.com/article/faq-frequently-asked-questions_1932) and MK4S product page
  (https://www.prusa3d.com/product/original-prusa-mk4s-3d-printer-kit/), Bambu Lab's P1S page
  (https://bambulab.com/en-gb/p1), and Creality's Ender-3 V3 page (https://www.creality.com/support/creality-ender-3-v3).
- The coupons and how to read them: `MEASURE.md` in `projects/coupons` once `npx cad coupons` has added it.
- How far to trust each kind of figure: the README of `@rulecad/rules`, "How far to trust a value".
