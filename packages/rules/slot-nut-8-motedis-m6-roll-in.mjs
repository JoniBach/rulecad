// Made from slot-nut-8-motedis-m6-roll-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-motedis-m6-roll-in.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 8 mm slot, M6. Also sold in M3. Motedis gives no hold.",
  "name": "slot-nut-8-motedis-m6-roll-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-bosch",
      "rule": "Motedis' B-type 8 mm slot, which is Rexroth's (slot-8-bosch): Motedis sells B-type profiles to Rexroth's dimensions",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M6",
      "rule": "Thread M6, sold as M4, M5, M6, M8",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "roll-in",
      "rule": "Swivelled in through the opening after assembly; a leaf spring holds it in an upright beam",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 16,
      "unit": "mm",
      "rule": "Along the slot: 16 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 8 M5 (S8BSSNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8BSSNM5-Drawing_1.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 11.6,
      "unit": "mm",
      "rule": "Across the slot: 11,6 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 8 M5 (S8BSSNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8BSSNM5-Drawing_1.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.6,
      "unit": "mm",
      "rule": "The body under the lips: 3,6 on the drawing (its leaf spring reaches 9,8 below the top), from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 8 M5 (S8BSSNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8BSSNM5-Drawing_1.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 7.9,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 8 M5 (S8BSSNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8BSSNM5-Drawing_1.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1,
      "unit": "mm",
      "rule": "Height of that step, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 8 M5 (S8BSSNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8BSSNM5-Drawing_1.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "metal (Motedis names no grade)",
      "rule": "Material as the product page names it",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-8-M6",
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
