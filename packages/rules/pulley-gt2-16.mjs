// Made from pulley-gt2-16.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change pulley-gt2-16.json, not this file, and run the script again.
export default {
  "_doc": "A 16 tooth GT2 pulley for 6 mm belt with a 5 mm bore, the hobby part: community until measured (listings give 12.5 to 14 mm rims and 14 to 16 mm width). Pitch and tooth diameters are Gates's: variant gates-2MR-16S-06 is Gates's own sprocket, stocked with a 3/16 in plain bore.",
  "name": "pulley-gt2-16",
  "part": "pulley",
  "variants": {
    "gates-2MR-16S-06": {
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-10",
      "values": {
        "outer_diameter": 14.73,
        "body_width": 14.27,
        "bore": 4.78
      }
    }
  },
  "rules": {
    "teeth": {
      "value": 16,
      "unit": "teeth",
      "rule": "Grooves",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-09"
    },
    "pitch": {
      "value": 2,
      "unit": "mm",
      "rule": "Tooth pitch",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-09"
    },
    "pitch_diameter": {
      "value": 10.19,
      "unit": "mm",
      "rule": "Pitch diameter, 0.401 in on Gates's table; teeth * pitch / pi",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-09"
    },
    "tooth_diameter": {
      "value": 9.68,
      "unit": "mm",
      "rule": "Across the teeth, 0.381 in on Gates's table (the hobby pulley measures the same)",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-09"
    },
    "belt_width": {
      "value": 6,
      "unit": "mm",
      "rule": "The 6 mm belt",
      "kind": "spec",
      "source": "Gates Light Power and Precision Belt Drive Design Manual, copy at https://www.maxiparts.com.au/Documents/Supplier/Gates/light-power-and-precision-manual.pdf, Sprocket Specification Tables, 2mm pitch, 2MR-16S-06",
      "checked": "2026-11-09"
    },
    "bore": {
      "value": 5,
      "unit": "mm",
      "rule": "Bore of the hobby pulley: a NEMA 17 shaft",
      "kind": "community",
      "source": "123-3D GT2 16 tooth 5 mm bore pulley, https://www.123-3d.ie/123-3D-GT2-timing-belt-pulley-16-teeth-6mm-belt-5mm-bore-GT2-16T-W6-B5-i4767.html",
      "checked": "2026-11-09"
    },
    "outer_diameter": {
      "value": 12.5,
      "unit": "mm",
      "rule": "Rim (flange) outside diameter of the hobby pulley; sellers differ",
      "kind": "community",
      "source": "123-3D GT2 16 tooth 5 mm bore pulley, https://www.123-3d.ie/123-3D-GT2-timing-belt-pulley-16-teeth-6mm-belt-5mm-bore-GT2-16T-W6-B5-i4767.html",
      "checked": "2026-11-09"
    },
    "body_width": {
      "value": 15.5,
      "unit": "mm",
      "rule": "Overall width of the hobby pulley; sellers differ",
      "kind": "community",
      "source": "123-3D GT2 16 tooth 5 mm bore pulley, https://www.123-3d.ie/123-3D-GT2-timing-belt-pulley-16-teeth-6mm-belt-5mm-bore-GT2-16T-W6-B5-i4767.html",
      "checked": "2026-11-09"
    }
  }
};
