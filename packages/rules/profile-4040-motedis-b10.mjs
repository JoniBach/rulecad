// Made from profile-4040-motedis-b10.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4040-motedis-b10.json, not this file, and run the script again.
export default {
  "_doc": "Motedis Aluprofil 40x40 B-Typ Nut 10: a 40 mm aluminium profile made to match Bosch Rexroth's 10 mm slot. Outer size, opening, slot depth, bore and the section figures are from Motedis' own data picture; what it does not print (lip, cavity width, corner radius, the corner hollows) is Rexroth's figure and marked community. Motedis names no alloy (\"Eloxiertes Aluminium\"), so the material is the alloy such profiles are usually made of, said in its rule. The drawn outline leaves out the true shape of the corner hollows, the bore's square form with its notches and the steps on the lips, so it comes out about a tenth heavier than Motedis' figures.",
  "name": "profile-4040-motedis-b10",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted profile",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "40 mm between slots",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section, 40 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section, 40 on the data picture",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners: Motedis prints none. Rexroth's figure for the section it matches",
      "kind": "community",
      "source": "profile-4040-bosch-l rule set; Motedis calls the section B-type",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-10-motedis",
      "rule": "Every face has the 10 mm B-type slot",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 10,
      "unit": "mm",
      "rule": "Centre bore, \"Ø10\" on the data picture (notched, as Rexroth's)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M12",
      "rule": "\"Kern 10mm für Gewinde M12\":  the page offers M12 cut in either end",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 7,
      "unit": "mm",
      "rule": "Corner hollows are drawn on the data picture and not dimensioned: as profile-4040-bosch-l, a square of about the hollow's area",
      "kind": "estimate",
      "source": "profile-4040-bosch-l rule set",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.5,
      "unit": "mm",
      "rule": "The wall outside each corner hollow: as profile-4040-bosch-l",
      "kind": "estimate",
      "source": "profile-4040-bosch-l rule set",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 560,
      "unit": "mm²",
      "rule": "Surface A = 5,60 cm²",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 90000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Ix = 9,00 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 90000,
      "unit": "mm⁴",
      "rule": "Moment of inertia Iy = 9,00 cm⁴",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 4500,
      "unit": "mm³",
      "rule": "Section modulus Wx = 4,50 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 4500,
      "unit": "mm³",
      "rule": "Section modulus Wy = 4,50 cm³",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 1.5,
      "unit": "kg/m",
      "rule": "Mass m = 1,50 kg/m",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "anodised aluminium",
      "rule": "All the page says of the material: \"Material: Eloxiertes Aluminium\". No alloy or temper is named",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t66",
      "rule": "Motedis names no alloy. EN AW-6063 T66 is what European sellers of the same B-type sections print (Dold Mechatronik, KJN): an assumption until Motedis says",
      "kind": "community",
      "source": "Dold Mechatronik catalogue 2026_01_29 and KJN, as collected in the generic sets; not from Motedis",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 1980,
      "unit": "mm",
      "rule": "Cut to length up to 1980 mm (longer as a whole bar)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40-B-Typ-Nut-10\", https://www.motedis.com/de/Aluprofil-40x40-B-Typ-Nut-10",
      "checked": "2026-11-15"
    }
  }
};
