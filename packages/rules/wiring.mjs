// Made from wiring.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change wiring.json, not this file, and run the script again.
export default {
  "_doc": "Handwiring: a 1N4148 diode on each switch and bare wires along the rows and columns, soldered to the switch pins. kind as in x1c.json.",
  "name": "wiring",
  "rules": {
    "room": {
      "value": 3,
      "unit": "mm",
      "rule": "Room below the switch pins for diode legs and row and column wires soldered across them, and the wires going to the controller",
      "kind": "estimate",
      "source": "Estimate: a DO-35 diode body is about 2 mm across, plus a wire. Measure the deepest point once wired",
      "checked": "2026-10-12"
    }
  }
};
