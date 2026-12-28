// Made from profile-2060-misumi-hfs5.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2060-misumi-hfs5.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI HFS5-2060: a 60 x 20 mm aluminium extrusion of its 5 series, clear anodised (HFSB5-2060 is the same section in black). Dimensions, area, second moments and mass are from MISUMI's catalogue page; it is described lying flat, so inertia_x is the smaller second moment (bending across the 20 mm). The drawn outline leaves out the small V marks on the core. MISUMI prints no section modulus or torsion constant.",
  "name": "profile-2060-misumi-hfs5",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "5 series: 20 mm between slots",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 3,
      "unit": "",
      "rule": "3 cells side by side: 3 slots in each wide face",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 60,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1,
      "unit": "mm",
      "rule": "Outside corners, \"4-R1\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-misumi",
      "rule": "Every face has the 5 series' slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 16,
      "unit": "mm",
      "rule": "The two closed hollows between the cells run out to a wall of 2 mm each side: the drawing prints a 2 beside one, read here as that wall (20 less 4), and 12 for each hollow along the section, which is two slot depths. Taken as an estimate, since the 2 has no extension lines",
      "kind": "estimate",
      "source": "scaled off the section drawing on MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.2,
      "unit": "mm",
      "rule": "Centre bore of each cell, \"3-Ø4.2\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M5",
      "rule": "End tapping (alteration LTP, RTP, TPW) cuts M5, 15 mm deep, in this bore",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-757, https://my.misumi-ec.com/pdf/fa/2014/p2_757.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 464,
      "unit": "mm²",
      "rule": "Sectional area, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 19700,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 1.97 x 10^4 mm⁴ (the page's lx: the smaller, bending across the 20 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 159800,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 15.98 x 10^4 mm⁴ (the page's ly: the larger, bending across the 60 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 1.26,
      "unit": "kg/m",
      "rule": "Mass, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "A6N01SS-T5",
      "rule": "Material of the HFS type, as the page's table gives it (the NFS type of the same section is A6063S-T5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6n01-t5",
      "rule": "The kit's rule set for A6N01SS-T5, from MISUMI's own mechanical properties table",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        4000
      ],
      "unit": "mm",
      "rule": "Fixed length parts (KHFS5-2060): 4000 mm (4000 is the effective length)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Configurable length, from 50 mm in 0.5 mm steps",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 4000,
      "unit": "mm",
      "rule": "Configurable length, to 4000 mm (6000 for some, by special order)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-531, https://my.misumi-ec.com/pdf/fa/2014/p2_531.pdf",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "\"L Dimension Tolerance ±0.5mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-527, https://my.misumi-ec.com/pdf/fa/2014/p2_527.pdf",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 1,
      "unit": "mm/m",
      "rule": "Bend: 0.3 mm or less in any 300 mm for a circumscribed circle over 38 mm (this section's is 63.2 mm), which is 1.00 mm in a metre. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 1.67,
      "unit": "deg/m",
      "rule": "Twist: 1/2 degree or less in any 300 mm for a circumscribed circle over 38 to 76 mm (63.2 mm here), at most 5 degrees over the whole length. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    }
  }
};
