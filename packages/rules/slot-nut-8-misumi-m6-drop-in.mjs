// Made from slot-nut-8-misumi-m6-drop-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-misumi-m6-drop-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's post-assembly insertion nut (HNTF6) for its 6 series, 8 mm slot, M6. Hold: MISUMI gives a tightening torque, not a pull.",
  "name": "slot-nut-8-misumi-m6-drop-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-misumi",
      "rule": "Made for MISUMI's 6 series (slot width 8 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M6",
      "rule": "Thread M6, one of the sizes the table lists (M3, M4, M5, M6)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "drop-in",
      "rule": "Put in through the opening and turned a quarter turn: a rhomboid with its corners cut at 15 degrees",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 8,
      "unit": "mm",
      "rule": "Along the slot once turned: 8 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 15,
      "unit": "mm",
      "rule": "Across the slot once turned: 15 on the drawing, its corners cut at 15 degrees so it turns",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 5.5,
      "unit": "mm",
      "rule": "The body under the lips: E = 5.5 in the table (T = 6.3 overall)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 7.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 0.8,
      "unit": "mm",
      "rule": "Height of that step: the drawing's overall height less the body's",
      "kind": "derived",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Post-assembly insertion: put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "tightening_torque": {
      "value": 11.7,
      "unit": "N m",
      "rule": "Reference tightening torque for M6, as the table gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "S10C equivalent steel, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-622, https://my.misumi-ec.com/pdf/fa/2014/p2_621.pdf",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 4000,
      "unit": "N",
      "rule": "Rexroth rates its T-nut in an 8 mm slot (M6) at 4000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m6 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
