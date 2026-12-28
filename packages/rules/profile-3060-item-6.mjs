// Made from profile-3060-item-6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-3060-item-6.json, not this file, and run the script again.
export default {
  "_doc": "item Profile 6 60x30 (0.0.419.02): 60 x 30 mm, Line 6, natural anodised. Dimensions and section figures are item's product data sheet; the groove is item's table of groove dimensions. It is described lying flat, so inertia_x is the smaller second moment (item's x-axis). The drawn outline leaves out the rounds inside the grooves and the lean of the groove faces.",
  "name": "profile-3060-item-6",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted construction profile",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 30,
      "unit": "mm",
      "rule": "Line 6: modular dimension 30 mm",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 60,
      "unit": "mm",
      "rule": "Across the section (tolerance ±0.30 by the technical data)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 30,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners, R3 on the drawing",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-item",
      "rule": "Every face has item's Line 6 groove",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 24.4,
      "unit": "mm",
      "rule": "The closed hollow between the two cells: 19.5 by 24.4 mm, an eight-sided hole whose slanted sides are the two cells' flanks, behind a wall of 2.8 mm at each face. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.02, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41902-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 0,
      "unit": "mm",
      "rule": "It has its full width only at the line between the cells: the flanks begin there",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.419.02, https://cdn.item24.com/product-assets/GRA_PMA_PRF_41902-x_%23SALL_%23AINO_%23V2.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 5,
      "unit": "mm",
      "rule": "Core bore, ø5 on the drawing (ø5 +0.2 by the technical data, which also gives how far it may be bored out: ø8 or M8)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "The core bore is \"for M6\":  the thread cut in its end",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 3, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 847,
      "unit": "mm²",
      "rule": "Cross-sectional area 8.47 cm²",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 79200,
      "unit": "mm⁴",
      "rule": "Moment of inertia, x-axis 7.92 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 293000,
      "unit": "mm⁴",
      "rule": "Moment of inertia, y-axis 29.3 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 5280,
      "unit": "mm³",
      "rule": "Resistance moment, x-axis 5.28 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 9770,
      "unit": "mm³",
      "rule": "Resistance moment, y-axis 9.77 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 48700,
      "unit": "mm⁴",
      "rule": "Moment of inertia, torsional 4.87 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 2.29,
      "unit": "kg/m",
      "rule": "Weight 2.29 kg/m",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "EN AW-6000 series AlMgSi",
      "rule": "Material \"Al, anodized\":  \"AlMgSi alloys of the EN-AW-6000-series are used\", the alloy chosen by application and availability",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 1, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6000-item",
      "rule": "The kit's rule set for item's aluminium, from its technical data",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 1, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        6000
      ],
      "unit": "mm",
      "rule": "Delivery unit: cut-off, max. 6000 mm",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 20,
      "unit": "mm",
      "rule": "Shortest cut item's shop takes for this profile, 20 mm",
      "kind": "spec",
      "source": "item24.com product data for 0.0.419.02 (the shop's product record, saved 2026-11-15), https://www.item24.com/en-de/profile-6-60x30-natural-41902",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Cut-off, max. 6000 mm",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 6 60x30, natural\" (0.0.419.02, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_41902_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "Tolerances for saw cuts: ±0.3 under 300 mm, ±0.5 from 300 to 2000 mm, ±1 above",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 5, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 0.7,
      "unit": "mm/m",
      "rule": "Straightness tolerance longitudinal: 0.7 mm in a length up to 1000 mm (1.3 up to 2000, 1.8 up to 3000), and 0.3 mm in any 300 mm, to DIN EN 12020-2",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 4, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 0.95,
      "unit": "deg/m",
      "rule": "Torsion tolerance v = 1.0 mm for a width up to 75 mm in a length up to 1000 mm. Across this section's 60 mm that is 0.95 degrees a metre",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 4, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
