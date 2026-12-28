// Made from slot-nut-8-bosch-m5-roll-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-bosch-m5-roll-in.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth's swivel-in sliding block with spring for its 8 mm slot, M5 (3 842 529 295). Fmax is Rexroth's for the M8.",
  "name": "slot-nut-8-bosch-m5-roll-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-bosch",
      "rule": "Made for Rexroth's 8 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, one of the sizes the table lists (M4, M5, M6, M8)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "roll-in",
      "rule": "Swivelled in through the opening; a spring holds it where it is put",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 16,
      "unit": "mm",
      "rule": "l = 16 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 16,
      "unit": "mm",
      "rule": "Across the slot: the drawing gives no figure; taken 0.5 mm under the 16.5 mm cavity",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9: not dimensioned there, so an estimate",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.8,
      "unit": "mm",
      "rule": "The body under the lips: h = 4.8 less h1 = 1.0 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1,
      "unit": "mm",
      "rule": "The step into the opening: h1 = 1.0 in the table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "steel, galvanized",
      "rule": "Material as the table names it",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-9",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 2200,
      "unit": "N",
      "rule": "Rexroth rates its swivel-in block with a spring in an 8 mm slot (M8) at 2200 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
