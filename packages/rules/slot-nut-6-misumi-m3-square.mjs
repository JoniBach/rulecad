// Made from slot-nut-6-misumi-m3-square.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-misumi-m3-square.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI's pre-assembly insertion square nut (HNKK5) for its 5 series, 6 mm slot, M3. Sheet metal, cheaper than the block nuts. Hold: MISUMI gives no figure.",
  "name": "slot-nut-6-misumi-m3-square",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-misumi",
      "rule": "Made for MISUMI's 5 series (slot width 6 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M3",
      "rule": "Thread M3, one of the sizes the table lists (M3, M4, M5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "square",
      "rule": "A plain plate, slid in from the end of the slot upside down (the catalogue's words)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 15,
      "unit": "mm",
      "rule": "Along the slot: 15 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 10,
      "unit": "mm",
      "rule": "Across the slot: 10 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3,
      "unit": "mm",
      "rule": "Its thickness: 3 on the drawing (a pressed plate with a raised collar round its thread)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "end",
      "rule": "Pre-assembly insertion: slid in from an open end of the slot before the frame is closed",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "SPCC steel sheet, trivalent chromate",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-561, https://my.misumi-ec.com/pdf/fa/2014/p2_561.pdf",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 1500,
      "unit": "N",
      "rule": "Half Rexroth's 6 mm sliding block (3000 N): a thin plate bends under the lips before a block does. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m3 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
