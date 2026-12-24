// Made from sod123.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change sod123.json, not this file, and run the script again.
export default {
  "_doc": "SOD-123 diodes (such as the 1N4148W), the surface-mount package for a keyboard's matrix diodes: easy to hand-solder, and JLCPCB can place them. kind as in x1c.json.",
  "name": "sod123",
  "rules": {
    "pad_x": {
      "value": 1.65,
      "unit": "mm",
      "rule": "Each pad's centre from the diode's centre",
      "kind": "community",
      "source": "KiCad footprint library, Diode_SMD.pretty/D_SOD-123.kicad_mod, https://gitlab.com/kicad/libraries/kicad-footprints (tscircuit's sod123 footprint has the same pads)",
      "checked": "2026-10-14"
    },
    "pad_w": {
      "value": 0.9,
      "unit": "mm",
      "rule": "Pad width, along the diode",
      "kind": "community",
      "source": "KiCad footprint library, Diode_SMD.pretty/D_SOD-123.kicad_mod, https://gitlab.com/kicad/libraries/kicad-footprints (tscircuit's sod123 footprint has the same pads)",
      "checked": "2026-10-14"
    },
    "pad_h": {
      "value": 1.2,
      "unit": "mm",
      "rule": "Pad height, across the diode",
      "kind": "community",
      "source": "KiCad footprint library, Diode_SMD.pretty/D_SOD-123.kicad_mod, https://gitlab.com/kicad/libraries/kicad-footprints (tscircuit's sod123 footprint has the same pads)",
      "checked": "2026-10-14"
    }
  }
};
