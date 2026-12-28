// Made from profile-1515-openbeam.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-1515-openbeam.json, not this file, and run the script again.
export default {
  "_doc": "OpenBeam: the open source 15 x 15 mm aluminium beam, with a slot in each face that captures a plain M3 nut and a core hole sized for an M3 tap (its ends are not threaded as sold). Dimensions are from OpenBeam's dimensioned section as MakerBeam B.V., which sells it, publishes it. OpenBeam publishes its designs under a Creative Commons licence: dimensions are taken, and the outline is drawn from them by the kit. Area, second moments and weight are MakerBeam B.V.'s overview of specifications, which gives OpenBeam the same figures to the digit as MakerBeamXL, a different section: treat them as near, and weigh a bar where it matters. The drawn outline leaves out the V grooves across each corner (1.50 wide on the drawing) and the rounds, so it comes out heavier and stiffer than the overview's figures.",
  "name": "profile-1515-openbeam",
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
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 15,
      "unit": "mm",
      "rule": "Across the section: 15 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 15,
      "unit": "mm",
      "rule": "Up the section: 15 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 0.25,
      "unit": "mm",
      "rule": "Outside corners: R0.25 [0.010 in] on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-3-openbeam",
      "rule": "Every face has the OpenBeam slot: \"Each of the 4 slots are designed to capture a regular DIN934 M3 nut\"",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 2.6,
      "unit": "mm",
      "rule": "Core hole: Ø2.600 ±0.120 on the drawing",
      "kind": "spec",
      "source": "MakerBeam B.V., \"overview specifications MB, MBXL, OB with pictures\" (20161130), in MakerBeam B.V.'s technical drawings folder, https://www.makerbeam.com/technical-drawings/",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M3",
      "rule": "\"The hole that runs down the extrusion is sized for an M3 sized tap\". It is not threaded as sold: \"OpenBeam has a hollow core but does NOT have threaded ends\"",
      "kind": "spec",
      "source": "OpenBeam USA, \"About\" page as the Internet Archive saved it on 2017-07-16, http://www.openbeamusa.com/about/",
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
    }
  }
};
