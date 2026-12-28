// Made from slot-nut-10-motedis-m4-roll-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-10-motedis-m4-roll-in.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' slot nut with a spring (Nutenstein mit Feder) for its B-type 10 mm slot, M4. Sold as M4, M5, M6 and M8, each drawn with the same body. Motedis gives no hold.",
  "name": "slot-nut-10-motedis-m4-roll-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-10-bosch",
      "rule": "Motedis' B-type 10 mm slot, which is Rexroth's (slot-10-bosch): Motedis sells B-type profiles to Rexroth's dimensions",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "thread": {
      "value": "M4",
      "rule": "Thread M4, sold as M4, M5, M6, M8",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "nut_kind": {
      "value": "roll-in",
      "rule": "Swivelled in through the opening after assembly; a leaf spring holds it in an upright beam",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "length": {
      "value": 20,
      "unit": "mm",
      "rule": "Along the slot: 20 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "width": {
      "value": 14,
      "unit": "mm",
      "rule": "Across the slot: 14 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "height": {
      "value": 5.3,
      "unit": "mm",
      "rule": "The body under the lips: 5,3 on the drawing (its leaf spring reaches 11,7 below the tongue's top)",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "tongue_width": {
      "value": 9.9,
      "unit": "mm",
      "rule": "Width of the step that stands in the opening: 9,9 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "tongue_height": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Height of that step: 1,5 on the drawing",
      "kind": "spec",
      "source": "Motedis, Nutenstein mit Feder B Typ Nut 10 M4 (S10BSSNM4), drawing https://www.motedis.com/shop/products_files/Motedis_S10BSSNM4-Drawing_2.pdf, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Put in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "material": {
      "value": "metal (Motedis names no grade)",
      "rule": "Material as the product page names it",
      "kind": "community",
      "source": "Motedis, product page https://www.motedis.com/de/Nutenstein-mit-Feder-B-Typ-Nut-10-M4",
      "checked": "2026-11-25"
    },
    "hold": {
      "value": 2200,
      "unit": "N",
      "rule": "Rexroth rates its swivel-in block with a spring in an 8 mm slot (M8) at 2200 N, taken here for the larger 10 mm nut as the lower bound. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m4 thread set (ISO 898-1)",
      "checked": "2026-11-25"
    }
  }
};
