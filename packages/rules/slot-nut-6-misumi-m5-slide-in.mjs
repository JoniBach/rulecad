// Made from slot-nut-6-misumi-m5-slide-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-misumi-m5-slide-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's pre-assembly insertion nut (HNTT5) for its 5 series, 6 mm slot, M5. The standard nut: slid in from an open end before the frame is closed. Hold: MISUMI gives a tightening torque, not a pull.",
  "name": "slot-nut-6-misumi-m5-slide-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-misumi",
      "rule": "Made for MISUMI's 5 series (slot width 6 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, one of the sizes the table lists (M3, M4, M5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "slide-in",
      "rule": "A plain block with a tongue, slid in from the end of the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 10,
      "unit": "mm",
      "rule": "Along the slot: 10 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 10,
      "unit": "mm",
      "rule": "Across the slot: 10 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.3,
      "unit": "mm",
      "rule": "The body under the lips: E = 3.3 in the table (T = 4.1 overall)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 5.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 0.8,
      "unit": "mm",
      "rule": "Height of that step: the drawing's overall height less the body's",
      "kind": "derived",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "end",
      "rule": "Pre-assembly insertion: slid in from an open end of the slot before the frame is closed",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "tightening_torque": {
      "value": 6.8,
      "unit": "N m",
      "rule": "Reference tightening torque for M5, as the table gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "S10C equivalent steel, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-559, https://my.misumi-ec.com/pdf/fa/2014/p2_559.pdf",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 3000,
      "unit": "N",
      "rule": "Rexroth rates its sliding block in a 6 mm slot (M5) at 3000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
