// Made from profile-2020-motedis-b6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2020-motedis-b6.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 20x20 B-Typ Nut 6: a 20 mm aluminium profile made to match Bosch Rexroth's 6 mm slot. Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (lip, cavity width, corner radius) is Rexroth's figure and marked community. Motedis names no alloy (\"Eloxiertes Aluminium\"), so the material is the alloy such profiles are usually made of, said in its rule. The drawn outline leaves out the notches round the bore and the rib at each lip's tip.",
  "name": "profile-2020-motedis-b6",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "20 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 20,
      "unit": "mm",
      "rule": "Across the section, 20 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, 20 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. Rexroth's figure for the section it matches",
      "kind": "community",
      "source": "profile-2020-bosch rule set; Motedis calls the section B-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-motedis",
      "rule": "Every face has the 6 mm B-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "Centre bore, \"Ø5,5\" on the data picture (notched, as Rexroth's)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "\"Der Kern eignet sich zur Aufnahme eines M6 Gewindes\":  the page offers M6 cut in either end",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 160,
      "unit": "mm²",
      "rule": "Surface A = 1,60 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 7000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 0,70 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 7000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 0,70 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 700,
      "unit": "mm³",
      "rule": "Section modulus Wx = 0,70 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 700,
      "unit": "mm³",
      "rule": "Section modulus Wy = 0,70 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.44,
      "unit": "kg/m",
      "rule": "Mass m = 0,44 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t66",
      "rule": "Motedis names no alloy. EN AW-6063 T66 is what European sellers of the same B-type sections print (Dold Mechatronik, KJN): an assumption until Motedis says",
      "kind": "community",
      "source": "Dold Mechatronik catalogue 2026_01_29 and KJN, as collected in the generic sets; not from Motedis",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        500,
        1000,
        1500,
        1980,
        6000
      ],
      "unit": "mm",
      "rule": "Whole bars offered on the page: 500, 1000, 1500, 1980, 6000 mm",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-20x20-B-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-20x20-B-Typ-Nut-6",
      "checked": "2026-11-15"
    }
  }
};
