// Made from pla.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change pla.json, not this file, and run the script again.
export default {
  "_doc": "Bambu Lab PLA Basic, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). What the maker's sheet gives is all taken from its edition V3.0. The sheet's specimens were printed solid, then annealed and dried at 55 °C for 8 hours before testing: a part straight off the printer is neither, and the sheet does not say how much weaker or softer it may be. Low and high are the sheet's own spread either side. Printed values vary with the printer, settings and spool: measure your own (the lever bench does) and record it as kind measured.",
  "name": "pla",
  "rules": {
    "modulus": {
      "value": 2580,
      "low": 2360,
      "high": 2800,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), ± 220, dry and annealed",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 527, GB/T 1040), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
    },
    "modulus_z": {
      "value": 2060,
      "low": 1890,
      "high": 2230,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), ± 170, dry and annealed",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 527, GB/T 1040), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
    },
    "strength": {
      "value": 35,
      "low": 31,
      "high": 39,
      "unit": "MPa",
      "rule": "Tensile strength along the layers (x-y), ± 4, dry and annealed",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 527, GB/T 1040), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
    },
    "strength_z": {
      "value": 31,
      "low": 28,
      "high": 34,
      "unit": "MPa",
      "rule": "Tensile strength across the layers (z), ± 3, dry and annealed: a part pulled across its layers, and a printed bolt standing on its head, take this before the strength along them",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 527, GB/T 1040), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
    },
    "poisson": {
      "value": 0.36,
      "unit": "",
      "rule": "Poisson's ratio (Bambu publish none)",
      "kind": "estimate",
      "source": "Typical for PLA; Farah, Anderson, Langer (2016), Physical and mechanical properties of PLA, Advanced Drug Delivery Reviews 107",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 1.24,
      "unit": "g/cm³",
      "rule": "Density of the filament",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 1183), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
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
      "value": 57,
      "unit": "degC",
      "rule": "Heat deflection temperature, ISO 75 at 0.45 MPa, annealed: where a part under a little load starts to creep",
      "kind": "spec",
      "source": "Bambu Lab PLA Basic technical data sheet V3.0, page 2 (ISO 75 at 0.45 MPa), https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf",
      "checked": "2026-12-28"
    },
    "cost": {
      "value": 13.99,
      "unit": "EUR/kg",
      "rule": "What a kilogram of it costs, so a printed part's cost can stand beside a bought one's: Bambu Lab PLA Basic as a 1 kg refill, 13.99 EUR with VAT on its EU store on the date checked (a spool with it costs 3 EUR more). Another maker's or shop's will differ: set your own",
      "kind": "spec",
      "source": "Bambu Lab EU store, PLA Basic filament page, https://eu.store.bambulab.com/products/pla-basic-filament",
      "checked": "2026-11-17"
    }
  }
};
