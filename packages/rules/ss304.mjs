// Made from ss304.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change ss304.json, not this file, and run the script again.
export default {
  "_doc": "Stainless steel 304, annealed, for analysis.",
  "name": "ss304",
  "rules": {
    "modulus": {
      "value": 193000,
      "unit": "MPa",
      "rule": "Young's modulus",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, AISI Type 304 Stainless Steel, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a",
      "checked": "2026-10-27"
    },
    "poisson": {
      "value": 0.29,
      "unit": "",
      "rule": "Poisson's ratio",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, AISI Type 304 Stainless Steel, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a",
      "checked": "2026-10-27"
    },
    "strength": {
      "value": 215,
      "unit": "MPa",
      "rule": "Tensile yield strength, annealed",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, AISI Type 304 Stainless Steel, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a",
      "checked": "2026-10-27"
    },
    "density": {
      "value": 8,
      "unit": "g/cm³",
      "rule": "Density",
      "kind": "spec",
      "source": "ASM Aerospace Specification Metals, AISI Type 304 Stainless Steel, material data sheet, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a",
      "checked": "2026-10-27"
    },
    "expansion": {
      "value": 0.0000173,
      "unit": "1/K",
      "rule": "How much it grows for each degree it warms, a share of its length: 17.3 x 10⁻⁶ /K, the mean from 0 to 100 °C",
      "kind": "community",
      "source": "ASM Aerospace Specification Metals, AISI Type 304 Stainless Steel, https://asm.matweb.com/search/specificmaterial.asp?bassnum=mq304a: the figure widely quoted from that page (the page did not load on the date checked, so it was found by search, not read there)",
      "checked": "2026-11-30"
    }
  }
};
