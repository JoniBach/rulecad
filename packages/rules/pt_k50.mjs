// Made from pt_k50.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change pt_k50.json, not this file, and run the script again.
export default {
  "_doc": "PT K50: a 5 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. Thread and pan head from PSM International's sheet. The pilot, boss and depth are the maker's factors for moulded ABS, applied to the screw's diameter: no maker lists PLA or PETG, so they are community figures until measured on your printer. No tap, no nut. kind as in x1c.json.",
  "name": "pt_k50",
  "part": "thread",
  "variants": {
    "torx": {
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-15",
      "values": {
        "pan_head": 8.2,
        "pan_head_height": 2.9,
        "pan_head_drive": "T20"
      }
    }
  },
  "rules": {
    "thread_form": {
      "value": "plastic",
      "rule": "A thread-forming screw for thermoplastics: a coarse thread with 30° flanks, which push the plastic aside and burst a boss less than a machine screw's 60°",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-14"
    },
    "thread": {
      "value": "PT K50",
      "rule": "The screw as it is sold: PT K50, 5 mm across its thread",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-14"
    },
    "major_diameter": {
      "value": 5,
      "unit": "mm",
      "rule": "PT K50 outside diameter of the thread (d)",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "root_diameter": {
      "value": 2.7,
      "unit": "mm",
      "rule": "PT K50 root diameter of the thread (R)",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pitch": {
      "value": 2.24,
      "unit": "mm",
      "rule": "PT K50 thread pitch (P). Boellhoff's sheet prints 1.57 for this size, its 3.5 mm figure: PSM and Semblex both give 2.24",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head": {
      "value": 8.8,
      "unit": "mm",
      "rule": "PT K50 pan head diameter, cross recess (WN 1412). The Torx pan head is 8.2: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head_height": {
      "value": 3.4,
      "unit": "mm",
      "rule": "PT K50 pan head height, cross recess (WN 1412). The Torx pan head is 2.9: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head_drive": {
      "value": "PZ2",
      "rule": "PT K50 pan head recess: Pozidriv or Phillips number 2. The Torx head takes T20: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-14"
    },
    "pilot": {
      "value": 4,
      "unit": "mm",
      "rule": "Hole for a PT K50 screw to form its thread in: 0.8 of its diameter, the maker's figure for ABS (0.75 for nylon and POM, 0.85 for polycarbonate). No maker lists PLA or PETG, and printed holes come out small: a starting figure, to measure on your printer",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    },
    "pilot_depth": {
      "value": 10,
      "unit": "mm",
      "rule": "Least depth of thread a PT K50 screw needs in the plastic: twice its diameter, the maker's figure for ABS",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    },
    "pilot_boss": {
      "value": 10,
      "unit": "mm",
      "rule": "Least outside diameter of a boss round a PT K50 screw's hole: twice the screw's diameter, the maker's figure for ABS",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    }
  }
};
