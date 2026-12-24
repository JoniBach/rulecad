// Made from slot-6-item-light.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-6-item-light.json, not this file, and run the script again.
export default {
  "_doc": "The groove of item's Line 6 profiles (30 mm modular dimension) in the \"light\" shape. Opening, width under the lips, depth and lip are item's table of groove dimensions, which is one table for the standard and the light shape: the two take the same nuts; the floor's width and the angle of the flanks are scaled off item's drawing, and say so. The drawn slot has solid lips where the light shape's are hollow behind (so it is drawn with more metal than it has), and leaves out the rounds. item's groove faces also lean inward by 0.15 mm (its dimension e), so that a fastening pulls them flat: left out here.",
  "name": "slot-6-item-light",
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
      "rule": "From the face to the underside of the lip, dimension d: 3.0 -0.25. In the light shape the lip is a thin wall with a hook at its tip, hollow behind",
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
      "value": 7.7,
      "unit": "mm",
      "rule": "Width of the floor, taken where the flanks' lines meet it: the flanks of the light shape stand about 1 mm further out than the standard shape's, and round into the floor. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.06, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41906-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as drawn. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.06, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41906-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-6-item",
      "rule": "It takes the nuts of item's Line 6, as the standard shape does (slot-6-item)",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
