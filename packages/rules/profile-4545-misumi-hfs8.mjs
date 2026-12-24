// Made from profile-4545-misumi-hfs8.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4545-misumi-hfs8.json, not this file, and run the script again.
export default {
  "_doc": "MISUMI HFS8-4545: a 45 x 45 mm aluminium extrusion of its 8-45 series, clear anodised (HFSB8-4545 is the same section in black). Dimensions, area, second moments and mass are from MISUMI's catalogue page. The drawn outline leaves out the four lobes round the bore, the V marks on the core and the hollows' rounded corners. MISUMI prints no section modulus or torsion constant.",
  "name": "profile-4545-misumi-hfs8",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 45,
      "unit": "mm",
      "rule": "8-45 series: 45 mm between slots",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 45,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 45,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners, \"4-R3\" on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-10-misumi-45",
      "rule": "Every face has the 8-45 series' slot",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 12.5,
      "unit": "mm",
      "rule": "Centre bore of the section, \"Ø12.5\" on the drawing. MISUMI taps it M12 only through a Heli-coil insert (page 2-757), so no bore_thread is given",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 9.5,
      "unit": "mm",
      "rule": "A closed square hollow in each corner, 9.5 on the drawing (its corners are rounded there; drawn square here)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 2,
      "unit": "mm",
      "rule": "The wall outside each corner hollow, 2 on the drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 777,
      "unit": "mm²",
      "rule": "Sectional area, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 151300,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 15.13 x 10^4 mm⁴",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 151300,
      "unit": "mm⁴",
      "rule": "Cross sectional moment of inertia 15.13 x 10^4 mm⁴",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 2.1,
      "unit": "kg/m",
      "rule": "Mass, as tabled",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "A6N01SS-T5",
      "rule": "Material of the HFS type, as the page's table gives it (the NFS type of the same section is A6063S-T5)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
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
      "rule": "Fixed length parts (KHFS8-4545): 4000 mm (4000 is the effective length)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Configurable length, from 50 mm in 0.5 mm steps",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 4000,
      "unit": "mm",
      "rule": "Configurable length, to 4000 mm (6000 for some, by special order)",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "\"L Dimension Tolerance ±0.5mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-679, https://my.misumi-ec.com/pdf/fa/2014/p2_679.pdf",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 1,
      "unit": "mm/m",
      "rule": "Bend: 0.3 mm or less in any 300 mm for a circumscribed circle over 38 mm (this section's is 63.6 mm), which is 1.00 mm in a metre. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 1.67,
      "unit": "deg/m",
      "rule": "Twist: 1/2 degree or less in any 300 mm for a circumscribed circle over 38 to 76 mm (63.6 mm here), at most 5 degrees over the whole length. JIS special grade, as MISUMI's tolerance page gives it",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-514, https://my.misumi-ec.com/pdf/fa/2014/p2_513.pdf",
      "checked": "2026-11-15"
    }
  }
};
