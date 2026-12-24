// Made from slot-10-bosch.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-10-bosch.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth's 10 mm slot, as its 40 mm strut profiles have it. Opening (10), cavity width (20,1) and depth (12,5) are printed on the catalogue's drawing; the width of the floor and the angle of the flanks are scaled off it, and say so. The drawn slot leaves out the small rib at the tip of each lip.",
  "name": "slot-10-bosch",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 10,
      "unit": "mm",
      "rule": "Slot width between the lips, 10 on the drawing (tolerance +0.4)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 6,
      "unit": "mm",
      "rule": "From the face to the underside of the lip where it meets the cavity's wall: the drawing's 6. At the opening the lip is stepped and a little thinner",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20.1,
      "unit": "mm",
      "rule": "Width under the lips, 20,1 on the drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 12.5,
      "unit": "mm",
      "rule": "From the face to the core, 12,5 on the drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 12.2,
      "unit": "mm",
      "rule": "Width of the flat floor, where the flanks land on the core: the drawing shows walls straight down to 8.55 mm below the face, then flanks closing in. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as drawn. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-10-bosch",
      "rule": "It takes Rexroth's 10 mm slot nuts",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    }
  }
};
