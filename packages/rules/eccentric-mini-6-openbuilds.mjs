// Made from eccentric-mini-6-openbuilds.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change eccentric-mini-6-openbuilds.json, not this file, and run the script again.
export default {
  "_doc": "OpenBuilds' Mini Eccentric Spacer 6mm (part 706), for the Mini V Wheel: a smaller hex on a 10 mm flange. Read off OpenBuilds' drawing.",
  "name": "eccentric-mini-6-openbuilds",
  "part": "eccentric",
  "rules": {
    "eccentric_offset": {
      "value": 0.79,
      "unit": "mm",
      "rule": "Its bore stands 0.79 mm off its rim's axis, so a half turn moves the wheel 1.58 mm",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_height": {
      "value": 6,
      "unit": "mm",
      "rule": "Its cam height, between the plate and the wheel: 6 mm (a V-groove or a flat marks the 6 mm one from the 1/4 inch one)",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_rim_diameter": {
      "value": 7.11,
      "unit": "mm",
      "rule": "The round rim under it that turns in the plate's hole: 7.11 across",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_rim_height": {
      "value": 2.5,
      "unit": "mm",
      "rule": "How far its rim reaches below the cam into the plate: 2.50",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_hole": {
      "value": 7.2,
      "unit": "mm",
      "rule": "The hole OpenBuilds' plates give the rim: 7.20",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"V-Slot Gantry Plate 20mm (part 935)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_bore": {
      "value": 5,
      "unit": "mm",
      "rule": "Its bore, for the wheel's M5 screw: 5",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "material": {
      "value": "stainless steel",
      "rule": "Stainless steel, as drawn",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "eccentric_hex": {
      "value": 7.87,
      "unit": "mm",
      "rule": "Its hex is 7.87 mm across the flats: an 8 mm spanner turns it",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"Mini Eccentric Spacer 6mm (part 706)\", as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    }
  }
};
