// Made from n20.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change n20.json, not this file, and run the script again.
export default {
  "_doc": "An N20 gear motor, as Pololu's 100:1 HP 6 V Micro Metal Gearmotor. Unbranded N20s look the same but vary widely: treat their torque as about half this until measured. Give ratio for another gearbox, and the torque and speed follow it. kind as in x1c.json. Mounting face at z = 0, shaft up +z from the origin.",
  "name": "n20",
  "part": "motor",
  "rules": {
    "type": {
      "value": "dc",
      "rule": "A brushed DC motor with its gearbox built in",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "body_shape": {
      "value": "box",
      "rule": "A 12 × 10 mm section",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "body_width": {
      "value": 12,
      "unit": "mm",
      "rule": "Gearbox and can width",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "body_depth": {
      "value": 10,
      "unit": "mm",
      "rule": "Gearbox and can depth",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "body_length": {
      "value": 25,
      "unit": "mm",
      "rule": "Gearbox and can length, mounting face to back (9 mm gearbox on all ratios but 1000:1)",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "boss_diameter": {
      "value": 4,
      "unit": "mm",
      "rule": "Bearing boss round the shaft",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "boss_height": {
      "value": 0.7,
      "unit": "mm",
      "rule": "Boss height above the gearbox's face",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "shaft_diameter": {
      "value": 3,
      "unit": "mm",
      "rule": "Output shaft diameter",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "shaft_length": {
      "value": 10,
      "unit": "mm",
      "rule": "Shaft length from the mounting face (9 mm from the boss)",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flat_across": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Across the shaft and its D flat",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flat_length": {
      "value": 8,
      "unit": "mm",
      "rule": "Length of the D flat",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "shaft_flats": {
      "value": 1,
      "unit": "",
      "rule": "One flat: a D shaft",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "mount_pattern": {
      "value": "pair",
      "rule": "Two tapped holes in the gearbox's face, either side of the shaft",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "mount_hole_spacing": {
      "value": 9,
      "unit": "mm",
      "rule": "Between the two holes",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "mount_hole_thread": {
      "value": "M1.6",
      "rule": "Tapped holes in the gearbox's face",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "mount_hole_depth": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Thread depth in the gearbox",
      "kind": "estimate",
      "source": "through its front plate; measure yours",
      "checked": "2026-11-08"
    },
    "cable_width": {
      "value": 10,
      "unit": "mm",
      "rule": "Room for the terminals at the back",
      "kind": "spec",
      "source": "Pololu Micro Metal Gearmotors datasheet rev 6.2, drawings for precious-metal brushes, https://www.pololu.com/file/0J1487/pololu-micro-metal-gearmotors-rev-5-1.pdf",
      "checked": "2026-11-08"
    },
    "mass": {
      "value": 0.0095,
      "unit": "kg",
      "rule": "Mass of the motor",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "rated_voltage": {
      "value": 6,
      "unit": "V",
      "rule": "Rated voltage",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "ratio": {
      "value": 100.37,
      "unit": ":1",
      "rule": "Built-in gearbox (the catalogue's motor)",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "stall_torque": {
      "value": 0.1667,
      "unit": "N m",
      "rule": "Stall torque at the output at 6 V: 1.7 kg cm",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "no_load_speed": {
      "value": 310,
      "unit": "rpm",
      "rule": "Free-running output speed at 6 V (±20%)",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "stall_current": {
      "value": 1.6,
      "unit": "A",
      "rule": "Stall current at 6 V",
      "kind": "spec",
      "source": "Pololu 100:1 Micro Metal Gearmotor HP 6V, https://www.pololu.com/product/1101/specs",
      "checked": "2026-11-08"
    },
    "torque_limit": {
      "value": 0.1961,
      "unit": "N m",
      "rule": "Most the gearbox should see, even for an instant: 2 kg cm",
      "kind": "spec",
      "source": "https://www.pololu.com/product/1101",
      "checked": "2026-11-08"
    }
  }
};
