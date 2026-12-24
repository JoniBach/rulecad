// Made from profile-4080-bosch-l.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4080-bosch-l.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth strut profile 40x80L: 80 x 40 mm with the 10 mm slot, anodised. Dimensions and section figures are from the MGE 14.0 catalogue, which prints them to 0.1 cm² and 0.1 cm⁴: on a section this small that is a step of several percent. It is described lying flat, so inertia_x is the smaller second moment (the catalogue's Iy). The drawn outline leaves out the true shape of the corner hollows (drawn as squares of about the same area), the bores' square form with their notches (drawn round) and the steps that thin each lip toward the opening, so it comes out heavier than the catalogue's figures.",
  "name": "profile-4080-bosch-l",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted strut profile",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "Slots 40 mm apart",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 80,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 3,
      "unit": "mm",
      "rule": "Outside corners, R 3 on the range's drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-10-bosch",
      "rule": "Every face has Rexroth's 10 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 34.5,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, out to a wall of about 2.8 mm at each face. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 15.9,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 15.9 mm, then closes in along the webs to each cell's core. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 10,
      "unit": "mm",
      "rule": "Centre bore, ø10 on the range's drawing across its round part (it has four notches, left out here); tolerance ±0,15",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M12",
      "rule": "Standard profile finishing \"M12\":  the thread cut in the end of this bore",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 7,
      "unit": "mm",
      "rule": "Each corner has a closed hollow shaped like a fat L, about 50 mm² by the drawing. It is drawn here as a square hollow of that area. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.5,
      "unit": "mm",
      "rule": "The wall outside each corner hollow. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-23, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 990,
      "unit": "mm²",
      "rule": "Profile surface A = 9.9 cm²",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 173000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 17.3 cm⁴ (the catalogue's Iy: bending across the 40 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 634000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 63.4 cm⁴ (the catalogue's Ix: bending across the 80 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 8700,
      "unit": "mm³",
      "rule": "Moment of resistance 8.7 cm³ (the catalogue's Wy)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 15900,
      "unit": "mm³",
      "rule": "Moment of resistance 15.9 cm³ (the catalogue's Wx)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 80200,
      "unit": "mm⁴",
      "rule": "Torsion index It = 8.02 cm⁴, from the strut profiles' overview table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-4, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 2.7,
      "unit": "kg/m",
      "rule": "Weight m = 2.7 kg/m",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "EN AW-6060",
      "rule": "Material designation for Rexroth strut profiles: EN AW - Al MgSi, EN AW - 6060 (no temper is given)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-12, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6060-rexroth",
      "rule": "The kit's rule set for Rexroth's 6060, from the catalogue's technical data",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-12, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        6070
      ],
      "unit": "mm",
      "rule": "Sold in packs of 12 bars of 6070 mm usable length",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6070,
      "unit": "mm",
      "rule": "Cut to length up to 6070 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-29, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "straightness_per_metre": {
      "value": 0.75,
      "unit": "mm/m",
      "rule": "Longitudinal straightness: at most 1,5 mm over L = 2000 mm (and 0,3 mm in any 300 mm), to DIN EN 12020-2",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "twist_per_metre": {
      "value": 0.43,
      "unit": "deg/m",
      "rule": "Longitudinal torsional tolerance: T = 1,2 mm across a width of up to 100 mm over L = 2000 mm, to DIN EN 12020-2. Across this section's 80 mm that is 0.43 degrees a metre",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    }
  }
};
