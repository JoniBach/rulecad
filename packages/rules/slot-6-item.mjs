// Made from slot-6-item.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-6-item.json, not this file, and run the script again.
export default {
  "_doc": "The groove of item's Line 6 profiles (30 mm modular dimension). Opening, width under the lips, depth and lip are item's table of groove dimensions; the floor's width and the angle of the flanks are scaled off item's drawing, and say so. The drawn slot leaves out the rounds at the floor and at the lips. item's groove faces also lean inward by 0.15 mm (its dimension e), so that a fastening pulls them flat: left out here.",
  "name": "slot-6-item",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 6.2,
      "unit": "mm",
      "rule": "Groove opening, dimension a: 6.2 +0.3 for Line 6",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 3,
      "unit": "mm",
      "rule": "From the face to the underside of the lip, dimension d: 3.0 -0.25",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 16.3,
      "unit": "mm",
      "rule": "Width under the lips, dimension b: 16.3 +0.3",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 9.75,
      "unit": "mm",
      "rule": "From the face to the groove's floor, dimension c: 9.75 +0.2",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 5.7,
      "unit": "mm",
      "rule": "Width of the floor, taken where the flanks' lines meet it: the walls run straight to about 4.4 mm below the face, then close in at 45 degrees, with a round where they reach the floor. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.01, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41901-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as drawn. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.01, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41901-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-6-item",
      "rule": "It takes item's Line 6 T-slot nuts",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
