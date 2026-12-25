// Made from mk4.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change mk4.json, not this file, and run the script again.
export default {
  "_doc": "Original Prusa MK4 printer (and MK4S) with the stock 0.4 mm nozzle. kind: spec (the maker's own document, named), estimate (a reasoned guess: measure it). No figure here is measured: print the coupons and write what you measure (docs/guides/your-printer.md).",
  "name": "mk4",
  "rules": {
    "bed": {
      "value": 210,
      "unit": "mm",
      "rule": "Build volume is 250 × 210 × 220 mm (X × Y × Z): this is the shortest side, so a part that fits a square this size fits the bed",
      "kind": "spec",
      "source": "Prusa Research, FAQ - Frequently Asked Questions, MK4/S specification: \"250x210x220 mm (X×Y×Z)\", https://help.prusa3d.com/article/faq-frequently-asked-questions_1932",
      "checked": "2026-12-19"
    },
    "nozzle": {
      "value": 0.4,
      "unit": "mm",
      "rule": "Stock nozzle, 0.4 mm",
      "kind": "spec",
      "source": "Prusa Research, Original Prusa MK4S product page, technical specifications: \"High-flow Prusa Nozzle brass CHT - 0.4 mm\" (the MK4S replaced the MK4 and keeps its 0.4 mm nozzle size), https://www.prusa3d.com/product/original-prusa-mk4s-3d-printer-kit/",
      "checked": "2026-12-19"
    },
    "line": {
      "value": 0.45,
      "unit": "mm",
      "rule": "Line width for a 0.4 mm nozzle: walls are whole numbers of lines",
      "kind": "estimate",
      "source": "A reasoned guess: PrusaSlicer draws a 0.4 mm nozzle's lines about 0.45 mm wide. Check the extrusion width in your slicer's profile and write it here",
      "checked": "2026-12-19"
    },
    "layer": {
      "value": 0.2,
      "unit": "mm",
      "rule": "Default layer height; heights that matter should be whole numbers of layers",
      "kind": "estimate",
      "source": "A reasoned guess: the usual 0.20 mm profile, within the 0.05-0.30 mm the MK4S product page's specification gives (https://www.prusa3d.com/product/original-prusa-mk4s-3d-printer-kit/)",
      "checked": "2026-12-19"
    },
    "wall_min": {
      "value": "line * 2",
      "unit": "mm",
      "rule": "Thinnest wall worth printing: two lines",
      "kind": "estimate",
      "source": "Common FDM practice, as the kit's X1C has it (x1c.json): it follows from the figures above",
      "checked": "2026-12-19"
    },
    "hole_comp": {
      "value": 0.1,
      "unit": "mm",
      "rule": "Printed holes and slots come out small: widen them by this much",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, community), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "fit": {
      "value": 0.2,
      "unit": "mm",
      "rule": "Gap between parts that slide together",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, community), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "press": {
      "value": 0.05,
      "unit": "mm",
      "rule": "How much smaller across a printed bore is than a bought part pressed into it, once printed (a ball bearing's outer race): hole_comp is added as well",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "slip": {
      "value": 0.1,
      "unit": "mm",
      "rule": "How much larger across a printed bore is than a bought part that slides into it by hand, once printed: hole_comp is added as well",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "print_flow": {
      "value": 12,
      "unit": "mm³/s",
      "rule": "Average plastic laid per second over a whole print, walls, travel and all: for estimating minutes from a part's volume",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "print_gap": {
      "value": 0.3,
      "unit": "mm",
      "rule": "Narrowest gap between parts printed in place, side by side, that still prints apart (a flexure and the frame round it, a shuttle in its slot): the gap each side, not the total",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "slide_gap": {
      "value": 0.4,
      "unit": "mm",
      "rule": "Gap each side between a part printed on its own and the printed channel it slides along freely, under its own weight when tilted (a disc in its barrel): not the same as print_gap, which is for parts printed in place, nor fit, which is a closer sliding fit",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, measured on an X1C in PLA), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "overhang": {
      "value": 45,
      "unit": "deg",
      "rule": "Steepest overhang from vertical that prints without supports",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, community), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "bridge": {
      "value": 5,
      "unit": "mm",
      "rule": "Widest gap a flat underside can span with no support (the widest circle that fits in it)",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, community), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "support_gap": {
      "value": "layer",
      "unit": "mm",
      "rule": "Gap between a built-in breakaway support and the part: one layer, so it snaps off",
      "kind": "estimate",
      "source": "dmote-keycap printing advice (0.2 mm lift), https://cljdoc.org/d/dmote-keycap/dmote-keycap/0.8.0/doc/printing-advice, as the kit's X1C has it (x1c.json): it follows from the figures above",
      "checked": "2026-12-19"
    },
    "chamfer": {
      "value": 0.4,
      "unit": "mm",
      "rule": "Chamfer bottom edges instead of rounding them, against first-layer squish",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, community), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "foot": {
      "value": 0.2,
      "unit": "mm",
      "rule": "How far the first layer spreads each side as it is squashed on to the bed (elephant's foot): two parts printed in place must stand print_gap plus twice this apart there, or they print as one",
      "kind": "estimate",
      "source": "A reasoned guess: PrusaSlicer's elephant foot compensation for Prusa printers, about 0.2 mm. Check it in your slicer's profile and write it here",
      "checked": "2026-12-19"
    },
    "thread_gap": {
      "value": 0.2,
      "unit": "mm",
      "rule": "Gap between the flanks of a printed screw thread and the thread it screws into, measured on the radius (twice this across the diameter). A printed pair is drawn half of it each; a printed thread for a bought screw or nut takes all of it. An internal thread gets hole_comp as well, as any printed hole does",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "snap_clearance": {
      "value": 0.05,
      "unit": "mm",
      "rule": "Gap round a printed snap pin's peg in its socket, each side, as drawn: the socket's hole is the peg's diameter plus twice this, with no hole compensation added. Tighter, and the split halves cannot close to let the barb through; looser, and the pin rocks",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, measured on an X1C in PLA), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "pin_press": {
      "value": 0.05,
      "unit": "mm",
      "rule": "How much smaller across a printed hole is drawn than a plain pin pressed into it (a steel dowel, a length of filament): the pin grips. hole_comp is added as well, as for any printed hole",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "pin_slip": {
      "value": 0.2,
      "unit": "mm",
      "rule": "How much larger across a printed hole is drawn than a plain pin that turns in it (a hinge pin): it slides in by hand and turns freely. hole_comp is added as well, as for any printed hole",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "magnet_press": {
      "value": 0.1,
      "unit": "mm",
      "rule": "How much smaller across a printed pocket is drawn than a disc or block magnet pressed into it, so it grips with no glue. hole_comp is added as well, as for any printed hole. A magnet is sold within ±0.1 mm (magnets.tolerance), so a press is a close call: crush ribs (magnet_crush) take up the spread",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "magnet_glue": {
      "value": 0.1,
      "unit": "mm",
      "rule": "How much larger across a printed pocket is drawn than a magnet glued into it: room for a film of glue, a twentieth of a millimetre each side. hole_comp is added as well",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "magnet_crush": {
      "value": 0.2,
      "unit": "mm",
      "rule": "With crush ribs, how much smaller across the ribs' tips stand than the magnet, past hole_comp: the ribs are a line wide and give, so a magnet anywhere in its ±0.1 mm goes in and grips",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, estimate), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    },
    "pilot_m3": {
      "value": 2.9,
      "unit": "mm",
      "rule": "Hole to draw for an M3 screw to form its own thread in PLA: 2.9 mm and 3.0 mm drawn both hold the screw straight, and smaller holes send it in at an angle. Drawn as it is: no hole compensation",
      "kind": "estimate",
      "source": "A reasoned guess: the kit's X1C figure (x1c.json, measured on an X1C in PLA), for the same 0.4 mm nozzle. Not measured on this printer: measure it with the coupons (docs/guides/your-printer.md)",
      "checked": "2026-12-19"
    }
  }
};
