// Made from slot-nut-10-misumi-m4-slide-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-10-misumi-m4-slide-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's pre-assembly insertion nut (HNTT8) for its 8 series, 10 mm slot, M4. The standard nut: slid in from an open end before the frame is closed. Hold: MISUMI gives a tightening torque, not a pull.",
  "name": "slot-nut-10-misumi-m4-slide-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-10-misumi",
      "rule": "Made for MISUMI's 8 series (slot width 10 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "thread": {
      "value": "M4",
      "rule": "Thread M4, one of the sizes the table lists (M4, M5, M6, M8)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "nut_kind": {
      "value": "slide-in",
      "rule": "A plain block with a tongue, slid in from the end of the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "length": {
      "value": 17,
      "unit": "mm",
      "rule": "Along the slot: 17 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "width": {
      "value": 17,
      "unit": "mm",
      "rule": "Across the slot: 17 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "height": {
      "value": 6,
      "unit": "mm",
      "rule": "The body under the lips: 6 on the drawing (9 overall)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "tongue_width": {
      "value": 9.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "tongue_height": {
      "value": 3,
      "unit": "mm",
      "rule": "Height of that step: the drawing's overall height less the body's",
      "kind": "derived",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "nut_entry": {
      "value": "end",
      "rule": "Pre-assembly insertion: slid in from an open end of the slot before the frame is closed",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "material": {
      "value": "S10C equivalent steel, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-669 to 2-670, https://my.misumi-ec.com/pdf/fa/2014/p2_669.pdf",
      "checked": "2026-11-24"
    },
    "hold": {
      "value": 5092,
      "unit": "N",
      "rule": "The screw's proof load, 5092 N (M4, class 8.8, 580 MPa on its 8.78 mm² stress area), which is less than the nut's own: Rexroth rates its sliding block in an 8 mm slot at 6000 N, taken for this bigger nut in a 10 mm slot, on the safe side. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut, and the kit has no 10 mm slot's rating",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m4 thread set (ISO 898-1)",
      "checked": "2026-11-24"
    }
  }
};
