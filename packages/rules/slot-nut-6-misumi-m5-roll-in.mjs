// Made from slot-nut-6-misumi-m5-roll-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-misumi-m5-roll-in.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's post-assembly insertion spring nut (HNTP5) for its 5 series, 6 mm slot, M5. A ball on a spring presses on the slot's floor, so it stays put even in an upright beam. Hold: MISUMI gives no figure.",
  "name": "slot-nut-6-misumi-m5-roll-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-misumi",
      "rule": "Made for MISUMI's 5 series (slot width 6 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, one of the sizes the table lists (M3, M4, M5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "roll-in",
      "rule": "Tipped in through the opening and rolled flat; a sprung ball holds it where it is put",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 17,
      "unit": "mm",
      "rule": "Along the slot: 17 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 8.3,
      "unit": "mm",
      "rule": "Across the slot: 8.3 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.2,
      "unit": "mm",
      "rule": "The body under the lips: 3.2 on the drawing (3.9 to the top of the tongue)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 5.8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, dimensioned on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 0.7,
      "unit": "mm",
      "rule": "Height of that step: the drawing's overall height less the body's",
      "kind": "derived",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Post-assembly insertion: put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "tightening_torque": {
      "value": 6.8,
      "unit": "N m",
      "rule": "Reference tightening torque for M5, as the table gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "S10C equivalent steel with a SUS304 ball on an SWP-A spring, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-563, https://my.misumi-ec.com/pdf/fa/2014/p2_563.pdf",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 1100,
      "unit": "N",
      "rule": "Rexroth rates its swivel-in block with a spring at 2200 N in an 8 mm slot against 6000 N for its sliding block; the same share of the 6 mm sliding block's 3000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
