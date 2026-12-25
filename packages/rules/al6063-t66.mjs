// Made from al6063-t66.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change al6063-t66.json, not this file, and run the script again.
export default {
  "_doc": "Aluminium alloy EN AW-6063 T66, extruded, for analysis: what framing profiles are made of. Strengths are the least EN 755-2:2016 allows for a wall of 10 mm or less, as Hydro's data sheet gives them; a maker's own profile may be stronger. No fatigue figure: the sheet gives none.",
  "name": "al6063-t66",
  "rules": {
    "modulus": {
      "value": 69000,
      "unit": "MPa",
      "rule": "Young's modulus (69 GPa, typical at 20 °C)",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "poisson": {
      "value": 0.33,
      "unit": "",
      "rule": "Poisson's ratio, worked out from the sheet's modulus of elasticity (69 GPa) and of rigidity (26 GPa): E / 2G - 1",
      "kind": "derived",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "shear_modulus": {
      "value": 26000,
      "unit": "MPa",
      "rule": "Modulus of rigidity (26 GPa, typical at 20 °C)",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "strength": {
      "value": 200,
      "unit": "MPa",
      "rule": "0.2% proof stress Rp0.2, the least EN 755-2:2016 allows in temper T66 for a wall of 10 mm or less",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "ultimate": {
      "value": 245,
      "unit": "MPa",
      "rule": "Tensile strength Rm, the least EN 755-2:2016 allows in temper T66 for a wall of 10 mm or less",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "density": {
      "value": 2.7,
      "unit": "g/cm³",
      "rule": "Density (typical at 20 °C)",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-15"
    },
    "expansion": {
      "value": 0.0000235,
      "unit": "1/K",
      "rule": "How much it grows for each degree it warms, a share of its length: 23.5 x 10⁻⁶ /K, EN AW-6063's coefficient of linear expansion",
      "kind": "spec",
      "source": "Hydro, Technical datasheet, Extruded products, Alloy EN AW-6063, Rev.4 03/2023, page 2, coefficient of linear expansion (typical at 20 °C), https://hydro.com/globalassets/08-about-hydro/hydro-worldwide/austria/nenzing/alloy-data-sheets/hydro-en-aw-6063.pdf",
      "checked": "2026-11-30"
    }
  }
};
