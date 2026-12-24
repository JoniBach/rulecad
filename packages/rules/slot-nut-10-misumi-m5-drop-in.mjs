// Made from slot-nut-10-misumi-m5-drop-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-10-misumi-m5-drop-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's post-assembly insertion nut (HNTF8) for its 8 series, 10 mm slot, M5. Hold: MISUMI gives a tightening torque, not a pull.",
  "name": "slot-nut-10-misumi-m5-drop-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-10-misumi",
      "rule": "Made for MISUMI's 8 series (slot width 10 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, one of the sizes the table lists (M4, M5, M6, M8)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "nut_kind": {
      "value": "drop-in",
      "rule": "Put in through the opening and turned a quarter turn: a rhomboid with its corners cut at 15 degrees",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "length": {
      "value": 10,
      "unit": "mm",
      "rule": "Along the slot once turned: 10 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "width": {
      "value": 17,
      "unit": "mm",
      "rule": "Across the slot once turned: 17 on the drawing, its corners cut at 15 degrees so it turns",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "height": {
      "value": 6,
      "unit": "mm",
      "rule": "The body under the lips: E = 6.0 in the table (T = 9.0 overall)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "tongue_width": {
      "value": 9.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "tongue_height": {
      "value": 3,
      "unit": "mm",
      "rule": "Height of that step: the drawing's overall height less the body's",
      "kind": "derived",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Post-assembly insertion: put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "material": {
      "value": "S10C equivalent steel, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, pages 2-671 to 2-672, https://my.misumi-ec.com/pdf/fa/2014/p2_671.pdf",
      "checked": "2026-11-24"
    },
    "hold": {
      "value": 4000,
      "unit": "N",
      "rule": "Rexroth rates its T-nut in an 8 mm slot at 4000 N, taken for this bigger nut in a 10 mm slot, on the safe side. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut, and the kit has no 10 mm slot's rating",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-24"
    }
  }
};
