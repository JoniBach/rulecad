// Made from profile-2040-item-5.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2040-item-5.json, not this file, and run the script again.
export default {
  "_doc": "item Profile 5 40x20 (0.0.370.04): 40 x 20 mm, Line 5, natural anodised. Dimensions and section figures are item's product data sheet; the groove is item's table of groove dimensions. It is described lying flat, so inertia_x is the smaller second moment (item's x-axis). The drawn outline leaves out the rounds inside the grooves and the lean of the groove faces. The drawn outline comes to a torsion constant of about 8400 mm⁴ where the sheet says 6200: item's own section drawing, solved the same way, comes to 8500, so the sheet's figure is the odd one, and the check says so.",
  "name": "profile-2040-item-5",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted construction profile",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Line 5: modular dimension 20 mm",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section (tolerance ±0.20 by the technical data)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 2,
      "unit": "mm",
      "rule": "Outside corners R2: the figure the Line's single-cell sheet prints, and what this drawing scales to. This sheet's drawing prints none",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.370.04, https://cdn.item24.com/product-assets/GRA_PMA_PRF_37004-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-5-item",
      "rule": "Every face has item's Line 5 groove",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 15.8,
      "unit": "mm",
      "rule": "The closed hollow between the two cells: 12.7 by 15.8 mm, an eight-sided hole whose slanted sides are the two cells' flanks, behind a wall of 2.1 mm at each face. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.370.04, https://cdn.item24.com/product-assets/GRA_PMA_PRF_37004-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 0,
      "unit": "mm",
      "rule": "It has its full width only at the line between the cells: the flanks begin there",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.370.04, https://cdn.item24.com/product-assets/GRA_PMA_PRF_37004-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.3,
      "unit": "mm",
      "rule": "Core bore, ø4.3 on the drawing (ø4.3 ±0.1 by the technical data, which also gives how far it may be bored out: ø6 or M6)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M5",
      "rule": "The core bore is \"for M5\":  the thread cut in its end",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 3, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 332,
      "unit": "mm²",
      "rule": "Cross-sectional area 3.32 cm²",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 14100,
      "unit": "mm⁴",
      "rule": "Moment of inertia, x-axis 1.41 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 51400,
      "unit": "mm⁴",
      "rule": "Moment of inertia, y-axis 5.14 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 1410,
      "unit": "mm³",
      "rule": "Resistance moment, x-axis 1.41 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 2570,
      "unit": "mm³",
      "rule": "Resistance moment, y-axis 2.57 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 6200,
      "unit": "mm⁴",
      "rule": "Moment of inertia, torsional 0.62 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.89,
      "unit": "kg/m",
      "rule": "Weight 0.89 kg/m",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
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
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 20,
      "unit": "mm",
      "rule": "Shortest cut item's shop takes for this profile, 20 mm",
      "kind": "spec",
      "source": "item24.com product data for 0.0.370.04 (the shop's product record, saved 2026-11-15), https://www.item24.com/en-de/profile-5-40x20-natural-37004",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Cut-off, max. 6000 mm",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 5 40x20, natural\" (0.0.370.04, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_37004_%23SEN_%23AIN_%23V1.pdf",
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
      "value": 1.43,
      "unit": "deg/m",
      "rule": "Torsion tolerance v = 1.0 mm for a width up to 50 mm in a length up to 1000 mm. Across this section's 40 mm that is 1.43 degrees a metre",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 4, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
