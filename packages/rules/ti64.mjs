// Made from ti64.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change ti64.json, not this file, and run the script again.
export default {
  "_doc": "Titanium Ti-6Al-4V (grade 5), annealed, for analysis.",
  "name": "ti64",
  "rules": {
    "modulus": {
      "value": 113800,
      "unit": "MPa",
      "rule": "Young's modulus",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641",
      "checked": "2026-10-27"
    },
    "poisson": {
      "value": 0.342,
      "unit": "",
      "rule": "Poisson's ratio",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641",
      "checked": "2026-10-27"
    },
    "strength": {
      "value": 880,
      "unit": "MPa",
      "rule": "Tensile yield strength",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641",
      "checked": "2026-10-27"
    },
    "fatigue": {
      "value": 510,
      "unit": "MPa",
      "rule": "Fatigue strength at 10,000,000 cycles, unnotched",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 4.43,
      "unit": "g/cm³",
      "rule": "Density",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641",
      "checked": "2026-10-27"
    },
    "expansion": {
      "value": 0.0000086,
      "unit": "1/K",
      "rule": "How much it grows for each degree it warms, a share of its length: 8.6 x 10⁻⁶ /K, the mean from 0 to 100 °C",
      "kind": "community",
      "source": "ASM Aerospace Specification Metals, Titanium Ti-6Al-4V (Grade 5), Annealed, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mtp641: the figure widely quoted from that page (the page did not load on the date checked, so it was found by search, not read there)",
      "checked": "2026-11-30"
    }
  }
};
