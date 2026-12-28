// Made from gt2-belt-6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change gt2-belt-6.json, not this file, and run the script again.
export default {
  "_doc": "A GT2 (2MGT) timing belt, 6 mm wide, from Gates's figures for its PowerGrip GT3 2MGT belt, which runs in GT2 sprockets. Unbranded hobby GT2 belt, which is what is usually bought, shares the pitch and profile but its cord is unknown, so its stiffness is community until measured: the only published test found (Wang et al., Robotics 2018, doi 10.3390/robotics7040075) could not be read here. Stiffness is the tension for a strain, the Gates figure: use it as stretch = tension * length / stiffness.",
  "name": "gt2-belt-6",
  "part": "belt",
  "rules": {
    "pitch": {
      "value": 2,
      "unit": "mm",
      "rule": "Tooth pitch",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "width": {
      "value": 6,
      "unit": "mm",
      "rule": "Belt width (Gates stocks 4, 6, 9 and 12 mm)",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "pitch_line_offset": {
      "value": 0.254,
      "unit": "mm",
      "rule": "From the pitch diameter to the outside of the teeth, each side: half of Gates's pitch minus outside diameter on a 20 tooth sprocket, (0.501 - 0.481) / 2 in",
      "kind": "community",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-20S-06",
      "checked": "2026-11-09"
    },
    "stiffness": {
      "value": 16903,
      "unit": "N/strain",
      "rule": "Tension per unit strain of the 6 mm belt: Gates gives 3.8 lb for 0.1% elongation (fibreglass cord)",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "stiffness_per_width": {
      "value": 2817,
      "unit": "N/strain/mm",
      "rule": "The same per mm of belt width: Gates gives 2.6 lb at 4 mm, 3.8 lb at 6 mm, 5.7 lb at 9 mm for 0.1% elongation",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "rated_tension": {
      "value": 173,
      "unit": "N",
      "rule": "Rated working tension (Ta), 39 lb on 14 to 45 grooves, 38 lb on 12",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "breaking_strength": {
      "value": 556,
      "unit": "N",
      "rule": "Minimum breaking strength, 125 lb",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table 6, long-length belting, LL2MGT06",
      "checked": "2026-11-09"
    },
    "min_static_tension": {
      "value": 9.3,
      "unit": "N",
      "rule": "Minimum static tension per span, 2.1 lb",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, engineering section, Tst table",
      "checked": "2026-11-09"
    },
    "min_inside_idler_grooves": {
      "value": 12,
      "unit": "teeth",
      "rule": "Smallest toothed idler running inside the belt",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table of minimum idlers",
      "checked": "2026-11-09"
    },
    "min_backside_idler_diameter": {
      "value": 12.7,
      "unit": "mm",
      "rule": "Smallest idler on the belt's back, 0.50 in",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table of minimum idlers",
      "checked": "2026-11-09"
    },
    "min_flat_idler_diameter": {
      "value": 25.4,
      "unit": "mm",
      "rule": "Smallest smooth idler inside the belt, on its teeth, 1.00 in. A hobby 18 mm smooth idler is under this if it runs on the teeth, so run it on the back",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Table of minimum idlers",
      "checked": "2026-11-09"
    }
  }
};
