// Made from profile-4080-motedis-i8.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4080-motedis-i8.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 40x80L I-Typ Nut 8: a 40 mm aluminium profile, light, made to match item's Line 8 (profile-4080-item-8l). Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (the lip, the cavity's width, the corner radius, the hollows) is item's figure or scaled off item's drawing, and says so. It is described lying flat, so inertia_x is the smaller second moment (Motedis' Iy). The drawn outline leaves out the hollow behind each lip of the light groove, the rounded mouths and the rounds in the hollows, so it comes out heavier than Motedis' figures.",
  "name": "profile-4080-motedis-i8",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "40 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side: \"6 Nuten\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 80,
      "unit": "mm",
      "rule": "Across the section, 80 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section, 40 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 4,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. item's figure for the section it matches",
      "kind": "community",
      "source": "profile-4080-item-8l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-motedis-i",
      "rule": "Every face has the 8 mm I-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 36,
      "unit": "mm",
      "rule": "The closed hollow between the two cells is drawn on the data picture and not dimensioned: as profile-4080-item-8l, scaled off item's drawing",
      "kind": "estimate",
      "source": "profile-4080-item-8l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 17.4,
      "unit": "mm",
      "rule": "How far the hollow keeps its full width: as profile-4080-item-8l",
      "kind": "estimate",
      "source": "profile-4080-item-8l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 6.8,
      "unit": "mm",
      "rule": "Centre bore, \"2×Ø6,8\" on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M8",
      "rule": "\"Der Kern eignet sich zur Aufnahme eines M8 Gewindes\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 6.4,
      "unit": "mm",
      "rule": "Corner hollows are drawn on the data picture and not dimensioned: as profile-4080-item-8l",
      "kind": "estimate",
      "source": "profile-4080-item-8l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.8,
      "unit": "mm",
      "rule": "The wall outside each corner hollow: as profile-4080-item-8l",
      "kind": "estimate",
      "source": "profile-4080-item-8l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 1138,
      "unit": "mm²",
      "rule": "Surface A = 11,38 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 166000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 16,60 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 695400,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 69,54 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 8300,
      "unit": "mm³",
      "rule": "Section modulus Wy = 8,30 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 17380,
      "unit": "mm³",
      "rule": "Section modulus Wx = 17,38 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 3.04,
      "unit": "kg/m",
      "rule": "Mass m = 3,04 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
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
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x80L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x80L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    }
  }
};
