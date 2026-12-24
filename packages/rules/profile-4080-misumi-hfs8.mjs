// Made from profile-4080-misumi-hfs8.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4080-misumi-hfs8.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI HFS8-4080: a 80 x 40 mm aluminium extrusion of its 8 series, clear anodised (HFSB8-4080 is the same section in black). Dimensions, area, second moments and mass are from MISUMI's catalogue page; it is described lying flat, so inertia_x is the smaller second moment (bending across the 40 mm). The drawn outline leaves out the four small lobes round the bore, the step inside each corner block and the hollows' rounded corners. MISUMI prints no section modulus or torsion constant.",
  "name": "profile-4080-misumi-hfs8",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "8 series: 40 mm between slots",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side: 2 slots in each wide face",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 80,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners, \"4-R3\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-10-misumi",
      "rule": "Every face has the 8 series' slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 34,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, behind a wall dimensioned 3 on the drawing each side: 40 less 6",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 15,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 15 mm, a wall of about 2.5 mm from each neighbouring slot's cavity, then steps in to the flanks. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 10.5,
      "unit": "mm",
      "rule": "Centre bore of each cell, \"2-Ø10.5\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M12",
      "rule": "End tapping (alteration LTP, RTP, TPW) cuts M12, 36 mm deep, in this bore",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-757, https://my.misumi-ec.com/pdf/fa/2014/p2_757.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 6,
      "unit": "mm",
      "rule": "A closed square hollow in each corner, 6 on the drawing (its corners are rounded there; drawn square here)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 2,
      "unit": "mm",
      "rule": "The wall outside each corner hollow, 2 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 1109,
      "unit": "mm²",
      "rule": "Sectional area, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 198000,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 19.8 x 10^4 mm⁴ (the page's lx: the smaller, bending across the 40 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 719000,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 71.9 x 10^4 mm⁴ (the page's ly: the larger, bending across the 80 mm)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 3,
      "unit": "kg/m",
      "rule": "Mass, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "A6N01SS-T5",
      "rule": "Material of the HFS type, as the page's table gives it (the NFS type of the same section is A6063S-T5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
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
      "rule": "Fixed length parts (KHFS8-4080): 1000 and 4000 mm (4000 is the effective length)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Configurable length, from 50 mm in 0.5 mm steps",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 4000,
      "unit": "mm",
      "rule": "Configurable length, to 4000 mm (6000 for some, by special order)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-633, https://my.misumi-ec.com/pdf/fa/2014/p2_633.pdf",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "\"L Dimension Tolerance ±0.5mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-629, https://my.misumi-ec.com/pdf/fa/2014/p2_629.pdf",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 1,
      "unit": "mm/m",
      "rule": "Bend: 0.3 mm or less in any 300 mm for a circumscribed circle over 38 mm (this section's is 89.4 mm), which is 1.00 mm in a metre. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 0.83,
      "unit": "deg/m",
      "rule": "Twist: 1/4 degree or less in any 300 mm for a circumscribed circle over 76 mm (89.4 mm here), at most 3 degrees over the whole length. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    }
  }
};
