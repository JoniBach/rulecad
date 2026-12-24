// Made from profile-2040-bosch.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2040-bosch.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth strut profile 20x40: 40 x 20 mm with the 6 mm slot, anodised. Dimensions and section figures are from the MGE 14.0 catalogue, which prints them to 0.1 cm² and 0.1 cm⁴: on a section this small that is a step of several percent. It is described lying flat, so inertia_x is the smaller second moment (the catalogue's Iy). The drawn outline leaves out the four notches round the bore, the V marks on the core and the rib at each lip's tip.",
  "name": "profile-2040-bosch",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted strut profile",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Slots 20 mm apart",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Outside corners, R 1,5 on the range's drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-10, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-bosch",
      "rule": "Every face has Rexroth's 6 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 17,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, out to a wall of about 1.5 mm each side. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-10, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 5,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 5 mm, a wall of about 1.5 mm from each neighbouring slot's cavity. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-10, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "Centre bore, ø5,5 on the range's drawing across its round part (it has four notches, left out here); tolerance -0,1 +0,2",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-10, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "Standard profile finishing \"M6\":  the thread cut in the end of this bore",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 290,
      "unit": "mm²",
      "rule": "Profile surface A = 2.9 cm²",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 12000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 1.2 cm⁴ (the catalogue's Iy: bending across the 20 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 46000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 4.6 cm⁴ (the catalogue's Ix: bending across the 40 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 1400,
      "unit": "mm³",
      "rule": "Moment of resistance 1.4 cm³ (the catalogue's Wy)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 2500,
      "unit": "mm³",
      "rule": "Moment of resistance 2.5 cm³ (the catalogue's Wx)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 6800,
      "unit": "mm⁴",
      "rule": "Torsion index It = 0.68 cm⁴, from the strut profiles' overview table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-3, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.8,
      "unit": "kg/m",
      "rule": "Weight m = 0.8 kg/m",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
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
        3000
      ],
      "unit": "mm",
      "rule": "Sold in packs of 20 bars of 3000 mm usable length",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 3000,
      "unit": "mm",
      "rule": "Cut to length up to 3000 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-13, as republished by RS Components (document A700000009494056)",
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
      "value": 0.86,
      "unit": "deg/m",
      "rule": "Longitudinal torsional tolerance: T = 1,2 mm across a width of up to 100 mm over L = 2000 mm, to DIN EN 12020-2. Across this section's 40 mm that is 0.86 degrees a metre",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    }
  }
};
