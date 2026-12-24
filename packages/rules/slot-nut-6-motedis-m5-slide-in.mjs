// Made from slot-nut-6-motedis-m5-slide-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-motedis-m5-slide-in.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' heavy slot nut (Nutenstein schwer) for its B-type 6 mm slot, M5. Also sold in M4 and M6. Motedis gives no hold.",
  "name": "slot-nut-6-motedis-m5-slide-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-motedis",
      "rule": "Motedis' B-type 6 mm slot (slot-6-motedis), whose nuts are Rexroth's family (its nut_family is slot-6-bosch)",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "Thread M5, sold as M5",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "slide-in",
      "rule": "A block slid in from the end of the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 12,
      "unit": "mm",
      "rule": "Along the slot: 12 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein schwer Stahl B Typ Nut 6 M5 (S6BHESNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHESNM5-Drawing.pdf, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 11.2,
      "unit": "mm",
      "rule": "Across the slot: 11,2 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein schwer Stahl B Typ Nut 6 M5 (S6BHESNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHESNM5-Drawing.pdf, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3,
      "unit": "mm",
      "rule": "The body under the lips: 3,9 overall less the 0,9 step, on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein schwer Stahl B Typ Nut 6 M5 (S6BHESNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHESNM5-Drawing.pdf, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "tongue_width": {
      "value": 5.7,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening, on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein schwer Stahl B Typ Nut 6 M5 (S6BHESNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHESNM5-Drawing.pdf, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 0.9,
      "unit": "mm",
      "rule": "Height of that step, on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein schwer Stahl B Typ Nut 6 M5 (S6BHESNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHESNM5-Drawing.pdf, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "end",
      "rule": "Slid in from an open end of the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "steel",
      "rule": "Material as the product page names it",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-schwer-Stahl-B-Typ-Nut-6-M5",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 3000,
      "unit": "N",
      "rule": "Rexroth rates its sliding block in a 6 mm slot (M5) at 3000 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
