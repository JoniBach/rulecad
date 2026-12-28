// Made from slot-nut-8-misumi-m6-roll-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-misumi-m6-roll-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's post-assembly insertion spring nut (HNTP6) for its 6 series, 8 mm slot, M6. A ball on a spring presses on the slot's floor, so it stays put even in an upright beam. Hold: MISUMI gives no figure.",
  "name": "slot-nut-8-misumi-m6-roll-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-misumi",
      "rule": "Made for MISUMI's 6 series (slot width 8 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M6",
      "rule": "Thread M6, one of the sizes the table lists (M3, M4, M5, M6)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "roll-in",
      "rule": "Tipped in through the opening and rolled flat; a sprung ball holds it where it is put",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 17,
      "unit": "mm",
      "rule": "Along the slot: 17 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 11.5,
      "unit": "mm",
      "rule": "Across the slot: 11.5 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 6.3,
      "unit": "mm",
      "rule": "The body under the lips: 6.3 on the drawing (6.8 to the top of the tongue), read as on the 5 series' HNTP5",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 7.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 0.5,
      "unit": "mm",
      "rule": "Height of that step: 6.8 less 6.3, reading the two figures as on HNTP5. The drawing does not say which is which",
      "kind": "estimate",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Post-assembly insertion: put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "tightening_torque": {
      "value": 11.7,
      "unit": "N m",
      "rule": "Reference tightening torque for M6, as the table gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "S10C equivalent steel with a SUS304 ball on an SWP-A spring, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-623, https://my.misumi-ec.com/pdf/fa/2014/p2_623.pdf",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 2200,
      "unit": "N",
      "rule": "Rexroth rates its swivel-in block with a spring in an 8 mm slot (M8) at 2200 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m6 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
