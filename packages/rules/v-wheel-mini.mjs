// Made from v-wheel-mini.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change v-wheel-mini.json, not this file, and run the script again.
export default {
  "_doc": "OpenBuilds' Mini V Wheel in Delrin (part 165): a smaller wheel for V-Slot's track, on two MR105 bearings, with the mini eccentric spacer that sets its preload. Its rim and bearing seats are read off OpenBuilds' drawing; the plastic's figures are Delrin 150's, the grade not being named. OpenBuilds shares its designs under CC BY-SA 4.0: dimensions are taken, the shape is drawn by the kit from them.",
  "name": "v-wheel-mini",
  "part": "wheel",
  "rules": {
    "wheel_diameter": {
      "value": 15.23,
      "unit": "mm",
      "rule": "Outside diameter, at the flat of the rim: 15.23 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_width": {
      "value": 8.8,
      "unit": "mm",
      "rule": "Width along the axle, 8.80 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_flat": {
      "value": 5.78,
      "unit": "mm",
      "rule": "The flat at the rim's tip: the drawing puts its edges 1.51 and 7.29 mm from one face, so 5.78 wide",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_seat_depth": {
      "value": 3.9,
      "unit": "mm",
      "rule": "Each bearing's seat, 10 mm across and 3.90 deep from its face",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_angle": {
      "value": 90,
      "unit": "deg",
      "rule": "Its two flanks are each at 45 degrees to its axle, as drawn: a 90 degree V, the angle of V-Slot's track",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_bearing": {
      "value": "bearing-mr105",
      "rule": "It runs on two mr105 bearings pressed into its seats, one from each face",
      "kind": "spec",
      "source": "OpenBuilds Part Store, \"Xtreme Mini V Wheel Kit\": bearings 105zz, 5 x 10 x 4 mm, as a web search read the page https://us.openbuilds.com/xtreme-mini-v-wheel-kit on 2026-11-17 (the page itself did not load here)",
      "checked": "2026-11-17"
    },
    "wheel_bearings": {
      "value": 2,
      "unit": "",
      "rule": "Two bearings, side by side with the lip between them",
      "kind": "spec",
      "source": "OpenBuilds Part Store, \"Xtreme Mini V Wheel Kit\": bearings 105zz, 5 x 10 x 4 mm, as a web search read the page https://us.openbuilds.com/xtreme-mini-v-wheel-kit on 2026-11-17 (the page itself did not load here)",
      "checked": "2026-11-17"
    },
    "wheel_lip": {
      "value": 1,
      "unit": "mm",
      "rule": "The lip between the two bearing seats, 1.0 mm wide as drawn",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_material": {
      "value": "delrin",
      "rule": "Moulded in Delrin (acetal homopolymer, black); a polycarbonate wheel of the same drawing is sold as Xtreme and is not this set",
      "kind": "community",
      "source": "Electrokit, \"Solid V Wheel Kit\" (an OpenBuilds kit, page marked outdated): the kit holds 1 Solid V Wheel, 2 ball bearings 625 2RS, 2 5 mm precision shims and a lock nut with nylon insert; \"Material - Delrin (black)\", https://www.electrokit.com/en/solid-v-wheel-kit",
      "checked": "2026-11-17"
    },
    "wheel_modulus": {
      "value": 3100,
      "unit": "MPa",
      "rule": "The tensile modulus of Delrin 150, for the wheel's contact on its track: OpenBuilds does not name the grade, so this is the common extrusion grade's",
      "kind": "community",
      "source": "Trident Plastics, technical data sheet \"Delrin 150 NC010\": tensile modulus 3100 MPa (ISO 527-2), https://plastics.tridentplastics.com/Asset/TDS_Delrin150%20NC010.pdf, as a web search read it",
      "checked": "2026-11-17"
    },
    "wheel_poisson": {
      "value": 0.35,
      "unit": "",
      "rule": "Poisson's ratio of acetal: a usual figure for it, not read from a data sheet here",
      "kind": "estimate",
      "source": "A working figure of @rulecad/frames: no data sheet read gives it",
      "checked": "2026-11-17"
    },
    "wheel_contact_stress": {
      "value": 36,
      "unit": "MPa",
      "rule": "The contact pressure the rim is held to: Delrin's compressive stress at 1% deformation, so the rim does not take a flat. Taken as the Hertz peak pressure of the rim on the track",
      "kind": "community",
      "source": "HPC Europe, Delrin data sheet: compressive stress 36 N/mm2 at 1% deformation (ASTM D695), https://www.hpceurope.com/docFichesTechniques/DelrinPlastic.pdf, as a web search read it",
      "checked": "2026-11-17"
    },
    "wheel_thread": {
      "value": "M5",
      "rule": "It turns on an M5 screw through its bearings' 5 mm bores",
      "kind": "spec",
      "source": "OpenBuilds Part Store, \"Xtreme Mini V Wheel Kit\": bearings 105zz, 5 x 10 x 4 mm, as a web search read the page https://us.openbuilds.com/xtreme-mini-v-wheel-kit on 2026-11-17 (the page itself did not load here)",
      "checked": "2026-11-17"
    },
    "wheel_eccentric": {
      "value": "eccentric-mini-6-openbuilds",
      "rule": "The eccentric spacer made for it, under the wheels on one side of a plate to set their preload",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel (parts 165 and 874)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "spacer_diameter": {
      "value": 10,
      "unit": "mm",
      "rule": "The plain aluminium spacer under a fixed wheel: 10 mm across",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Aluminum Spacers\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "spacer_bore": {
      "value": 5.1,
      "unit": "mm",
      "rule": "Its bore, 5.10 mm",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Aluminum Spacers\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "spacer_lengths": {
      "value": [
        3,
        6,
        9,
        20,
        35,
        40
      ],
      "unit": "mm",
      "rule": "The metric lengths it is sold in: 3, 6, 9, 20, 35 and 40 mm (and 1/8, 1/4 and 1 1/2 inch)",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Aluminum Spacers\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_plate_across": {
      "value": 31.9,
      "unit": "mm",
      "rule": "OpenBuilds' Mini V Wheel Plate puts its eccentric holes at 9.05 and its fixed holes at 40.95: 31.90 between the wheels' axles across a 20 mm rail",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel Plate (part 565)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "wheel_plate_hole": {
      "value": 5.1,
      "unit": "mm",
      "rule": "The mini plate's hole for a fixed wheel's screw, 5.10",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini V Wheel Plate (part 565)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    }
  }
};
