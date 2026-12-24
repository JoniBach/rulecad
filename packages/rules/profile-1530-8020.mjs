// Made from profile-1530-8020.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-1530-8020.json, not this file, and run the script again.
export default {
  "_doc": "80/20 1530: a 1.50 x 3.00 in (38.1 x 76.2 mm) T-slot profile of the 15 series, six open T-slots, clear anodised. Every value is in mm, with the inch figure it came from in its rule. Dimensions and section figures are from 80/20's Product Catalog 24; it is described lying flat, so inertia_x is the smaller second moment (the catalogue's IY). The drawn outline leaves out the rounds where the webs meet the core, the rounded tips of the lips and the small \"align-a-grooves\" on the faces.",
  "name": "profile-1530-8020",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A T-slotted profile",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 38.1,
      "unit": "mm",
      "rule": "15 series: 1.500 in between slots",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side: two slots in each wide face",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 76.2,
      "unit": "mm",
      "rule": "Across the section: 3.000 in",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 38.1,
      "unit": "mm",
      "rule": "Up the section: 1.500 in",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1,
      "unit": "mm",
      "rule": "Outside corners are rounded by about 1 mm (.04 in) by the drawing's scale. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on 80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-8020",
      "rule": "Every face has the 15 series T-slot",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 31.1,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, a square on its corner with rounded points, out to a wall about as thick as a web (.14 in by the drawing's scale). Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on 80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 6.65,
      "unit": "mm",
      "rule": "Centre bore: ø.262 in TYP, one in each cell",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "5/16-18 UNC",
      "rule": "End tap service 7045: 5/16-18, at least 1.25 in deep, in each of the two bores",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 10-3 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 1340,
      "unit": "mm²",
      "rule": "\"Surface area\" 2.077 in² (the area of the section)",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 200790,
      "unit": "mm⁴",
      "rule": "Moment of inertia IY = 0.4824 in⁴",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 750960,
      "unit": "mm⁴",
      "rule": "Moment of inertia IX = 1.8042 in⁴",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 3.616,
      "unit": "kg/m",
      "rule": "Weight 0.2025 lb/in",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "6005A-T61",
      "rule": "Alloy \"6005A-T61 (or comparable)\". 80/20's web shop has listed the same part as 6063-T6",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6005a-8020",
      "rule": "The kit's rule set for 80/20's aluminium, from its catalogue's specifications",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-10 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        3048,
        6146.8
      ],
      "unit": "mm",
      "rule": "Stock lengths 120 in and 242 in; also sold cut, by the inch",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-49 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 1.05,
      "unit": "mm/m",
      "rule": "Straightness: 0.0125 in per foot of length (\"0.32mm per 304mm\"), not to exceed 0.118 in over 20 feet",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-10 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 0.82,
      "unit": "deg/m",
      "rule": "Twist: not to exceed .25 degree per foot of length, which is 0.82 degrees a metre, and 1.5 degrees over 20 feet",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-10 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    }
  }
};
