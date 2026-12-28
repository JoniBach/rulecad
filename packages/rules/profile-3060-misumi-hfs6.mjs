// Made from profile-3060-misumi-hfs6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-3060-misumi-hfs6.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI HFS6-3060: a 60 x 30 mm aluminium extrusion of its 6 series, clear anodised (HFSB6-3060 is the same section in black). Dimensions, area, second moments and mass are from MISUMI's catalogue page; it is described lying flat, so inertia_x is the smaller second moment (bending across the 30 mm). The drawn outline leaves out the fillets where webs meet the core. MISUMI prints no section modulus or torsion constant.",
  "name": "profile-3060-misumi-hfs6",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 30,
      "unit": "mm",
      "rule": "6 series: 30 mm between slots",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side: 2 slots in each wide face",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 60,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 30,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 2,
      "unit": "mm",
      "rule": "Outside corners, \"4-R2\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-misumi",
      "rule": "Every face has the 6 series' slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 26,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, behind a wall dimensioned 2 on the drawing each side: 30 less 4",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 9.5,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 9.5 mm, a wall of about 2.0 mm from each neighbouring slot's cavity, then steps in to the flanks. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 6.8,
      "unit": "mm",
      "rule": "Centre bore of each cell, \"2-Ø6.8\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M8",
      "rule": "End tapping (alteration LTP, RTP, TPW) cuts M8, 24 mm deep, in this bore",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-757, https://my.misumi-ec.com/pdf/fa/2014/p2_757.pdf",
      "checked": "2026-11-15"
    },
    "corner_bore_diameter": {
      "value": 4.2,
      "unit": "mm",
      "rule": "A hole in each corner, \"4-Ø4.2\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "corner_bore_inset": {
      "value": 3.4,
      "unit": "mm",
      "rule": "As on HFS6-3030 (23.2 apart across the 30 mm): (30 - 23.2) / 2 from each face",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 592,
      "unit": "mm²",
      "rule": "Sectional area, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 53300,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 5.33 x 10^4 mm⁴ (the page's lx: the smaller, bending across the 30 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 205600,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 20.56 x 10^4 mm⁴ (the page's ly: the larger, bending across the 60 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 1.6,
      "unit": "kg/m",
      "rule": "Mass, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "A6N01SS-T5",
      "rule": "Material of the HFS type, as the page's table gives it (the NFS type of the same section is A6063S-T5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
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
        1000,
        4000
      ],
      "unit": "mm",
      "rule": "Fixed length parts (KHFS6-3060): 1000 and 4000 mm (4000 is the effective length)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Configurable length, from 50 mm in 0.5 mm steps",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 4000,
      "unit": "mm",
      "rule": "Configurable length, to 4000 mm (6000 for some, by special order)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-573, https://my.misumi-ec.com/pdf/fa/2014/p2_573.pdf",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "\"L Dimension Tolerance ±0.5mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-569, https://my.misumi-ec.com/pdf/fa/2014/p2_569.pdf",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 1,
      "unit": "mm/m",
      "rule": "Bend: 0.3 mm or less in any 300 mm for a circumscribed circle over 38 mm (this section's is 67.1 mm), which is 1.00 mm in a metre. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 1.67,
      "unit": "deg/m",
      "rule": "Twist: 1/2 degree or less in any 300 mm for a circumscribed circle over 38 to 76 mm (67.1 mm here), at most 5 degrees over the whole length. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    }
  }
};
