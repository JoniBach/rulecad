// Made from profile-1010-makerbeam.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-1010-makerbeam.json, not this file, and run the script again.
export default {
  "_doc": "MakerBeam: a 10 x 10 mm aluminium beam with a T-slot in each face and a core hole threaded M3 at both ends, for small frames. Dimensions are from MakerBeam B.V.'s technical drawing of the 100 mm beam. Area, second moments and weight are MakerBeam B.V.'s overview of specifications. The drawn outline leaves out the rounds in the slots.",
  "name": "profile-1010-makerbeam",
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
      "value": 10,
      "unit": "mm",
      "rule": "10 mm square: one slot in each face",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 10,
      "unit": "mm",
      "rule": "Across the section: 10 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 10,
      "unit": "mm",
      "rule": "Up the section: 10 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-3-makerbeam",
      "rule": "Every face has the MakerBeam slot, for a square headed M3 bolt",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Core hole: Ø2,5 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M3",
      "rule": "Threaded ends: \"M3x8 (2x)\" on the drawing, M3 cut 8 mm deep in each end as sold",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 48,
      "unit": "mm²",
      "rule": "\"Stiffness area\" 48 mm²",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 491,
      "unit": "mm⁴",
      "rule": "Principal moment of inertia Ix = 491 mm⁴",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 491,
      "unit": "mm⁴",
      "rule": "Principal moment of inertia Iy = 491 mm⁴",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.123,
      "unit": "kg/m",
      "rule": "Weight 0,123 gram per mm",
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
        40,
        60,
        100,
        150,
        200,
        300,
        600,
        900,
        1500
      ],
      "unit": "mm",
      "rule": "Lengths with a drawing in the folder: 40, 60, 100, 150, 200, 300, 600, 900 and 1500 mm",
      "kind": "spec",
      "source": "MakerBeam B.V., the list of beams in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cut_tolerance": {
      "value": 0.5,
      "unit": "mm",
      "rule": "General tolerance on the drawing: ±0,5 on a dimension written without a decimal, ±0,05 on one written with one",
      "kind": "spec",
      "source": "MakerBeam B.V., technical drawing 100168 \"beam clear anodised, M3, Ø2.5\" (L = 100 mm, 18-4-2017), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    }
  }
};
