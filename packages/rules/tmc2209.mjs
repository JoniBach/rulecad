// Made from tmc2209.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change tmc2209.json, not this file, and run the script again.
export default {
  "_doc": "A TMC2209 stepper driver module on the StepStick footprint (BigTreeTech and FYSETC boards, Rsense = 0.11 ohm), a hobby module whose figures are community until measured. Trinamic's own datasheet could not be read, so its figures are from the module makers' pages, and its thermal limits are left out. In UART mode the current is set in software: this set's Vref figures apply to step and direction use. Board in the x-y plane, the header rows along x.",
  "name": "tmc2209",
  "part": "driver",
  "rules": {
    "motor_voltage_min": {
      "value": 4.75,
      "unit": "V",
      "rule": "Least motor supply (VM)",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "motor_voltage_max": {
      "value": 29,
      "unit": "V",
      "rule": "Most motor supply (VM) from the features list; the same page and BigTreeTech also give 28 V",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "logic_voltage_min": {
      "value": 3,
      "unit": "V",
      "rule": "Least logic supply (VIO)",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "logic_voltage_max": {
      "value": 5,
      "unit": "V",
      "rule": "Most logic supply (VIO)",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "current_bare": {
      "value": 1.2,
      "unit": "A",
      "rule": "Continuous RMS per coil, without a heat sink: FYSETC's figure for the SilentStepStick boards; measure yours",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "current_cooled": {
      "value": 2,
      "unit": "A",
      "rule": "Continuous RMS per coil, the makers' headline rating, with cooling",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "current_peak": {
      "value": 2.8,
      "unit": "A",
      "rule": "Peak per coil, the makers' headline rating",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "sense_resistor": {
      "value": 0.11,
      "unit": "ohm",
      "rule": "The module's sense resistors, 110 milliohms",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "vref_formula": {
      "value": "Irms = 325 mV / (Rsense + 20 mOhm) * 1/sqrt(2) * Vref / 2.5 V",
      "rule": "The RMS coil current set by the voltage on the trimmer, as the module's page gives it from the chip's datasheet. Peak current equals Vref at Rsense 0.11. Use 0.2 to 2.2 V; the board comes set to about 1.2 V (0.9 A RMS)",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "vref_gain": {
      "value": 0.71,
      "unit": "A/V",
      "rule": "RMS current per volt of Vref at Rsense 0.11. 1.2 V sets about 0.85 A RMS",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "vref_max": {
      "value": 2.5,
      "unit": "V",
      "rule": "The most the Vref pin takes (0 to 2.5 V): the current formula reaches its full scale at 2.5 V",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-12-01"
    },
    "current_measure": {
      "value": "rms",
      "rule": "The trimmer sets the RMS current per coil, and current_bare and current_cooled are RMS; current_peak is the peak",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-12-01"
    },
    "microsteps": {
      "value": "1/2, 1/4, 1/8, 1/16 with MS1 and MS2 alone; 1/256 by UART",
      "rule": "MS1 and MS2 pick 1/2 (GND, VIO), 1/4 (VIO, GND), 1/8 (GND, GND), 1/16 (VIO, VIO), and the chip interpolates each step to 1/256",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "max_microsteps": {
      "value": 256,
      "unit": "",
      "rule": "The finest division of a full step, set by UART",
      "kind": "community",
      "source": "FYSETC Silent2209 page, https://fysetc.github.io/Silent2209",
      "checked": "2026-11-09"
    },
    "uart_note": {
      "value": "UART on PDN_UART (J1 pin 4) as BigTreeTech ships it",
      "rule": "To use pin 5 instead, move the board's resistor to the other pads. Check which pin your own board uses",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "pin_pitch": {
      "value": 2.54,
      "unit": "mm",
      "rule": "Pin spacing along a header row (0.1 in), as the StepStick footprint",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "row_spacing": {
      "value": 12.7,
      "unit": "mm",
      "rule": "Between the two header rows, as the StepStick footprint",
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
      "value": 20.32,
      "unit": "mm",
      "rule": "Board length along the header rows; measure yours",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "body_depth": {
      "value": 15.24,
      "unit": "mm",
      "rule": "Board width across the rows; measure yours",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    },
    "pinout": {
      "value": "EN MS1 MS2 PDN_UART (two more, by maker) STEP DIR | VM GND A2 A1 B1 B2 VIO GND",
      "rule": "The two rows, each from one end to the other. Pins 1 to 4, 7 and 8 of J1 are as the StepStick; pins 5 and 6 differ between makers (CLK, a moved PDN/TX), so read your board's silkscreen",
      "kind": "community",
      "source": "BigTreeTech TMC2209 module wiki, https://global.bttwiki.com/TMC2209.html",
      "checked": "2026-11-09"
    }
  }
};
