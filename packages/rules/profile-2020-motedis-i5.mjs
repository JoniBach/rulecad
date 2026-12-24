// Made from profile-2020-motedis-i5.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2020-motedis-i5.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 20x20 I-Typ Nut 5: a 20 mm aluminium profile made to match item's Line 5 (profile-2020-item-5). Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (the lip, the cavity's width, the corner radius) is item's figure or scaled off item's drawing, and says so. The drawn outline leaves out the rounds inside the grooves.",
  "name": "profile-2020-motedis-i5",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "20 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell: \"4 Nuten\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 20,
      "unit": "mm",
      "rule": "Across the section, 20 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, 20 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 2,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. item's figure for the section it matches",
      "kind": "community",
      "source": "profile-2020-item-5 rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-5-motedis",
      "rule": "Every face has the 5 mm I-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.3,
      "unit": "mm",
      "rule": "Centre bore, \"Ø4,3\" on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M5",
      "rule": "\"Der Kern eignet sich zur Aufnahme eines M5 Gewindes\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 182,
      "unit": "mm²",
      "rule": "Surface A = 1,82 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 7400,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 0,74 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 7400,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 0,74 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 740,
      "unit": "mm³",
      "rule": "Section modulus Wx = 0,74 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 740,
      "unit": "mm³",
      "rule": "Section modulus Wy = 0,74 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.49,
      "unit": "kg/m",
      "rule": "Mass m = 0,49 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t66",
      "rule": "Motedis names no alloy. EN AW-6063 T66 is what European sellers of such sections print (Dold Mechatronik, KJN): an assumption until Motedis says",
      "kind": "community",
      "source": "Dold Mechatronik catalogue 2026_01_29 and KJN, as in /generic sets; not from Motedis",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x20-I-Typ-Nut-5",
      "checked": "2026-11-15"
    }
  }
};
