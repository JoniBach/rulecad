// Made from nema17.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change nema17.json, not this file, and run the script again.
export default {
  "_doc": "A NEMA 17 stepper, 48 mm body (17HS19-2004S1). For the 40 mm body ask for '17HS4401' by name: its own figures (1.7 A, 1.5 ohm, 2.8 mH, 0.40 N m) come from MotionKing's catalogue. kind as in x1c.json. Mounting face at z = 0, shaft up +z from the origin.",
  "name": "nema17",
  "part": "motor",
  "variants": {
    "17HS4401": {
      "kind": "community",
      "source": "MotionKing 17HS series catalogue MK1106 Rev.04, page 9 (the maker of the 17HS4401: motors sold under the number by others differ, some at 1.5 A, so measure yours), https://www.datasheetcafe.com/wp-content/uploads/2019/03/17HS4401.pdf",
      "checked": "2026-12-01",
      "values": {
        "body_length": 40,
        "holding_torque": 0.4,
        "rated_current": 1.7,
        "resistance": 1.5,
        "inductance": 2.8,
        "mass": 0.28
      }
    },
    "17HS19-2004S1": {
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01",
      "values": {}
    }
  },
  "rules": {
    "type": {
      "value": "stepper",
      "rule": "What sort of motor it is",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "body_shape": {
      "value": "square",
      "rule": "A square frame with its corners cut",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "body_width": {
      "value": 42.3,
      "unit": "mm",
      "rule": "Frame width (42.3 max)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "body_length": {
      "value": 48,
      "unit": "mm",
      "rule": "Body length, mounting face to back (48 max)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "body_corner": {
      "value": 4.5,
      "unit": "mm",
      "rule": "How far each corner is cut back, along each side (the drawing shows the cut but not its size: as read off common frames)",
      "kind": "estimate",
      "source": "read off the drawing's proportions; measure yours",
      "checked": "2026-11-08"
    },
    "boss_diameter": {
      "value": 22,
      "unit": "mm",
      "rule": "Pilot boss diameter (+0, -0.05)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "boss_height": {
      "value": 2,
      "unit": "mm",
      "rule": "Pilot boss height above the mounting face",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "shaft_diameter": {
      "value": 5,
      "unit": "mm",
      "rule": "Shaft diameter (+0, -0.012)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "shaft_length": {
      "value": 24,
      "unit": "mm",
      "rule": "Shaft length from the mounting face (±1)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "shaft_flat_across": {
      "value": 4.5,
      "unit": "mm",
      "rule": "Across the shaft and its D flat (±0.1)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "shaft_flat_length": {
      "value": 15,
      "unit": "mm",
      "rule": "Length of the D flat, back from the shaft's tip (±0.25)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "shaft_flats": {
      "value": 1,
      "unit": "",
      "rule": "One flat: a D shaft",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "mount_pattern": {
      "value": "square",
      "rule": "Four holes on a square, centred on the shaft",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "mount_hole_spacing": {
      "value": 31,
      "unit": "mm",
      "rule": "Hole centres along each side (±0.2)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "mount_hole_thread": {
      "value": "M3",
      "rule": "Tapped holes in the motor's face",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "mount_hole_depth": {
      "value": 4.5,
      "unit": "mm",
      "rule": "Least thread depth in the motor",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "cable_width": {
      "value": 16,
      "unit": "mm",
      "rule": "Room for the connector at the back, across the frame",
      "kind": "estimate",
      "source": "the JST housing and its leads; measure yours",
      "checked": "2026-11-08"
    },
    "mass": {
      "value": 0.39,
      "unit": "kg",
      "rule": "Mass of the 48 mm motor (the drawing gives none: as sold, about 0.39 kg)",
      "kind": "community",
      "source": "https://manuals.plus/asin/B00PNEQKC0",
      "checked": "2026-11-08"
    },
    "rated_current": {
      "value": 2,
      "unit": "A",
      "rule": "Amps per phase",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "resistance": {
      "value": 1.6,
      "unit": "ohm",
      "rule": "Phase resistance at 25 °C (±10%)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "inductance": {
      "value": 3,
      "unit": "mH",
      "rule": "Phase inductance at 1 kHz (±20%)",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "holding_torque": {
      "value": 0.59,
      "unit": "N m",
      "rule": "Holding torque, both phases at rated current",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "detent_torque": {
      "value": 0.025,
      "unit": "N m",
      "rule": "Torque with the power off (the drawing gives none: a few percent of holding torque, about 4% here)",
      "kind": "estimate",
      "source": "typical of hybrid steppers of this size; measure yours",
      "checked": "2026-11-08"
    },
    "step_angle": {
      "value": 1.8,
      "unit": "deg",
      "rule": "Full step",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "rotor_inertia": {
      "value": 82,
      "unit": "g cm2",
      "rule": "Rotor inertia",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "temperature_rise": {
      "value": 80,
      "unit": "degC",
      "rule": "Case temperature rise at rated current, at most",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    },
    "radial_load": {
      "value": 21,
      "unit": "N",
      "rule": "Most sideways load on the shaft, 20 mm out",
      "kind": "spec",
      "source": "StepperOnline 17HS19-2004S1 drawing A0842, https://static.maritex.eu/file/display/5sXxpHH1SP-JwnhJEZ0lhfX-xdYKZRi3/17HS19-2004S1_Full_Datasheet.pdf",
      "checked": "2026-12-01"
    }
  }
};
