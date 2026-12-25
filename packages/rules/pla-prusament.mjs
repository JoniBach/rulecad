// Made from pla-prusament.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change pla-prusament.json, not this file, and run the script again.
export default {
  "_doc": "Prusament PLA (Prusa Polymers), printed, for analysis: a second maker's figures beside pla (Bambu Lab PLA Basic), so a design can be checked against either or see the spread between makers. Along the layers is the sheet's horizontal (flat) specimen; across them its vertical z-axis one, standing. The strengths are tensile yield strengths. low and high are the sheet's own spread either side.",
  "name": "pla-prusament",
  "rules": {
    "modulus": {
      "value": 2200,
      "low": 2100,
      "high": 2300,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), the flat specimen, ± 100",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0, 2018-09-20 (ISO 527-1; specimens printed on an Original Prusa i3 MK3, 0.2 mm layers, 100% infill, 215 °C), https://cdn.shopify.com/s/files/1/1745/6181/files/PRUSA_PLA_TechSheet_ENG.pdf",
      "checked": "2026-11-25"
    },
    "modulus_z": {
      "value": 2300,
      "low": 2200,
      "high": 2400,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), the standing specimen, ± 100: the sheet gives it no lower than along them",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0 (ISO 527-1)",
      "checked": "2026-11-25"
    },
    "strength": {
      "value": 50.8,
      "low": 48.4,
      "high": 53.2,
      "unit": "MPa",
      "rule": "Tensile yield strength along the layers (x-y), the flat specimen (59.3 ± 1.9 on its edge), ± 2.4",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0 (ISO 527-1)",
      "checked": "2026-11-25"
    },
    "strength_z": {
      "value": 37.6,
      "low": 33.6,
      "high": 41.6,
      "unit": "MPa",
      "rule": "Tensile yield strength across the layers (z), the standing specimen, ± 4",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0 (ISO 527-1)",
      "checked": "2026-11-25"
    },
    "poisson": {
      "value": 0.36,
      "unit": "",
      "rule": "Poisson's ratio (Prusa publish none): taken as the kit's pla, an estimate",
      "kind": "estimate",
      "source": "Typical for PLA, as the kit's pla: Farah, Anderson, Langer (2016), Physical and mechanical properties of PLA",
      "checked": "2026-11-25"
    },
    "density": {
      "value": 1.24,
      "unit": "g/cm³",
      "rule": "Density of the filament (specific gravity)",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0 (ISO 1183)",
      "checked": "2026-11-25"
    },
    "expansion": {
      "value": 0.000068,
      "unit": "1/K",
      "rule": "How much a print in it grows for each degree it warms, a share of its length: about 68 x 10⁻⁶ /K, unfilled PLA's as commonly given. Printed parts vary with their layers and infill: measure your own where it matters",
      "kind": "estimate",
      "source": "Bambu Lab's and Prusament's PLA sheets give none. Published figures for PLA spread from 41 x 10⁻⁶ (a generic PLA filament sheet, ASTM E832, hosted by Harvard's 3D printing lab: https://3dp.seas.harvard.edu/files/2023/01/PLAMDS.pdf) to about 70; the higher end is taken, so a warm frame's growth is not understated",
      "checked": "2026-11-30"
    },
    "softening": {
      "value": 55,
      "unit": "degC",
      "rule": "Heat deflection temperature, ISO 75 at 0.45 MPa: where a part under a little load starts to creep",
      "kind": "spec",
      "source": "Prusament PLA technical data sheet version 1.0 (ISO 75)",
      "checked": "2026-11-25"
    }
  }
};
