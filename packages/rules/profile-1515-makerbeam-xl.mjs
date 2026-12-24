// Made from profile-1515-makerbeam-xl.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-1515-makerbeam-xl.json, not this file, and run the script again.
export default {
  "_doc": "MakerBeamXL: a 15 x 15 mm aluminium beam with a T-slot in each face that a plain M3 nut slides into, a core hole threaded M3 at both ends, and a small hole in each corner. Dimensions are from MakerBeam B.V.'s technical drawing of the 100 mm beam (2025) and its overview of specifications (2016). Area, second moments and weight are MakerBeam B.V.'s overview of specifications. The drawn outline leaves out the rounds in the slots and the lobes of the holes (they are drawn round).",
  "name": "profile-1515-makerbeam-xl",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "\"T-slot, hollow core\"",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 15,
      "unit": "mm",
      "rule": "15 mm square: one slot in each face",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 15,
      "unit": "mm",
      "rule": "Across the section: 15 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 15,
      "unit": "mm",
      "rule": "Up the section: 15 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 0.25,
      "unit": "mm",
      "rule": "Outside corners: R0.25 on the overview's drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-3-makerbeam-xl",
      "rule": "Every face has the MakerBeamXL slot, for a plain M3 nut",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 2.55,
      "unit": "mm",
      "rule": "Core hole: Ø2.55 on the overview's drawing (it is lobed on the 2025 drawing, which prints no diameter)",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M3",
      "rule": "Threaded ends: \"M3x8 (2x)\" on the drawing, M3 cut 8 mm deep in each end as sold",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "corner_bore_diameter": {
      "value": 2.55,
      "unit": "mm",
      "rule": "A hole in each corner: Ø2.55 on the overview's drawing (lobed on the 2025 drawing). No thread is given for it",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "corner_bore_inset": {
      "value": 2.5,
      "unit": "mm",
      "rule": "The corner holes are 2,5 from each face on the drawing, 10 apart",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 113,
      "unit": "mm²",
      "rule": "\"Stiffness area\" 113 mm²",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 2352,
      "unit": "mm⁴",
      "rule": "Principal moment of inertia Ix = 2352 mm⁴",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 2352,
      "unit": "mm⁴",
      "rule": "Principal moment of inertia Iy = 2352 mm⁴",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.297,
      "unit": "kg/m",
      "rule": "Weight 0,297 gram per mm",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "6063-T5",
      "rule": "\"Aluminum, 6063-T5\", anodised black or clear",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t5",
      "rule": "The kit's rule set for EN AW-6063 T5",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        50,
        100,
        150,
        200,
        300,
        500,
        750,
        1000,
        2000
      ],
      "unit": "mm",
      "rule": "Lengths with a drawing in the folder: 50, 100, 150, 200, 300, 500, 750, 1000 and 2000 mm (and 360 mm for a Kossel printer)",
      "kind": "spec",
      "source": "MakerBeam B.V., the list of beams in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "General tolerance on the drawing: ±0,5 on a dimension written without a decimal, ±0,05 on one written with one",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 103149 \"beam black anodised\" (MakerBeamXL, L = 100 mm, 13-10-2025), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    }
  }
};
