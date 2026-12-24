// Made from supply-12v.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change supply-12v.json, not this file, and run the script again.
export default {
  "_doc": "12 V enclosed switching supplies, by current: Mean Well's LRS series. Unbranded boxes sold by a round current are community until measured (their makers publish no drawings): choose an LRS model at or above the current you need here, or measure yours. The default is LRS-100-12; the variants carry each model's current and body. kind as in x1c.json. Body in the x-y plane, the long side along x.",
  "name": "supply-12v",
  "part": "supply",
  "variants": {
    "LRS-50-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 4.2,
        "output_power": 50,
        "body_width": 99,
        "body_depth": 82,
        "body_length": 30
      }
    },
    "LRS-75-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 6,
        "output_power": 75,
        "body_width": 99,
        "body_depth": 97,
        "body_length": 30
      }
    },
    "LRS-100-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 8.5,
        "output_power": 100,
        "body_width": 129,
        "body_depth": 97,
        "body_length": 30
      }
    },
    "LRS-150-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 12.5,
        "output_power": 150,
        "body_width": 159,
        "body_depth": 97,
        "body_length": 30
      }
    },
    "LRS-200-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 17,
        "output_power": 200,
        "body_width": 215,
        "body_depth": 115,
        "body_length": 30
      }
    },
    "LRS-350-12": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 12,
        "output_current": 29,
        "output_power": 350,
        "body_width": 215,
        "body_depth": 115,
        "body_length": 30
      }
    }
  },
  "rules": {
    "output_voltage": {
      "value": 12,
      "unit": "V",
      "rule": "Output voltage (adjustable a little on the unit)",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "output_current": {
      "value": 8.5,
      "unit": "A",
      "rule": "Rated output current of LRS-100-12",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "output_power": {
      "value": 100,
      "unit": "W",
      "rule": "Rated output power of LRS-100-12",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "body_shape": {
      "value": "box",
      "rule": "A rectangular metal case",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "body_width": {
      "value": 129,
      "unit": "mm",
      "rule": "Case length (L)",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "body_depth": {
      "value": 97,
      "unit": "mm",
      "rule": "Case width (W)",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "body_length": {
      "value": 30,
      "unit": "mm",
      "rule": "Case height (H)",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    }
  }
};
