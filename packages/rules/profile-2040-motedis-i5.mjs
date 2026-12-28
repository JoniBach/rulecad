// Made from profile-2040-motedis-i5.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2040-motedis-i5.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 20x40 I-Typ Nut 5: a 20 mm aluminium profile made to match item's Line 5 (profile-2040-item-5). Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (the lip, the cavity's width, the corner radius, the hollow between the cells) is item's figure or scaled off item's drawing, and says so. It is described lying flat, so inertia_x is the smaller second moment (Motedis' Iy). The drawn outline leaves out the rounds inside the grooves.",
  "name": "profile-2040-motedis-i5",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "20 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side: \"6 Nuten\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section, 40 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, 20 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 2,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. item's figure for the section it matches",
      "kind": "community",
      "source": "profile-2040-item-5 rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-5-motedis",
      "rule": "Every face has the 5 mm I-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 15.8,
      "unit": "mm",
      "rule": "The closed hollow between the two cells is drawn on the data picture and not dimensioned: as profile-2040-item-5, scaled off item's drawing",
      "kind": "estimate",
      "source": "profile-2040-item-5 rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.3,
      "unit": "mm",
      "rule": "Centre bore, \"2×Ø4,3\" on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M5",
      "rule": "\"Der Kern eignet sich zur Aufnahme eines M5 Gewindes\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 329,
      "unit": "mm²",
      "rule": "Surface A = 3,29 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 14000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 1,40 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 51100,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 5,11 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 1400,
      "unit": "mm³",
      "rule": "Section modulus Wy = 1,40 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 2560,
      "unit": "mm³",
      "rule": "Section modulus Wx = 2,56 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.89,
      "unit": "kg/m",
      "rule": "Mass m = 0,89 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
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
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x40-I-Typ-Nut-5\", https://www.motedis.com/de/Aluprofil-20x40-I-Typ-Nut-5",
      "checked": "2026-11-15"
    }
  }
};
