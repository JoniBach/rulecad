// Made from pt_k22.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change pt_k22.json, not this file, and run the script again.
export default {
  "_doc": "PT K22: a 2.2 mm thread-forming screw for thermoplastics (the PT type, works standard WN 1412), which forms its own thread in a plain hole: its own set, since its pilot follows its maker's rule and not a machine screw's. Thread and pan head from PSM International's sheet. The pilot, boss and depth are the maker's factors for moulded ABS, applied to the screw's diameter: no maker lists PLA or PETG, so they are community figures until measured on your printer. No tap, no nut. kind as in x1c.json.",
  "name": "pt_k22",
  "part": "thread",
  "variants": {
    "torx": {
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-15",
      "values": {
        "pan_head": 4,
        "pan_head_height": 1.4,
        "pan_head_drive": "T6"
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
      "value": "PT K22",
      "rule": "The screw as it is sold: PT K22, 2.2 mm across its thread",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-14"
    },
    "major_diameter": {
      "value": 2.2,
      "unit": "mm",
      "rule": "PT K22 outside diameter of the thread (d)",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "root_diameter": {
      "value": 1.3,
      "unit": "mm",
      "rule": "PT K22 root diameter of the thread (R)",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pitch": {
      "value": 0.98,
      "unit": "mm",
      "rule": "PT K22 thread pitch (P)",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head": {
      "value": 3.9,
      "unit": "mm",
      "rule": "PT K22 pan head diameter, cross recess (WN 1412). The Torx pan head is 4: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head_height": {
      "value": 1.5,
      "unit": "mm",
      "rule": "PT K22 pan head height, cross recess (WN 1412). The Torx pan head is 1.4: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same figures on Boellhoff's data sheet E 1412, https://eshop-cz.boellhoff.com/out/media/pdf/E_1412_Edelstahl_A2___en.pdf",
      "checked": "2026-11-14"
    },
    "pan_head_drive": {
      "value": "PZ1",
      "rule": "PT K22 pan head recess: Pozidriv or Phillips number 1. The Torx head takes T6: variant torx",
      "kind": "spec",
      "source": "PSM International, PT series screws (WN 14), dimensions, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/",
      "checked": "2026-11-14"
    },
    "pilot": {
      "value": 1.76,
      "unit": "mm",
      "rule": "Hole for a PT K22 screw to form its thread in: 0.8 of its diameter, the maker's figure for ABS (0.75 for nylon and POM, 0.85 for polycarbonate). No maker lists PLA or PETG, and printed holes come out small: a starting figure, to measure on your printer",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    },
    "pilot_depth": {
      "value": 4.4,
      "unit": "mm",
      "rule": "Least depth of thread a PT K22 screw needs in the plastic: twice its diameter, the maker's figure for ABS",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    },
    "pilot_boss": {
      "value": 4.4,
      "unit": "mm",
      "rule": "Least outside diameter of a boss round a PT K22 screw's hole: twice the screw's diameter, the maker's figure for ABS",
      "kind": "community",
      "source": "PSM International, PT series screws (WN 14), design recommendation, https://psmfasteners.com/product_guide/direct-screw-fixings-for-plastics-light-alloys-guide/pt-series/; the same factors in Bossard's construction recommendations (01-2025), https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/construction-recommendations-for-fasteners/",
      "checked": "2026-11-14"
    }
  }
};
