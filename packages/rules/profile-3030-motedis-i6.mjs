// Made from profile-3030-motedis-i6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-3030-motedis-i6.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 30x30L I-Typ Nut 6: a 30 mm aluminium profile, light, made to match item's Line 6 (profile-3030-item-6l). Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (the cavity's width, the corner radius, the corner hollows) is item's figure or scaled off item's drawing, and says so. The drawn outline leaves out the hollow behind each lip of the light groove and the rounds in the hollows, so it comes out heavier than Motedis' figures.",
  "name": "profile-3030-motedis-i6",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 30,
      "unit": "mm",
      "rule": "30 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell: \"4 Nuten\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 30,
      "unit": "mm",
      "rule": "Across the section, 30 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 30,
      "unit": "mm",
      "rule": "Up the section, 30 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. item's figure for the section it matches",
      "kind": "community",
      "source": "profile-3030-item-6l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-motedis-i",
      "rule": "Every face has the 6 mm I-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.9,
      "unit": "mm",
      "rule": "Centre bore, \"Ø4,9\" on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "\"Der Kern eignet sich zur Aufnahme eines M6 Gewindes\"",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 3.85,
      "unit": "mm",
      "rule": "Corner hollows are drawn on the data picture and not dimensioned: as profile-3030-item-6l",
      "kind": "estimate",
      "source": "profile-3030-item-6l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.5,
      "unit": "mm",
      "rule": "The wall outside each corner hollow: as profile-3030-item-6l",
      "kind": "estimate",
      "source": "profile-3030-item-6l rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 335,
      "unit": "mm²",
      "rule": "Surface A = 3,35 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 28800,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 2,88 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 28800,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 2,88 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 1920,
      "unit": "mm³",
      "rule": "Section modulus Wx = 1,92 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 1920,
      "unit": "mm³",
      "rule": "Section modulus Wy = 1,92 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.91,
      "unit": "kg/m",
      "rule": "Mass m = 0,91 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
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
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-30x30L-I-Typ-Nut-6\", https://www.motedis.com/de/Aluprofil-30x30L-I-Typ-Nut-6",
      "checked": "2026-11-15"
    }
  }
};
