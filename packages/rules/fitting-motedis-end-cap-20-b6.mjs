// Made from fitting-motedis-end-cap-20-b6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change fitting-motedis-end-cap-20-b6.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' end cap for 20 mm B-type profiles (PTS6B20x20): a black plastic plate 20 x 20 mm with a cross that presses into the centre bore and a lug into a slot. No screws. Sizes from Motedis' drawing, the price from its shop page.",
  "name": "fitting-motedis-end-cap-20-b6",
  "part": "fitting",
  "rules": {
    "fitting_kind": {
      "value": "end-cap",
      "rule": "An end cap: covers a beam's cut end",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), product page https://www.motedis.com/de/Profilabdeckkappe-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "For 20 x 20 B-type profiles",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), product page https://www.motedis.com/de/Profilabdeckkappe-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "slot": {
      "value": "slot-6-motedis",
      "rule": "Its lug keys into the 6 mm B-type slot",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), product page https://www.motedis.com/de/Profilabdeckkappe-20-B-Typ-Nut-6; Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), drawing https://www.motedis.com/shop/products_files/Motedis_PTS6B20x20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "material": {
      "value": "plastic, black",
      "rule": "As the shop page names it (Kunststoff)",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), product page https://www.motedis.com/de/Profilabdeckkappe-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "width": {
      "value": 20,
      "unit": "mm",
      "rule": "20 x 20 mm, dimensioned on the drawing",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), drawing https://www.motedis.com/shop/products_files/Motedis_PTS6B20x20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "thickness": {
      "value": 2.5,
      "unit": "mm",
      "rule": "The plate, 2.5 mm as dimensioned on the section",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), drawing https://www.motedis.com/shop/products_files/Motedis_PTS6B20x20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "cost": {
      "value": 0.07,
      "unit": "EUR",
      "rule": "One in a pack of 100: 6.67 EUR the pack with 20% VAT (5.55 EUR without), on the date checked",
      "kind": "spec",
      "source": "Motedis, Profilabdeckkappe 20 B-Typ Nut 6 (PTS6B20x20), product page https://www.motedis.com/de/Profilabdeckkappe-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    }
  }
};
