// Made from s275.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change s275.json, not this file, and run the script again.
export default {
  "_doc": "Structural steel S275 (EN 10025-2), for analysis.",
  "name": "s275",
  "rules": {
    "modulus": {
      "value": 210000,
      "unit": "MPa",
      "rule": "Young's modulus",
      "kind": "spec",
      "source": "EN 1993-1-1, 3.2.6",
      "checked": "2026-10-27"
    },
    "poisson": {
      "value": 0.3,
      "unit": "",
      "rule": "Poisson's ratio",
      "kind": "spec",
      "source": "EN 1993-1-1, 3.2.6",
      "checked": "2026-10-27"
    },
    "strength": {
      "value": 275,
      "unit": "MPa",
      "rule": "Yield strength, up to 16 mm thick",
      "kind": "spec",
      "source": "EN 10025-2",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 7.85,
      "unit": "g/cm³",
      "rule": "Density",
      "kind": "spec",
      "source": "EN 1991-1-1, table A.4",
      "checked": "2026-10-27"
    },
    "expansion": {
      "value": 0.000012,
      "unit": "1/K",
      "rule": "How much it grows for each degree it warms, a share of its length: 12 x 10⁻⁶ /K, the figure the code gives for structural steel up to 100 °C",
      "kind": "spec",
      "source": "EN 1993-1-1, 3.2.6",
      "checked": "2026-11-30"
    }
  }
};
