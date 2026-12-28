// Made from bldc2204.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change bldc2204.json, not this file, and run the script again.
export default {
  "_doc": "A 2204 brushless gimbal motor, 260 KV. Gimbal motors are wound for torque at low speed, the only kind worth driving a joint directly. Its bolt pattern changes from one maker to the next: measure yours before cutting. kind as in x1c.json. Mounting face at z = 0, shaft up +z from the origin. The face at z = 0 is the motor's base; the bell turns above it.",
  "name": "bldc2204",
  "part": "motor",
  "rules": {
    "type": {
      "value": "brushless",
      "rule": "A brushless motor",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "body_shape": {
      "value": "round",
      "rule": "A round bell",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "body_diameter": {
      "value": 27.85,
      "unit": "mm",
      "rule": "Bell diameter",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "body_length": {
      "value": 0,
      "unit": "mm",
      "rule": "Nothing below the base",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "body_top": {
      "value": 13.1,
      "unit": "mm",
      "rule": "Height of the bell above the base",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "boss_diameter": {
      "value": 8,
      "unit": "mm",
      "rule": "Hub round the centre",
      "kind": "estimate",
      "source": "as commonly made; measure yours",
      "checked": "2026-11-08"
    },
    "boss_height": {
      "value": 0,
      "unit": "mm",
      "rule": "No boss below the base",
      "kind": "estimate",
      "source": "as commonly made; measure yours",
      "checked": "2026-11-08"
    },
    "shaft_diameter": {
      "value": 3.4,
      "unit": "mm",
      "rule": "The hollow centre's bore: the output is the bell, not a shaft",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "shaft_length": {
      "value": 0,
      "unit": "mm",
      "rule": "The output is the bell itself: no shaft stands proud",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "shaft_flats": {
      "value": 0,
      "unit": "",
      "rule": "A bore, no flats",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "mount_pattern": {
      "value": "square",
      "rule": "Four holes on a square",
      "kind": "estimate",
      "source": "varies by maker; measure yours",
      "checked": "2026-11-08"
    },
    "mount_hole_spacing": {
      "value": 12,
      "unit": "mm",
      "rule": "Hole centres along each side",
      "kind": "estimate",
      "source": "varies by maker; measure yours",
      "checked": "2026-11-08"
    },
    "mount_hole_thread": {
      "value": "M2",
      "rule": "Tapped holes in the base",
      "kind": "estimate",
      "source": "varies by maker; measure yours",
      "checked": "2026-11-08"
    },
    "mount_hole_depth": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Thread depth in the base",
      "kind": "estimate",
      "source": "varies by maker; measure yours",
      "checked": "2026-11-08"
    },
    "cable_width": {
      "value": 6,
      "unit": "mm",
      "rule": "Room for the three leads",
      "kind": "estimate",
      "source": "as commonly made; measure yours",
      "checked": "2026-11-08"
    },
    "mass": {
      "value": 0.024,
      "unit": "kg",
      "rule": "Mass of the motor",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "rated_voltage": {
      "value": 12,
      "unit": "V",
      "rule": "Working voltage, low end (12 to 24 V)",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "rated_current": {
      "value": 0.6,
      "unit": "A",
      "rule": "Most current it works at",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "kv": {
      "value": 260,
      "unit": "rpm/V",
      "rule": "Speed per volt",
      "kind": "community",
      "source": "2204 260KV brushless gimbal motor, a shop's listing, not its maker's own document (2204 gimbal motors differ from maker to maker: measure yours), https://robu.in/?p=57801",
      "checked": "2026-11-08"
    },
    "resistance": {
      "value": 10,
      "unit": "ohm",
      "rule": "Winding resistance between two of its three leads. No maker of a 2204 260KV motor publishes it: gimbal motors are wound to about 10 ohm (2 to 20). Measure yours between two leads",
      "kind": "estimate",
      "source": "OlliW, Brushless gimbal motors, https://www.olliw.eu/?p=14371",
      "checked": "2026-12-01"
    }
  }
};
