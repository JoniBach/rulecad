// Made from asa-polylite.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change asa-polylite.json, not this file, and run the script again.
export default {
  "_doc": "Polymaker PolyLite ASA, printed, for analysis: a second maker's figures beside asa (Bambu Lab ASA), so a design can be checked against either or see the spread between makers. Stiffness and strength along the layers (x-y) and across them (z); low and high are the sheet's own spread either side.",
  "name": "asa-polylite",
  "rules": {
    "modulus": {
      "value": 2379,
      "low": 2222,
      "high": 2536,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), ± 157",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 527, GB/T 1040), https://cdn.shopify.com/s/files/1/0548/7299/7945/files/PolyLite_ASA_TDS_EN_V5.4.pdf",
      "checked": "2026-11-25"
    },
    "modulus_z": {
      "value": 1965,
      "low": 1829,
      "high": 2101,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), ± 136",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength": {
      "value": 43.8,
      "low": 43,
      "high": 44.6,
      "unit": "MPa",
      "rule": "Tensile strength along the layers (x-y), ± 0.8",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength_z": {
      "value": 32,
      "low": 30.2,
      "high": 33.8,
      "unit": "MPa",
      "rule": "Tensile strength across the layers (z), ± 1.8",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "poisson": {
      "value": 0.35,
      "unit": "",
      "rule": "Poisson's ratio (Polymaker publish none): an estimate for a printed amorphous plastic, as the kit takes PLA's (0.36) and PETG's (0.38)",
      "kind": "estimate",
      "source": "An estimate of @rulecad/rules: no maker's data sheet gives one",
      "checked": "2026-11-25"
    },
    "density": {
      "value": 1.13,
      "unit": "g/cm³",
      "rule": "Density of the filament, at 23 °C",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 1183, GB/T 1033)",
      "checked": "2026-11-25"
    },
    "expansion": {
      "value": 0.00009,
      "unit": "1/K",
      "rule": "How much a print in it grows for each degree it warms, a share of its length: about 90 x 10⁻⁶ /K, the middle of ABS's 72 to 108. Printed parts vary with their layers and infill: measure your own where it matters",
      "kind": "estimate",
      "source": "The ABS and ASA sheets give none (Polymaker PolyLite ABS and ASA, Bambu Lab ASA). Engineering ToolBox's table of linear expansion coefficients gives ABS 72 to 108 x 10⁻⁶ /K, https://www.engineeringtoolbox.com/linear-expansion-coefficients-d_95.html; ASA, made alike with an acrylic rubber, is taken the same",
      "checked": "2026-11-30"
    },
    "softening": {
      "value": 103,
      "unit": "degC",
      "rule": "Heat deflection temperature, ISO 75 at 0.45 MPa: where a part under a little load starts to creep",
      "kind": "spec",
      "source": "Polymaker PolyLite ASA technical data sheet V5.4 (ISO 75)",
      "checked": "2026-11-25"
    }
  }
};
