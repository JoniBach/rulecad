// Made from slot-nut-6-motedis-m4-hammer.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-motedis-m4-hammer.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' hammer nut (Hammermutter) for its B-type 6 mm slot, M4. Also sold in M3. Motedis gives no hold.",
  "name": "slot-nut-6-motedis-m4-hammer",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-motedis",
      "rule": "Motedis' B-type 6 mm slot (slot-6-motedis), whose nuts are Rexroth's family (its nut_family is slot-6-bosch)",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M4",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M4",
      "rule": "Thread M4, sold as M4, M5",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M4",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "hammer",
      "rule": "Put in through the opening; it turns a quarter turn by itself as the screw is tightened (the page's words)",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M4",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 5.7,
      "unit": "mm",
      "rule": "Along the slot once turned: 5.70 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 11.5,
      "unit": "mm",
      "rule": "Across the slot once turned: 11.50 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.2,
      "unit": "mm",
      "rule": "The body under the lips: 3.20 on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 5.7,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1,
      "unit": "mm",
      "rule": "Height of that step, on the drawing, from the M5's drawing: taken to be the same body",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M5 (the M5's drawing: Motedis draws one size)",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M4",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "metal (Motedis names no grade)",
      "rule": "Material as the product page names it",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Hammermutter-B-Typ-Nut-6-M4",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 1700,
      "unit": "N",
      "rule": "Taken as Rexroth's T-nut in a 6 mm slot (1700 N): a hammer nut has the same turned rhomboid body. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m4 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
