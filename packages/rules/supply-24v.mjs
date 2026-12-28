// Made from supply-24v.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change supply-24v.json, not this file, and run the script again.
export default {
  "_doc": "24 V enclosed switching supplies, by current: Mean Well's LRS series. Unbranded boxes sold by a round current are community until measured (their makers publish no drawings): choose an LRS model at or above the current you need here, or measure yours. The default is LRS-100-24; the variants carry each model's current and body. kind as in x1c.json. Body in the x-y plane, the long side along x.",
  "name": "supply-24v",
  "part": "supply",
  "variants": {
    "LRS-50-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 2.2,
        "output_power": 50,
        "body_width": 99,
        "body_depth": 82,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            -29,
            -0.5,
            26,
            -0.5
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-50 specification sheet, mechanical specification, case 239A: 20.5 mm along from the terminal end and 55 mm on, 40.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-50/LRS-50-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M3",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-50 specification sheet, mechanical specification, case 239A: 20.5 mm along from the terminal end and 55 mm on, 40.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-50/LRS-50-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-50 specification sheet, mechanical specification, case 239A: 20.5 mm along from the terminal end and 55 mm on, 40.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-50/LRS-50-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    },
    "LRS-75-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 3.2,
        "output_power": 75,
        "body_width": 99,
        "body_depth": 97,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            -29,
            -3,
            26,
            -3
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-75 specification sheet, mechanical specification, case 240A: 20.5 mm along from the terminal end and 55 mm on, 45.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-75/LRS-75-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M3",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-75 specification sheet, mechanical specification, case 240A: 20.5 mm along from the terminal end and 55 mm on, 45.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-75/LRS-75-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-75 specification sheet, mechanical specification, case 240A: 20.5 mm along from the terminal end and 55 mm on, 45.5 mm up: https://www.meanwell.com/Upload/PDF/LRS-75/LRS-75-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    },
    "LRS-100-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 4.5,
        "output_power": 100,
        "body_width": 129,
        "body_depth": 97,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            13.5,
            -14.5,
            13.5,
            18.5
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M3",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    },
    "LRS-150-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 6.5,
        "output_power": 150,
        "body_width": 159,
        "body_depth": 97,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            -55.5,
            -16.5,
            22.5,
            -16.5
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-150 specification sheet, mechanical specification, case 241A: 24 mm along from the terminal end and 78 mm on, 32 mm up: https://www.meanwell.com/Upload/PDF/LRS-150/LRS-150-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M3",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-150 specification sheet, mechanical specification, case 241A: 24 mm along from the terminal end and 78 mm on, 32 mm up: https://www.meanwell.com/Upload/PDF/LRS-150/LRS-150-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-150 specification sheet, mechanical specification, case 241A: 24 mm along from the terminal end and 78 mm on, 32 mm up: https://www.meanwell.com/Upload/PDF/LRS-150/LRS-150-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    },
    "LRS-200-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 8.8,
        "output_power": 200,
        "body_width": 215,
        "body_depth": 115,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            -75,
            -25,
            75,
            -25,
            -75,
            25,
            75,
            25
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-200 specification sheet, mechanical specification, case 207: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-200/LRS-200-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M4",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-200 specification sheet, mechanical specification, case 207: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-200/LRS-200-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-200 specification sheet, mechanical specification, case 207: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-200/LRS-200-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    },
    "LRS-350-24": {
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09",
      "values": {
        "output_voltage": 24,
        "output_current": 14.6,
        "output_power": 350,
        "body_width": 215,
        "body_depth": 115,
        "body_length": 30
      },
      "rules": {
        "mount_holes": {
          "value": [
            -75,
            -25,
            75,
            -25,
            -75,
            25,
            75,
            25
          ],
          "unit": "mm",
          "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
          "kind": "spec",
          "source": "Mean Well LRS-350 specification sheet, mechanical specification, case 207A: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-350/LRS-350-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_thread": {
          "value": "M4",
          "rule": "The base holes' thread",
          "kind": "spec",
          "source": "Mean Well LRS-350 specification sheet, mechanical specification, case 207A: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-350/LRS-350-SPEC.PDF",
          "checked": "2026-11-17"
        },
        "mount_hole_reach": {
          "value": 3,
          "unit": "mm",
          "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
          "kind": "spec",
          "source": "Mean Well LRS-350 specification sheet, mechanical specification, case 207A: 32.5 mm along from the terminal end and 150 mm on, 32.5 mm up and 50 mm above that: https://www.meanwell.com/Upload/PDF/LRS-350/LRS-350-SPEC.PDF",
          "checked": "2026-11-17"
        }
      }
    }
  },
  "rules": {
    "output_voltage": {
      "value": 24,
      "unit": "V",
      "rule": "Output voltage (adjustable a little on the unit)",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "output_current": {
      "value": 4.5,
      "unit": "A",
      "rule": "Rated output current of LRS-100-24",
      "kind": "community",
      "source": "Mean Well LRS series table as listed by a distributor, https://www.ledsupply.com/power-supplies/mean-well-lrs-enclosed",
      "checked": "2026-11-09"
    },
    "output_power": {
      "value": 100,
      "unit": "W",
      "rule": "Rated output power of LRS-100-24",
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
    },
    "mass": {
      "value": 0.34,
      "unit": "kg",
      "rule": "Mass of LRS-100-24, as listed; measure yours",
      "kind": "community",
      "source": "https://www.kaufland.at/product/460016879/",
      "checked": "2026-11-09"
    },
    "mount_holes": {
      "value": [
        13.5,
        -14.5,
        13.5,
        18.5
      ],
      "unit": "mm",
      "rule": "The case's tapped mounting holes in its base. Centres in mm from the middle of the case's base, x then y for each hole: x along its length, the terminal block at the -x end, y across, seen from above as Mean Well's plan view draws them (y from its lower edge less half the width)",
      "kind": "spec",
      "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
      "checked": "2026-11-17"
    },
    "mount_hole_thread": {
      "value": "M3",
      "rule": "The base holes' thread",
      "kind": "spec",
      "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
      "checked": "2026-11-17"
    },
    "mount_hole_reach": {
      "value": 3,
      "unit": "mm",
      "rule": "The farthest a screw may go into a base hole, as Mean Well gives it (L = 3.0 on its drawing)",
      "kind": "spec",
      "source": "Mean Well LRS-100 specification sheet, mechanical specification, case 238A: 78 mm along from the terminal end, 34 mm up and 33 mm above that: https://www.meanwell.com/Upload/PDF/LRS-100/LRS-100-SPEC.PDF",
      "checked": "2026-11-17"
    }
  }
};
