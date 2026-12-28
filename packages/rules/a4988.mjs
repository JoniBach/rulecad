// Made from a4988.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change a4988.json, not this file, and run the script again.
export default {
  "_doc": "An A4988 stepper driver module on the StepStick footprint, as made by Pololu (its 2017 and later boards, Rs = 0.068 ohm). Pololu's figures are spec. Board and row sizes are community: they match Pololu's DRV8825 drawing, which says its module size and pinout follow the A4988's. Clone boards differ most in their sense resistor, so read the variants, and every clone figure is community until measured. Board in the x-y plane, the header rows along x.",
  "name": "a4988",
  "part": "driver",
  "variants": {
    "pre-2017-green": {
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09",
      "values": {
        "sense_resistor": 0.05,
        "vref_gain": 2.5
      }
    },
    "red-clone-R100": {
      "kind": "community",
      "source": "most unbranded red boards use 0.1 ohm; read the resistor on yours, https://zbotic.in/stepper-motor-current-setting-a4988-vref-calculation-guide/",
      "checked": "2026-11-09",
      "values": {
        "sense_resistor": 0.1,
        "vref_gain": 1.25
      }
    }
  },
  "rules": {
    "motor_voltage_min": {
      "value": 8,
      "unit": "V",
      "rule": "Least motor supply (VMOT)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "motor_voltage_max": {
      "value": 35,
      "unit": "V",
      "rule": "Most motor supply (VMOT)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "logic_voltage_min": {
      "value": 3,
      "unit": "V",
      "rule": "Least logic supply (VDD)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "logic_voltage_max": {
      "value": 5.5,
      "unit": "V",
      "rule": "Most logic supply (VDD)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "current_bare": {
      "value": 1,
      "unit": "A",
      "rule": "Continuous per coil, about, with no heat sink or moving air",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "current_cooled": {
      "value": 2,
      "unit": "A",
      "rule": "Most per coil, with sufficient added cooling",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "sense_resistor": {
      "value": 0.068,
      "unit": "ohm",
      "rule": "Sense resistor on the boards made since 2017 (older green boards 0.050)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "vref_formula": {
      "value": "Imax = Vref / (8 * Rs)",
      "rule": "The current limit from the voltage on the trimmer. In full step each coil carries about 0.7 of the limit",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "vref_gain": {
      "value": 1.838,
      "unit": "A/V",
      "rule": "Limit per volt of Vref: 1 / (8 * 0.068). 0.8 V sets 1.47 A",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "vref_max": {
      "value": 4,
      "unit": "V",
      "rule": "The most the reference pin takes: its input range is 0 to 4 V",
      "kind": "spec",
      "source": "Allegro A4988 datasheet, Reference Input Voltage Range, https://www.pololu.com/file/0J450/A4988.pdf",
      "checked": "2026-12-01"
    },
    "current_measure": {
      "value": "peak",
      "rule": "The trimmer sets the peak current per coil (ITripMAX), and the current limits above are peaks too",
      "kind": "spec",
      "source": "Allegro A4988 datasheet, ITripMAX = VREF / (8 RS), https://www.pololu.com/file/0J450/A4988.pdf",
      "checked": "2026-12-01"
    },
    "microsteps": {
      "value": "1, 1/2, 1/4, 1/8, 1/16",
      "rule": "Full down to sixteenth, set with MS1, MS2 and MS3",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "max_microsteps": {
      "value": 16,
      "unit": "",
      "rule": "The finest division of a full step",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "thermal_shutdown": {
      "value": 165,
      "unit": "degC",
      "rule": "The chip stops above this temperature, typically, with 15 degrees of hysteresis",
      "kind": "spec",
      "source": "Allegro A4988 datasheet, https://www.pololu.com/file/0J450/A4988.pdf",
      "checked": "2026-11-09"
    },
    "pin_pitch": {
      "value": 2.54,
      "unit": "mm",
      "rule": "Pin spacing along a header row (0.1 in)",
      "kind": "spec",
      "source": "Pololu A4988 carrier, https://www.pololu.com/product/1182",
      "checked": "2026-11-09"
    },
    "row_spacing": {
      "value": 12.7,
      "unit": "mm",
      "rule": "Between the two header rows (0.5 in), from the DRV8825 carrier",
      "kind": "community",
      "source": "Pololu forum, https://forum.pololu.com/t/drv8825-footprint/8060",
      "checked": "2026-11-09"
    },
    "pin_count": {
      "value": 16,
      "unit": "",
      "rule": "Pins in all, eight to a row",
      "kind": "community",
      "source": "Pololu DRV8825 carrier dimension diagram, https://pololu.com/file/0J1075/drv8825-stepper-motor-driver-carrier-high-current-dimension-diagram.pdf",
      "checked": "2026-11-09"
    },
    "body_width": {
      "value": 20.3,
      "unit": "mm",
      "rule": "Board length along the header rows, from the DRV8825 drawing; measure a clone",
      "kind": "community",
      "source": "Pololu DRV8825 carrier dimension diagram, https://pololu.com/file/0J1075/drv8825-stepper-motor-driver-carrier-high-current-dimension-diagram.pdf",
      "checked": "2026-11-09"
    },
    "body_depth": {
      "value": 15.2,
      "unit": "mm",
      "rule": "Board width across the rows, from the DRV8825 drawing; measure a clone",
      "kind": "community",
      "source": "Pololu DRV8825 carrier dimension diagram, https://pololu.com/file/0J1075/drv8825-stepper-motor-driver-carrier-high-current-dimension-diagram.pdf",
      "checked": "2026-11-09"
    },
    "pinout": {
      "value": "EN MS1 MS2 MS3 RST SLP STEP DIR | VMOT GND 2B 2A 1A 1B VDD GND",
      "rule": "The two rows, each from one end to the other. Tie RST to SLP to enable the board. Compare with your board's silkscreen",
      "kind": "community",
      "source": "https://shillehtek.com/blogs/shillehtek-product-manuals/shillehtek-original-a4988-stepper-motor-driver-with-heatsink-manual",
      "checked": "2026-11-09"
    }
  }
};
