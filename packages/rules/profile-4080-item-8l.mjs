// Made from profile-4080-item-8l.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4080-item-8l.json, not this file, and run the script again.
export default {
  "_doc": "item Profile 8 80x40 light (0.0.026.34): 80 x 40 mm, Line 8, the light shape, natural anodised. Dimensions and section figures are item's product data sheet; the groove is item's table of groove dimensions. It is described lying flat, so inertia_x is the smaller second moment (item's x-axis). The drawn outline leaves out the hollow behind each lip of the light groove, the rounded mouths and the rounds in the hollows, so it comes out 5 to 8% heavier than item's figures and about 10% stiffer in bending: a beam should use the sheet's figures.",
  "name": "profile-4080-item-8l",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted construction profile",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "Line 8: modular dimension 40 mm",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 2, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 80,
      "unit": "mm",
      "rule": "Across the section (tolerance ±0.40 by the technical data)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 4,
      "unit": "mm",
      "rule": "Outside corners, R4 on the drawing",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-item-light",
      "rule": "Every face has item's Line 8 groove in its light shape",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 36,
      "unit": "mm",
      "rule": "The closed hollow between the two cells: 24.5 by 36 mm behind a wall of 2 mm at each face. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.34, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02634-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 17.4,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 17.4 mm, then steps in to the flanks. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.34, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02634-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 6.8,
      "unit": "mm",
      "rule": "Core bore, ø6.8 on the drawing (ø6.8 -0.2 by the technical data, which also gives how far it may be bored out: ø13 or M12)",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M8",
      "rule": "The core bore is \"for M8\":  the thread cut in its end",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 3, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 6.4,
      "unit": "mm",
      "rule": "A closed hollow in each corner, about 6.4 mm square with rounded corners (drawn square here). Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.34, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02634-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.8,
      "unit": "mm",
      "rule": "The wall outside each corner hollow. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off item's section drawing of 0.0.026.34, https://cdn.item24.com/product-assets/GRA_PMA_PRF_02634-x_%23SALL_%23AINO_%23V1.svg (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 1138,
      "unit": "mm²",
      "rule": "Cross-sectional area 11.38 cm²",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 166000,
      "unit": "mm⁴",
      "rule": "Moment of inertia, x-axis 16.6 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 695400,
      "unit": "mm⁴",
      "rule": "Moment of inertia, y-axis 69.54 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 8300,
      "unit": "mm³",
      "rule": "Resistance moment, x-axis 8.3 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 17380,
      "unit": "mm³",
      "rule": "Resistance moment, y-axis 17.38 cm³",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 99400,
      "unit": "mm⁴",
      "rule": "Moment of inertia, torsional 9.94 cm⁴",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 3.04,
      "unit": "kg/m",
      "rule": "Weight 3.04 kg/m",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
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
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 20,
      "unit": "mm",
      "rule": "Shortest cut item's shop takes for this profile, 20 mm",
      "kind": "spec",
      "source": "item24.com product data for 0.0.026.34 (the shop's product record, saved 2026-11-15), https://www.item24.com/en-de/profile-8-80x40-light-natural-2634",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Cut-off, max. 6000 mm",
      "kind": "spec",
      "source": "item Industrietechnik, product data sheet \"Profile 8 80x40 light, natural\" (0.0.026.34, status 18.07.25), https://cdn.item24.com/product-assets/DOK_PROD_2634_%23SEN_%23AIN_%23V1.pdf",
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
      "value": 0.72,
      "unit": "deg/m",
      "rule": "Torsion tolerance v = 1.0 mm for a width up to 100 mm in a length up to 1000 mm. Across this section's 80 mm that is 0.72 degrees a metre",
      "kind": "spec",
      "source": "item Industrietechnik, \"Technical data: Profiles\" (version 08/2026), page 4, https://cdn.item24.com/product-assets/DOK_DATA_profil-tech-daten_%23SEN_%23AIN_%23V7.pdf",
      "checked": "2026-11-15"
    }
  }
};
