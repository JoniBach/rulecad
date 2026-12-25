// Made from tpu.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change tpu.json, not this file, and run the script again.
export default {
  "_doc": "Bambu Lab TPU 95A, printed, for analysis: a rubber (Shore 95A) for hinges, folds and soft springs. Its stiffness and strength along the layers (x-y) and across them (z) are the maker's data sheet's, each with its own spread; its strain at break is several hundred percent. A rubber is far from linear: the modulus is its small-strain stiffness, and flex_strain is the strain a flexure in it is sized to, an estimate. Printed values vary with the printer, settings and spool: measure your own and record it as kind measured.",
  "name": "tpu",
  "rules": {
    "modulus": {
      "value": 9.2,
      "low": 8.8,
      "high": 9.6,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), ± 0.4",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 527, GB/T 1040), as hosted by a reseller: https://cdn.shopify.com/s/files/1/0645/5876/0155/files/Bambu_TPU_95A_Technical_Data_Sheet.pdf",
      "checked": "2026-11-25"
    },
    "modulus_z": {
      "value": 7.8,
      "low": 7.3,
      "high": 8.3,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), ± 0.5",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength": {
      "value": 29.6,
      "low": 29,
      "high": 30.2,
      "unit": "MPa",
      "rule": "Tensile strength along the layers (x-y), ± 0.6",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "strength_z": {
      "value": 23.2,
      "low": 22.7,
      "high": 23.7,
      "unit": "MPa",
      "rule": "Tensile strength across the layers (z), ± 0.5",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 527, GB/T 1040)",
      "checked": "2026-11-25"
    },
    "elongation": {
      "value": 7,
      "rule": "Strain at break along the layers (x-y), as a fraction: more than 700% (across the layers, more than 500%)",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 527, GB/T 1040), breaking elongation rate",
      "checked": "2026-11-25"
    },
    "stress_100": {
      "value": 15.5,
      "low": 14.8,
      "high": 16.2,
      "unit": "MPa",
      "rule": "A second maker's 95A TPU: the stress at 100% strain along the layers, ± 0.7. Its curve bends over past it (19.9 MPa at 200%, 23.0 at 300%, 24.2 at 400%), so the rubber is far from linear there",
      "kind": "spec",
      "source": "Polymaker PolyFlex TPU95-HF technical data sheet V5.5 (ISO 37, GB/T 528), https://polymaker.com/wp-content/uploads/TDS_Polymaker_PolyFlex-TPU95-HF_V5.5_2025-12-29_EN.pdf",
      "checked": "2026-11-25"
    },
    "flex_strain": {
      "value": 0.25,
      "rule": "The strain a flexure in TPU is sized to, as a fraction (25%): an estimate. Neither data sheet gives a fatigue or set limit; this is a quarter of the 100% strain past which the second maker's curve bends over (stress_100), so a fold that stays under it bends where the rubber is still near its small-strain stiffness and springs back. Strength over modulus, 3.2, is no guide for a rubber. Measure your own fold's set after many cycles",
      "kind": "estimate",
      "source": "An estimate from the two data sheets' curves (stress_100 above); no published fatigue limit found",
      "checked": "2026-11-25"
    },
    "poisson": {
      "value": 0.48,
      "unit": "",
      "rule": "Poisson's ratio (Bambu publish none): an estimate for a rubber, which keeps its volume as it stretches (0.5 would be exactly so)",
      "kind": "estimate",
      "source": "Not on either data sheet; a rubber's is near 0.5",
      "checked": "2026-11-25"
    },
    "density": {
      "value": 1.2,
      "unit": "g/cm³",
      "rule": "Density of Bambu Lab TPU 95A (the second maker's TPU95-HF: 1.16)",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0 (ISO 1183)",
      "checked": "2026-11-25"
    },
    "expansion": {
      "value": 0.00015,
      "unit": "1/K",
      "rule": "How much a print in it grows for each degree it warms, a share of its length: about 150 x 10⁻⁶ /K, a rubber's. Printed parts vary with their layers and infill: measure your own where it matters",
      "kind": "estimate",
      "source": "Bambu Lab's TPU 95A sheet gives none, nor a table the kit has read: thermoplastic polyurethane rubbers are commonly given 100 to 200 x 10⁻⁶ /K, and the middle is taken. A working figure of @rulecad/rules",
      "checked": "2026-11-30"
    },
    "overhang": {
      "value": 70,
      "unit": "deg",
      "rule": "The steepest overhang the maker says TPU 95A prints at, about 70 degrees",
      "kind": "spec",
      "source": "Bambu Lab TPU 95A technical data sheet V3.0, recommended printing settings: max overhang angle about 70°",
      "checked": "2026-11-25"
    }
  }
};
