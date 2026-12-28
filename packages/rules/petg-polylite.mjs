// Made from petg-polylite.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change petg-polylite.json, not this file, and run the script again.
export default {
  "_doc": "Polymaker PolyLite PETG, printed, for analysis: a second maker's figures beside petg (Bambu Lab PETG HF), so a design can be checked against either or see the spread between makers. Stiffness and strength along the layers (x-y) and across them (z); low and high are the sheet's own spread either side.",
  "name": "petg-polylite",
  "rules": {
    "modulus": {
      "value": 2116.8,
      "low": 2048.7,
      "high": 2184.9,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), ± 68.1",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 527, GB/T 1040; specimens printed at 240 °C, 100% infill), https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_PETG_TDS_EN_V5.4.pdf",
      "checked": "2026-11-25"
    },
    "modulus_z": {
      "value": 1898.7,
      "low": 1800.2,
      "high": 1997.2,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), ± 98.5",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength": {
      "value": 50.8,
      "low": 49.9,
      "high": 51.7,
      "unit": "MPa",
      "rule": "Tensile strength along the layers (x-y), ± 0.9",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength_z": {
      "value": 42.8,
      "low": 40,
      "high": 45.6,
      "unit": "MPa",
      "rule": "Tensile strength across the layers (z), ± 2.8",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "poisson": {
      "value": 0.38,
      "unit": "",
      "rule": "Poisson's ratio (Polymaker publish none): taken as the kit's petg, an estimate",
      "kind": "estimate",
      "source": "Typical for PETG, as the kit's petg",
      "checked": "2026-11-25"
    },
    "density": {
      "value": 1.25,
      "unit": "g/cm³",
      "rule": "Density of the filament, at 23 °C",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 1183, GB/T 1033)",
      "checked": "2026-11-25"
    },
    "expansion": {
      "value": 0.00006,
      "unit": "1/K",
      "rule": "How much a print in it grows for each degree it warms, a share of its length: about 60 x 10⁻⁶ /K, PET's. Printed parts vary with their layers and infill: measure your own where it matters",
      "kind": "estimate",
      "source": "The PETG sheets give none (Bambu Lab PETG HF, Polymaker PolyLite PETG). Engineering ToolBox's table of linear expansion coefficients gives PET 59.4 x 10⁻⁶ /K, https://www.engineeringtoolbox.com/linear-expansion-coefficients-d_95.html; PETG, its glycol copolymer, is taken alike",
      "checked": "2026-11-30"
    },
    "softening": {
      "value": 78,
      "unit": "degC",
      "rule": "Heat deflection temperature, ISO 75 at 0.45 MPa: where a part under a little load starts to creep",
      "kind": "spec",
      "source": "Polymaker PolyLite PETG technical data sheet V5.4 (ISO 75)",
      "checked": "2026-11-25"
    }
  }
};
