// Made from 28byj48.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change 28byj48.json, not this file, and run the script again.
export default {
  "_doc": "The 28BYJ-48 geared stepper, 5 V. Its torque varies a good deal between makers: treat every torque here as a floor. Its ratio is 1:64 on the datasheet and about 1:63.68 on most units actually made. kind as in x1c.json. Mounting face at z = 0, shaft up +z from the origin. The shaft is 8 mm from the body's centre.",
  "name": "28byj48",
  "part": "motor",
  "rules": {
    "type": {
      "value": "stepper",
      "rule": "What sort of motor it is, with its gearbox built in",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "body_shape": {
      "value": "round",
      "rule": "A round can",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "body_diameter": {
      "value": 28,
      "unit": "mm",
      "rule": "Can diameter",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "body_length": {
      "value": 19,
      "unit": "mm",
      "rule": "Can length, mounting face to back",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "boss_diameter": {
      "value": 9,
      "unit": "mm",
      "rule": "Boss diameter round the shaft",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "boss_height": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Boss height above the mounting face",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "boss_offset": {
      "value": 8,
      "unit": "mm",
      "rule": "The shaft is this far from the can's centre",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "shaft_diameter": {
      "value": 5,
      "unit": "mm",
      "rule": "Shaft diameter (+0, -0.1)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "shaft_length": {
      "value": 10,
      "unit": "mm",
      "rule": "Shaft length from the mounting face (±0.5)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flat_across": {
      "value": 3,
      "unit": "mm",
      "rule": "Across the two flats (+0, -0.1)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flat_length": {
      "value": 6,
      "unit": "mm",
      "rule": "Length of the flats, back from the shaft's tip (±0.2)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flats": {
      "value": 2,
      "unit": "",
      "rule": "Two flats, opposite each other",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mount_pattern": {
      "value": "pair",
      "rule": "Two ears, either side of the can",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mount_hole_spacing": {
      "value": 35,
      "unit": "mm",
      "rule": "Between the ears' holes (±0.2)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mount_hole_diameter": {
      "value": 4.2,
      "unit": "mm",
      "rule": "The ears' through holes (±0.15)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mount_ear_radius": {
      "value": 3.5,
      "unit": "mm",
      "rule": "Radius of each ear round its hole",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mount_ear_thickness": {
      "value": 1,
      "unit": "mm",
      "rule": "Thickness of the ears (the drawing doesn't give it)",
      "kind": "estimate",
      "source": "pressed steel of about this; measure yours",
      "checked": "2026-11-08"
    },
    "cable_width": {
      "value": 14.6,
      "unit": "mm",
      "rule": "Width of the wire housing on the can",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "cable_reach": {
      "value": 17,
      "unit": "mm",
      "rule": "The housing's far side, from the can's centre",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "mass": {
      "value": 0.03,
      "unit": "kg",
      "rule": "Mass of the motor, about 30 g",
      "kind": "community",
      "source": "https://components101.com/motors/28byj-48-stepper-motor",
      "checked": "2026-11-08"
    },
    "rated_voltage": {
      "value": 5,
      "unit": "V",
      "rule": "Rated voltage",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "resistance": {
      "value": 50,
      "unit": "ohm",
      "rule": "DC resistance per phase (±7%)",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "holding_torque": {
      "value": 0.0343,
      "unit": "N m",
      "rule": "Self-positioning torque at the output, powered (at least)",
      "kind": "community",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "pull_in_torque": {
      "value": 0.0343,
      "unit": "N m",
      "rule": "In-traction torque at the output, at least, measured at 120 Hz (pull_in_rate). Past that it is taken to fall in a straight line to nothing at step_rate, the fastest it starts unloaded",
      "kind": "community",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "pull_in_rate": {
      "value": 120,
      "unit": "Hz",
      "rule": "The step rate the pull-in torque is measured at (half steps)",
      "kind": "community",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-12-01"
    },
    "friction_torque": {
      "value": 0.0588,
      "unit": "N m",
      "rule": "Friction torque of the gearbox, at the output: 600 to 1200 gf cm, the low end taken: this is what holds it unpowered",
      "kind": "community",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "ratio": {
      "value": 64,
      "unit": ":1",
      "rule": "Built-in gearbox",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "step_angle": {
      "value": 5.625,
      "unit": "deg",
      "rule": "Half step at the motor, before the gearbox",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "step_rate": {
      "value": 600,
      "unit": "Hz",
      "rule": "The fastest it starts unloaded (idle in-traction, above 600 Hz; half steps)",
      "kind": "community",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    },
    "temperature_rise": {
      "value": 40,
      "unit": "degC",
      "rule": "Temperature rise at 120 Hz, at most",
      "kind": "spec",
      "source": "28BYJ-48 5 V datasheet (drawing and table), https://cdn.shopify.com/s/files/1/0015/7571/4865/files/datasheet_28BYJ-48.pdf",
      "checked": "2026-11-08"
    }
  }
};
