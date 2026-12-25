// Made from al6061.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change al6061.json, not this file, and run the script again.
export default {
  "_doc": "Aluminium alloy 6061-T6, for analysis.",
  "name": "al6061",
  "rules": {
    "modulus": {
      "value": 68900,
      "unit": "MPa",
      "rule": "Young's modulus",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6",
      "checked": "2026-10-27"
    },
    "poisson": {
      "value": 0.33,
      "unit": "",
      "rule": "Poisson's ratio",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6",
      "checked": "2026-10-27"
    },
    "strength": {
      "value": 276,
      "unit": "MPa",
      "rule": "Tensile yield strength",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6",
      "checked": "2026-10-27"
    },
    "fatigue": {
      "value": 96.5,
      "unit": "MPa",
      "rule": "Fatigue strength at 500,000,000 cycles (completely reversed, R. R. Moore test)",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 2.7,
      "unit": "g/cm³",
      "rule": "Density",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6",
      "checked": "2026-10-27"
    },
    "expansion": {
      "value": 0.0000236,
      "unit": "1/K",
      "rule": "How much it grows for each degree it warms, a share of its length: 23.6 x 10⁻⁶ /K, the mean from 20 to 100 °C",
      "kind": "community",
      "source": "ASM Aerospace Specification Metals, Aluminum 6061-T6, https://asm.matweb.com/search/specificmaterial.asp?bassnum=ma6061t6: the figure widely quoted from that page (the page did not load on the date checked, so it was found by search, not read there)",
      "checked": "2026-11-30"
    }
  }
};
