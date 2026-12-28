// Made from bearing-608.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change bearing-608.json, not this file, and run the script again.
export default {
  "_doc": "A 608 deep groove ball bearing, 8 x 22 x 7, open, from NTN's figures. The shielded 608ZZ and sealed 608-2RS keep the same envelope, so the 8 x 22 x 7 pocket fits either; other makers rate it a little differently (variant SKF-608-2Z gives SKF's). kind as in x1c.json. Bore along z, one face at z = 0.",
  "name": "bearing-608",
  "part": "bearing",
  "variants": {
    "SKF-608-2Z": {
      "kind": "community",
      "source": "SKF 608-2Z ratings as listed by a distributor, https://www.coolenbearings.com/skf/ball-bearings/deep-groove/608-2z",
      "checked": "2026-11-09",
      "values": {
        "dynamic_rating": 3450,
        "static_rating": 1370,
        "mass": 0.013
      }
    }
  },
  "rules": {
    "type": {
      "value": "radial",
      "rule": "A single-row deep groove ball bearing, open",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "bore": {
      "value": 8,
      "unit": "mm",
      "rule": "Bore (d)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "outer_diameter": {
      "value": 22,
      "unit": "mm",
      "rule": "Outside diameter (D)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "width": {
      "value": 7,
      "unit": "mm",
      "rule": "Width (B)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "chamfer": {
      "value": 0.3,
      "unit": "mm",
      "rule": "Corner radius of the rings (r), the most the shaft and housing fillets may be",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "static_rating": {
      "value": 1400,
      "unit": "N",
      "rule": "Basic static radial load rating (Cor)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "dynamic_rating": {
      "value": 3700,
      "unit": "N",
      "rule": "Basic dynamic radial load rating (Cr)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "radial_play": {
      "value": "CN",
      "rule": "Radial internal clearance class: CN, normal (the page gives the class, not its micrometres)",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    },
    "mass": {
      "value": 0.01,
      "unit": "kg",
      "rule": "Mass of the open bearing",
      "kind": "spec",
      "source": "NTN Bearing Finder, item 608, https://bearingfinder.ntnamericas.com/item/deep-groove-ball-bearings/single-row-radial-ball-bearings/608",
      "checked": "2026-11-09"
    }
  }
};
