// Made from slot-nut-8-i-motedis-m6-hammer.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-8-i-motedis-m6-hammer.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' hammer nut (Hammermutter) for its I-type 8 mm slot, M6. Its tall collar fills the I-type slot's thick lips. Motedis gives no hold.",
  "name": "slot-nut-8-i-motedis-m6-hammer",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-8-motedis-i",
      "rule": "Motedis' I-type 8 mm slot (slot-8-motedis-i), whose nuts are item's family (its nut_family is slot-8-item)",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M6",
      "rule": "Thread M6, sold as M4, M5, M6",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "hammer",
      "rule": "Put in through the opening; it turns a quarter turn by itself as the screw is tightened",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 8,
      "unit": "mm",
      "rule": "Along the slot once turned: 8 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter I Typ Nut 8 M5 (S8IHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8IHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 16,
      "unit": "mm",
      "rule": "Across the slot once turned: 16 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter I Typ Nut 8 M5 (S8IHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8IHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 4.5,
      "unit": "mm",
      "rule": "The body under the lips: 4,5 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter I Typ Nut 8 M5 (S8IHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8IHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 8,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter I Typ Nut 8 M5 (S8IHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8IHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 3,
      "unit": "mm",
      "rule": "Height of that step, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "spec",
      "source": "Motedis, Hammermutter I Typ Nut 8 M5 (S8IHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S8IHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "metal (Motedis names no grade)",
      "rule": "Material as the product page names it",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-I-Typ-Nut-8-M6",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 4000,
      "unit": "N",
      "rule": "Taken as Rexroth's T-nut in an 8 mm slot (4000 N): a hammer nut has the same turned rhomboid body. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m6 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
