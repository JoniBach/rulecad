// Made from slot-8-motedis-i.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-8-motedis-i.json, not this file, and run the script again.
export default {
  "_doc": "The 8 mm slot of Motedis' I-type profiles (40 mm series). Motedis prints the opening and the depth; it sells the section as I-type, made to match item's Line 8 groove, so the lip and the cavity's width are item's figures, marked community until a bar is measured. The floor and flanks are item's as scaled off its drawing.",
  "name": "slot-8-motedis-i",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 8,
      "unit": "mm",
      "rule": "Slot width, \"8\" on the data picture (\"Nutbreite: 8 mm\" on the page)",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x40L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 4.5,
      "unit": "mm",
      "rule": "Lip thickness: Motedis prints none. item's figure for the groove this is made to match (slot-8-item-light)",
      "kind": "community",
      "source": "slot-8-item-light rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20,
      "unit": "mm",
      "rule": "Width under the lips: Motedis prints none. item's figure (slot-8-item-light)",
      "kind": "community",
      "source": "slot-8-item-light rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 12.25,
      "unit": "mm",
      "rule": "Slot depth, \"12,25\" on the data picture (the page's text rounds it: \"Nuttiefe: 12 mm\")",
      "kind": "spec",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x40L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 11.2,
      "unit": "mm",
      "rule": "Width of the floor: as slot-8-item-light, itself scaled off item's drawing",
      "kind": "estimate",
      "source": "slot-8-item-light rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as slot-8-item-light",
      "kind": "estimate",
      "source": "slot-8-item-light rule set; Motedis calls the section I-type",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-8-item",
      "rule": "Sold as I-type: it takes nuts made for item's Line 8 groove",
      "kind": "community",
      "source": "Motedis, product page and data picture \"Aluprofil-40x40L-I-Typ-Nut-8\", https://www.motedis.com/de/Aluprofil-40x40L-I-Typ-Nut-8",
      "checked": "2026-11-15"
    }
  }
};
