// Made from slot-nut-8-bosch-m5-drop-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-bosch-m5-drop-in.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth's T-nut for its 8 mm slot, M5 (3 842 501 752). Fmax is Rexroth's for the M6.",
  "name": "slot-nut-8-bosch-m5-drop-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-bosch",
      "rule": "Made for Rexroth's 8 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, one of the sizes the table lists (M4, M5, M6)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "drop-in",
      "rule": "Dropped in through the opening and turned until it stops: Rexroth's T-nut",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 8,
      "unit": "mm",
      "rule": "Along the slot once turned: 8 on the drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 16.5,
      "unit": "mm",
      "rule": "Across the slot once turned: 16.5 on the drawing, as wide as the cavity: it turns until it jams",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 6,
      "unit": "mm",
      "rule": "The body under the lips: 6 on the drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1.5,
      "unit": "mm",
      "rule": "The step into the opening: 1.5 on the drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "steel, galvanized",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 4000,
      "unit": "N",
      "rule": "Rexroth rates its T-nut in an 8 mm slot (M6) at 4000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
