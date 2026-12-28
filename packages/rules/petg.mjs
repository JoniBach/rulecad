// Made from petg.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change petg.json, not this file, and run the script again.
export default {
  "_doc": "Bambu Lab PETG HF, printed, for analysis: stiffness and strength along the layers (x-y) and across them (z). Printed values vary with the printer, settings and spool: measure your own (the lever bench does) and record it as kind measured.",
  "name": "petg",
  "rules": {
    "modulus": {
      "value": 1810,
      "low": 1620,
      "high": 2000,
      "unit": "MPa",
      "rule": "Young's modulus along the layers (x-y), ± 190",
      "kind": "spec",
      "source": "Bambu Lab PETG HF technical data sheet V1.0 (ISO 527), https://store.bblcdn.com/3a230e260a3a47c2b0db0156e07eef91.pdf",
      "checked": "2026-10-27"
    },
    "modulus_z": {
      "value": 1540,
      "low": 1410,
      "high": 1670,
      "unit": "MPa",
      "rule": "Young's modulus across the layers (z), ± 130",
      "kind": "spec",
      "source": "Bambu Lab PETG HF technical data sheet V1.0 (ISO 527)",
      "checked": "2026-10-27"
    },
    "strength": {
      "value": 34,
      "low": 30,
      "high": 38,
      "unit": "MPa",
      "rule": "Tensile strength along the layers (x-y), ± 4",
      "kind": "spec",
      "source": "Bambu Lab PETG HF technical data sheet V1.0 (ISO 527)",
      "checked": "2026-10-27"
    },
    "strength_z": {
      "value": 23,
      "low": 19,
      "high": 27,
      "unit": "MPa",
      "rule": "Tensile strength across the layers (z), ± 4",
      "kind": "spec",
      "source": "Bambu Lab PETG HF technical data sheet V1.0 (ISO 527)",
      "checked": "2026-10-27"
    },
    "poisson": {
      "value": 0.38,
      "unit": "",
      "rule": "Poisson's ratio (Bambu publish none)",
      "kind": "estimate",
      "source": "Typical for PETG; printed parts vary",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 1.27,
      "unit": "g/cm³",
      "rule": "Density of PETG",
      "kind": "estimate",
      "source": "Typical for PETG (1.23 to 1.29 g/cm³ across makers' data sheets)",
      "checked": "2026-10-27"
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
      "value": 69,
      "unit": "degC",
      "rule": "Heat deflection temperature, ISO 75 at 0.45 MPa: where a part under a little load starts to creep",
      "kind": "spec",
      "source": "Bambu PETG HF technical data, ISO 75 at 0.45 MPa, https://bambulab.com/hu/filament/guide",
      "checked": "2026-11-08"
    },
    "cost": {
      "value": 12.99,
      "unit": "EUR/kg",
      "rule": "What a kilogram of it costs, so a printed part's cost can stand beside a bought one's: Bambu Lab PETG Basic as a 1 kg refill, 12.99 EUR with VAT on its EU store on the date checked (a spool with it costs 3 EUR more). Another maker's or shop's will differ: set your own",
      "kind": "spec",
      "source": "Bambu Lab EU store, PETG Basic filament page, https://eu.store.bambulab.com/products/petg-basic",
      "checked": "2026-11-17"
    }
  }
};
