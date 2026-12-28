// Made from cnc-shield-v3.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change cnc-shield-v3.json, not this file, and run the script again.
export default {
  "_doc": "The Arduino CNC shield V3, Protoneer's design, mostly sold as clones. Figures are community until measured: they come from a clone maker's guide and comparisons of the boards, because Protoneer's own pages could not be reached. The revision matters: V3.00 and V3.51 wire the Z limit and spindle pins differently, so read the rule for limit_pin_z. Board in the x-y plane.",
  "name": "cnc-shield-v3",
  "part": "board",
  "rules": {
    "step_pin_x": {
      "value": "D2",
      "rule": "X step pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "dir_pin_x": {
      "value": "D5",
      "rule": "X direction pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "step_pin_y": {
      "value": "D3",
      "rule": "Y step pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "dir_pin_y": {
      "value": "D6",
      "rule": "Y direction pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "step_pin_z": {
      "value": "D4",
      "rule": "Z step pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "dir_pin_z": {
      "value": "D7",
      "rule": "Z direction pin on the Uno",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "enable_pin": {
      "value": "D8",
      "rule": "Enables every driver; active low, shared by all axes",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "limit_pin_x": {
      "value": "D9",
      "rule": "X limit switches, both ends share this pin",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "limit_pin_y": {
      "value": "D10",
      "rule": "Y limit switches, both ends share this pin",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "limit_pin_z": {
      "value": "D11",
      "rule": "Z limit as printed on V3.00 boards and in Grbl 0.8. Grbl 0.9 and later with variable spindle (the default) wants Z limit on D12 and the spindle on D11, so on those firmwares wire Z limit to the board's spindle-enable pin: V3.51 boards already swap them",
      "kind": "community",
      "source": "CNC shield V3 clones and Protoneer boards compared, https://hackaday.io/project/176110/log/190386",
      "checked": "2026-11-09"
    },
    "a_axis": {
      "value": "clone of X, Y or Z, or D12 and D13 for a free fourth axis",
      "rule": "The A socket has no pins of its own: two jumper pairs beside it copy the step and direction of X, Y or Z, or route them to D12 and D13 when firmware drives A independently (D12 and D13 are also the spindle pins, so they can't do both)",
      "kind": "community",
      "source": "https://forum.arduino.cc/t/cnc-shield-v3-using-a/597354",
      "checked": "2026-11-09"
    },
    "spindle_pins": {
      "value": "D12 enable, D13 direction (V3.00); D11 enable/PWM, D13 direction (V3.51)",
      "rule": "The spindle control pins, by board revision",
      "kind": "community",
      "source": "CNC shield V3 clones and Protoneer boards compared, https://hackaday.io/project/176110/log/190386",
      "checked": "2026-11-09"
    },
    "other_pins": {
      "value": "A0 abort, A1 hold, A2 resume, A3 coolant",
      "rule": "The other pins Grbl uses",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "microstep_jumpers": {
      "value": "M0 M1 M2: none full; M0 half; M1 quarter; M0 M1 eighth; M0 M1 M2 sixteenth (A4988) or 1/32 (DRV8825); M2 only 1/16 (DRV8825)",
      "rule": "A jumper on a position pulls that driver's microstep pin high. One set of three under each driver socket",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "motor_voltage_min": {
      "value": 12,
      "unit": "V",
      "rule": "Least motor supply into the screw terminals",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "motor_voltage_max": {
      "value": 36,
      "unit": "V",
      "rule": "Most motor supply into the screw terminals, as sold. An A4988 is only good for 35 V: use a DRV8825 near this",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "body_width": {
      "value": 68.58,
      "unit": "mm",
      "rule": "Board length: the Uno's 2.7 in outline, which the shield matches; Arduino's drawing does not dimension it, and reads 68.7 mm at its scale",
      "kind": "community",
      "source": "Arduino UNO R3 datasheet (A000066), 5.4 Board Outline & Mounting Holes: the outline read off the drawing at its scale, 68.7 x 53.2 mm, https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
      "checked": "2026-11-17"
    },
    "body_depth": {
      "value": 53.34,
      "unit": "mm",
      "rule": "Board width: the Uno's 2.1 in outline; Arduino's drawing reads 53.2 mm at its scale, and dimensions its holes from this edge (2.54 mm in)",
      "kind": "community",
      "source": "Arduino UNO R3 datasheet (A000066), 5.4 Board Outline & Mounting Holes: the outline read off the drawing at its scale, 68.7 x 53.2 mm, https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
      "checked": "2026-11-17"
    },
    "pinout": {
      "value": "D2 Xstep D3 Ystep D4 Zstep D5 Xdir D6 Ydir D7 Zdir D8 enable D9 Xlimit D10 Ylimit D11 Zlimit(V3.00) D12 spindle(V3.00) D13 spindle dir",
      "rule": "The Uno pins the shield uses; see the rules for each pin",
      "kind": "community",
      "source": "CNC shield V3 user guide, https://envistiamall.com/blogs/learn/cnc-expansion-shield-v3-for-a4988-and-drv8825-stepper-motor-drivers-user-guide",
      "checked": "2026-11-09"
    },
    "mount_holes": {
      "value": [
        -19.05,
        24.13,
        -20.32,
        -24.13,
        31.75,
        8.89,
        31.75,
        -19.05
      ],
      "unit": "mm",
      "rule": "The four mounting holes of the Uno the shield stacks on, which hold the pair down: centres from the board's middle, x then y for each hole, x along its length from the USB end (-x), y across, seen from above. Three are dimensioned on the drawing; the one by the power jack has its height dimensioned (50.80 mm down) and its x read off the drawing at scale (13.97 mm, 550 mil). The middle is that of a 68.58 x 53.34 mm (2.7 x 2.1 in) board, the Uno's usual outline, which the drawing does not dimension",
      "kind": "community",
      "source": "Arduino UNO R3 datasheet (A000066), 5.4 Board Outline & Mounting Holes, a drawing seen from the top side: https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
      "checked": "2026-11-17"
    },
    "mount_hole_diameter": {
      "value": 3.2,
      "unit": "mm",
      "rule": "The Uno's mounting holes, 126 mil",
      "kind": "spec",
      "source": "Arduino UNO R3 datasheet (A000066), 5.4 Board Outline & Mounting Holes, a drawing seen from the top side: https://docs.arduino.cc/resources/datasheets/A000066-datasheet.pdf",
      "checked": "2026-11-17"
    },
    "board_thickness": {
      "value": 1.6,
      "unit": "mm",
      "rule": "The Uno's board, through its mounting holes",
      "kind": "community",
      "source": "The common 1.6 mm FR-4 board; Arduino's drawing does not give it: measure yours",
      "checked": "2026-11-17"
    }
  }
};
