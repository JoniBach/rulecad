// Made from profile-3060-bosch.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-3060-bosch.json, not this file, and run the script again.
export default {
  "_doc": "Bosch Rexroth strut profile 30x60: 60 x 30 mm with the 8 mm slot, anodised. Dimensions and section figures are from the MGE 14.0 catalogue, which prints them to 0.1 cm² and 0.1 cm⁴: on a section this small that is a step of several percent. It is described lying flat, so inertia_x is the smaller second moment (the catalogue's Iy). The drawn outline leaves out the four notches round each bore, the V marks on the core and the rounded corners of the hollows.",
  "name": "profile-3060-bosch",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted strut profile",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 30,
      "unit": "mm",
      "rule": "Slots 30 mm apart",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 60,
      "unit": "mm",
      "rule": "Across the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 30,
      "unit": "mm",
      "rule": "Up the section",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 2,
      "unit": "mm",
      "rule": "Outside corners, R 2 on the range's drawing",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-bosch",
      "rule": "Every face has Rexroth's 8 mm slot",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 26.6,
      "unit": "mm",
      "rule": "The closed hollow between the two cells, out to a wall of about 1.7 mm at each face. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 10.3,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 10.3 mm, then closes in along the webs to each cell's core. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_depth": {
      "value": 8.6,
      "unit": "mm",
      "rule": "The hollow reaches about 8.6 mm to each side of the line between the cells, a little short of a slot's depth. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 7.3,
      "unit": "mm",
      "rule": "Centre bore, ø7,3 on the range's drawing across its round part (it has four notches, left out here); tolerance -0,1 +0,2",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M8",
      "rule": "Standard profile finishing \"M8\":  the thread cut in the end of this bore",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 4.2,
      "unit": "mm",
      "rule": "A closed hollow in each corner, about 4.2 mm square with rounded corners (drawn square here). Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.3,
      "unit": "mm",
      "rule": "The wall outside each corner hollow. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off the section drawing on Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-15, as republished by RS Components (document A700000009494056) (the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 550,
      "unit": "mm²",
      "rule": "Profile surface A = 5.5 cm²",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 51000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 5.1 cm⁴ (the catalogue's Iy: bending across the 30 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 196000,
      "unit": "mm⁴",
      "rule": "Moment of inertia 19.6 cm⁴ (the catalogue's Ix: bending across the 60 mm)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 3900,
      "unit": "mm³",
      "rule": "Moment of resistance 3.9 cm³ (the catalogue's Wy)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 7000,
      "unit": "mm³",
      "rule": "Moment of resistance 7 cm³ (the catalogue's Wx)",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "torsion_constant": {
      "value": 26000,
      "unit": "mm⁴",
      "rule": "Torsion index It = 2.6 cm⁴, from the strut profiles' overview table",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-3, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 1.5,
      "unit": "kg/m",
      "rule": "Weight m = 1.5 kg/m",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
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
      "rule": "Sold in packs of 10 bars of 6070 mm usable length",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Cut to length from 50 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6070,
      "unit": "mm",
      "rule": "Cut to length up to 6070 mm",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 2-19, as republished by RS Components (document A700000009494056)",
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
      "value": 0.57,
      "unit": "deg/m",
      "rule": "Longitudinal torsional tolerance: T = 1,2 mm across a width of up to 100 mm over L = 2000 mm, to DIN EN 12020-2. Across this section's 60 mm that is 0.57 degrees a metre",
      "kind": "spec",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 18-13, as republished by RS Components (document A700000009494056)",
      "checked": "2026-11-15"
    }
  }
};
