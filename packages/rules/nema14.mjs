// Made from nema14.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change nema14.json, not this file, and run the script again.
export default {
  "_doc": "A NEMA 14 stepper, 34 mm body (14HS13-0804S). kind as in x1c.json. Mounting face at z = 0, shaft up +z from the origin.",
  "name": "nema14",
  "part": "motor",
  "variants": {
    "14HS13-0804S": {
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-09",
      "values": {}
    }
  },
  "rules": {
    "type": {
      "value": "stepper",
      "rule": "What sort of motor it is",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "body_shape": {
      "value": "square",
      "rule": "A square frame with its corners cut",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "body_width": {
      "value": 35.2,
      "unit": "mm",
      "rule": "Frame width",
      "kind": "spec",
      "source": "https://www.omc-stepperonline.com/dual-shaft-nema-14-1-8deg-18ncm-25-56oz-in-0-8a-5-4v-35-2x35-2x34mm-4-wires-14hs13-0804d",
      "checked": "2026-11-08"
    },
    "body_length": {
      "value": 34,
      "unit": "mm",
      "rule": "Body length",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "body_corner": {
      "value": 4,
      "unit": "mm",
      "rule": "How far each corner is cut back, along each side",
      "kind": "estimate",
      "source": "as NEMA 17, scaled; measure yours",
      "checked": "2026-11-08"
    },
    "boss_diameter": {
      "value": 22,
      "unit": "mm",
      "rule": "Pilot boss diameter",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "boss_height": {
      "value": 2,
      "unit": "mm",
      "rule": "Pilot boss height above the mounting face",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "shaft_diameter": {
      "value": 5,
      "unit": "mm",
      "rule": "Shaft diameter",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "shaft_length": {
      "value": 24,
      "unit": "mm",
      "rule": "Shaft length from the mounting face",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "shaft_flat_across": {
      "value": 4.5,
      "unit": "mm",
      "rule": "Across the shaft and its D flat",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "shaft_flat_length": {
      "value": 16.5,
      "unit": "mm",
      "rule": "Length of the D flat",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "shaft_flats": {
      "value": 1,
      "unit": "",
      "rule": "One flat: a D shaft",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "mount_pattern": {
      "value": "square",
      "rule": "Four holes on a square, centred on the shaft",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "mount_hole_spacing": {
      "value": 26,
      "unit": "mm",
      "rule": "Hole centres along each side",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "mount_hole_thread": {
      "value": "M3",
      "rule": "Tapped holes in the motor's face",
      "kind": "community",
      "source": "NEMA ICS 16, frame size 14: the 1.4 in frame, 26 mm hole square, as every maker of it draws it",
      "checked": "2026-11-08"
    },
    "mount_hole_depth": {
      "value": 3.5,
      "unit": "mm",
      "rule": "Least thread depth in the motor",
      "kind": "estimate",
      "source": "less than the NEMA 17's 4.5 mm; measure yours",
      "checked": "2026-11-08"
    },
    "cable_width": {
      "value": 16,
      "unit": "mm",
      "rule": "Room for the leads at the back, across the frame",
      "kind": "estimate",
      "source": "the leads' exit; measure yours",
      "checked": "2026-11-08"
    },
    "mass": {
      "value": 0.19,
      "unit": "kg",
      "rule": "Mass of the motor",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "rated_current": {
      "value": 0.8,
      "unit": "A",
      "rule": "Amps per phase",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "rated_voltage": {
      "value": 5.4,
      "unit": "V",
      "rule": "Rated voltage",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "holding_torque": {
      "value": 0.18,
      "unit": "N m",
      "rule": "Holding torque",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "inductance": {
      "value": 9,
      "unit": "mH",
      "rule": "Phase inductance (not on the listing: typical of a 5.4 V, 0.8 A NEMA 14)",
      "kind": "estimate",
      "source": "measure yours, or read it from the motor's own datasheet",
      "checked": "2026-11-08"
    },
    "detent_torque": {
      "value": 0.008,
      "unit": "N m",
      "rule": "Torque with the power off, a few percent of holding torque",
      "kind": "estimate",
      "source": "typical of hybrid steppers of this size; measure yours",
      "checked": "2026-11-08"
    },
    "step_angle": {
      "value": 1.8,
      "unit": "deg",
      "rule": "Full step",
      "kind": "spec",
      "source": "StepperOnline 14HS13-0804S product page, from the motor's maker (StepperOnline, OMC Corporation), https://www.omc-stepperonline.com/nema-14-bipolar-1-8deg-18ncm-25-5oz-in-0-8a-5-4v-35x35x34mm-4-wires-14hs13-0804s",
      "checked": "2026-11-08"
    },
    "temperature_rise": {
      "value": 80,
      "unit": "degC",
      "rule": "Case temperature rise at rated current, at most (the NEMA 17 datasheet's figure, Class B insulation)",
      "kind": "community",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-11-08"
    }
  }
};
