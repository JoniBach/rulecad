// Made from slot-8-item.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-8-item.json, not this file, and run the script again.
export default {
  "_doc": "The groove of item's Line 8 profiles (40 mm modular dimension). Opening, width under the lips, depth and lip are item's table of groove dimensions; the floor's width and the angle of the flanks are scaled off item's drawing, and say so. The drawn slot has straight flanks where item's are curved, and leaves out the rounded mouth. item's groove faces also lean inward by 0.2 mm (its dimension e), so that a fastening pulls them flat: left out here.",
  "name": "slot-8-item",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 8,
      "unit": "mm",
      "rule": "Groove opening, dimension a: 8.0 +0.4 for Line 8",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 4.5,
      "unit": "mm",
      "rule": "From the face to the underside of the lip, dimension d: 4.5 +0.3",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20,
      "unit": "mm",
      "rule": "Width under the lips, dimension b: 20.0 +0.4",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 12.25,
      "unit": "mm",
      "rule": "From the face to the groove's floor, dimension c: 12.25 +0.3",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 7.8,
      "unit": "mm",
      "rule": "Width of the floor, taken where the flanks' lines meet it: the walls curve in from about 6 mm below the face to a rounded floor; the hollow between the cells of the 80x40 shows the same flank as a straight line at 45 degrees ending 7.75 mm wide. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.03, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02603-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees on average (they are curved). Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.03, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02603-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-8-item",
      "rule": "It takes item's Line 8 T-slot nuts",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
