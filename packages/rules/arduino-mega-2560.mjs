// Made from arduino-mega-2560.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change arduino-mega-2560.json, not this file, and run the script again.
export default {
  "_doc": "The Arduino Mega 2560 Rev3 (ATmega2560, 16 MHz) as the kit's streamer uses it to drive up to eight stepper axes, each on an external driver: the pins are the streamer's choice, read against the core's pin table. Its outline is community until measured. Board in the x-y plane.",
  "name": "arduino-mega-2560",
  "part": "board",
  "rules": {
    "step_pin_s0": {
      "value": "D22",
      "rule": "Axis 0's STEP to its driver: port A bit 0 (PA0), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s0": {
      "value": "D37",
      "rule": "Axis 0's DIR to its driver: port C bit 0 (PC0); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s0": {
      "value": "A8",
      "rule": "Axis 0's home switch, to ground, read with the pin's pull-up: port K bit 0 (PK0)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s1": {
      "value": "D23",
      "rule": "Axis 1's STEP to its driver: port A bit 1 (PA1), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s1": {
      "value": "D36",
      "rule": "Axis 1's DIR to its driver: port C bit 1 (PC1); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s1": {
      "value": "A9",
      "rule": "Axis 1's home switch, to ground, read with the pin's pull-up: port K bit 1 (PK1)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s2": {
      "value": "D24",
      "rule": "Axis 2's STEP to its driver: port A bit 2 (PA2), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s2": {
      "value": "D35",
      "rule": "Axis 2's DIR to its driver: port C bit 2 (PC2); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s2": {
      "value": "A10",
      "rule": "Axis 2's home switch, to ground, read with the pin's pull-up: port K bit 2 (PK2)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s3": {
      "value": "D25",
      "rule": "Axis 3's STEP to its driver: port A bit 3 (PA3), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s3": {
      "value": "D34",
      "rule": "Axis 3's DIR to its driver: port C bit 3 (PC3); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s3": {
      "value": "A11",
      "rule": "Axis 3's home switch, to ground, read with the pin's pull-up: port K bit 3 (PK3)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s4": {
      "value": "D26",
      "rule": "Axis 4's STEP to its driver: port A bit 4 (PA4), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s4": {
      "value": "D33",
      "rule": "Axis 4's DIR to its driver: port C bit 4 (PC4); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s4": {
      "value": "A12",
      "rule": "Axis 4's home switch, to ground, read with the pin's pull-up: port K bit 4 (PK4)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s5": {
      "value": "D27",
      "rule": "Axis 5's STEP to its driver: port A bit 5 (PA5), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s5": {
      "value": "D32",
      "rule": "Axis 5's DIR to its driver: port C bit 5 (PC5); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s5": {
      "value": "A13",
      "rule": "Axis 5's home switch, to ground, read with the pin's pull-up: port K bit 5 (PK5)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s6": {
      "value": "D28",
      "rule": "Axis 6's STEP to its driver: port A bit 6 (PA6), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s6": {
      "value": "D31",
      "rule": "Axis 6's DIR to its driver: port C bit 6 (PC6); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s6": {
      "value": "A14",
      "rule": "Axis 6's home switch, to ground, read with the pin's pull-up: port K bit 6 (PK6)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "step_pin_s7": {
      "value": "D29",
      "rule": "Axis 7's STEP to its driver: port A bit 7 (PA7), so the streamer steps all eight in one write",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "dir_pin_s7": {
      "value": "D30",
      "rule": "Axis 7's DIR to its driver: port C bit 7 (PC7); port C runs from D37 down to D30",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "limit_pin_s7": {
      "value": "A15",
      "rule": "Axis 7's home switch, to ground, read with the pin's pull-up: port K bit 7 (PK7)",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "enable_pin": {
      "value": "D38",
      "rule": "Every driver's EN, active low, shared: high keeps the motors slack until the streamer is told \"e\"",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "pen_pin": {
      "value": "D11",
      "rule": "A servo's signal, as on the Uno: the streamer's \"p\" command",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    },
    "clock": {
      "value": 16000000,
      "unit": "Hz",
      "rule": "The ATmega2560's crystal: the streamer's timing and the simulation's",
      "kind": "spec",
      "source": "Arduino Mega 2560 Rev3 documentation, \"a 16 MHz crystal oscillator\", https://docs.arduino.cc/hardware/mega-2560/",
      "checked": "2026-11-25"
    },
    "body_width": {
      "value": 101.6,
      "unit": "mm",
      "rule": "Board length, the 4.0 in outline the Mega is usually given; Arduino's datasheet (A000067) could not be read here: measure yours",
      "kind": "community",
      "source": "The Mega 2560's usual 4.0 x 2.1 in outline; Arduino datasheet A000067 not read",
      "checked": "2026-11-25"
    },
    "body_depth": {
      "value": 53.34,
      "unit": "mm",
      "rule": "Board width, 2.1 in, the Uno's width (the Uno's drawing reads 53.2 mm at its scale); measure yours",
      "kind": "community",
      "source": "Arduino UNO R3 datasheet (A000066), 5.4 Board Outline, for the shared 2.1 in width, https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
      "checked": "2026-11-25"
    },
    "board_thickness": {
      "value": 1.6,
      "unit": "mm",
      "rule": "The board",
      "kind": "community",
      "source": "The common 1.6 mm FR-4 board; measure yours",
      "checked": "2026-11-25"
    },
    "pinout": {
      "value": "D22..D29 STEP axes 0..7, D37..D30 DIR axes 0..7, A8..A15 home switches axes 0..7, D38 enable, D11 servo",
      "rule": "The Mega pins the streamer uses; see the rules for each pin",
      "kind": "default",
      "source": "The kit's streamer, arm.ino (built for the Mega), which chose these pins so each set is one port; the ports from ArduinoCore-avr 1.8.8, variants/mega/pins_arduino.h (the pin to port table), https://github.com/arduino/ArduinoCore-avr/blob/1.8.8/variants/mega/pins_arduino.h",
      "checked": "2026-11-25"
    }
  }
};
