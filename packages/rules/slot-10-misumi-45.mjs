// Made from slot-10-misumi-45.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-10-misumi-45.json, not this file, and run the script again.
export default {
  "_doc": "The T-slot of MISUMI's 8-45 series (45 mm) aluminium extrusions (HFS and its sister types). Opening, lip, cavity width and depth are printed on MISUMI's pages; the width of the floor and the angle of the flanks are scaled off its drawing, and say so. Drawn by cad rules draw to hold against the page.",
  "name": "slot-10-misumi-45",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 10,
      "unit": "mm",
      "rule": "Slot width between the lips (the catalogue calls the 8-45 series (45 mm) \"slot width 10\")",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 6,
      "unit": "mm",
      "rule": "From the face to the underside of the lip, dimensioned on the section drawing",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20,
      "unit": "mm",
      "rule": "Width under the lips: \"T Slot Dimension 20mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-679, https://my.misumi-ec.com/pdf/fa/2014/p2_679.pdf",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 13,
      "unit": "mm",
      "rule": "From the face to the slot's floor: \"Slot Depth 13mm\"",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-679, https://my.misumi-ec.com/pdf/fa/2014/p2_679.pdf",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 14.9,
      "unit": "mm",
      "rule": "Width of the flat floor, where the flanks land on the core: the drawing shows walls straight down to 10.5 mm below the face, then flanks closing in. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off the section drawing on MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as drawn. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on MISUMI FA Mechanical Standard Components catalogue 2014, page 2-681, https://my.misumi-ec.com/pdf/fa/2014/p2_681.pdf (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-10-misumi-45",
      "rule": "It takes MISUMI's own nuts for this series; another maker's nut is not promised to fit",
      "kind": "spec",
      "source": "MISUMI FA Mechanical Standard Components catalogue 2014, page 2-679, https://my.misumi-ec.com/pdf/fa/2014/p2_679.pdf",
      "checked": "2026-11-15"
    }
  }
};
