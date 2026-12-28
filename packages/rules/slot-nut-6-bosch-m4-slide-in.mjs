// Made from slot-nut-6-bosch-m4-slide-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-bosch-m4-slide-in.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth's sliding block for its 6 mm slot, M4 (3 842 542 692). Fmax is Rexroth's for the M5; the M4 is the same block.",
  "name": "slot-nut-6-bosch-m4-slide-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-bosch",
      "rule": "Made for Rexroth's 6 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M4",
      "rule": "Thread M4, one of the sizes the table lists (M4, M5)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "slide-in",
      "rule": "A block slid in from the end of the slot (a spring, 3 842 523 145, holds it in place)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 12,
      "unit": "mm",
      "rule": "l = 12 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 11.5,
      "unit": "mm",
      "rule": "Across the slot: the drawing gives no figure; taken as Rexroth's 6 mm T-nut (11.5), under the 12 mm cavity",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7: not dimensioned there, so an estimate",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3,
      "unit": "mm",
      "rule": "The body under the lips: h = 4.0 less h1 = 1.0 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1,
      "unit": "mm",
      "rule": "The step into the opening: h1 = 1.0 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "end",
      "rule": "Slid in from an open end of the slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "steel, galvanized",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-7",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 3000,
      "unit": "N",
      "rule": "Rexroth rates its sliding block in a 6 mm slot (M5) at 3000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m4 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
