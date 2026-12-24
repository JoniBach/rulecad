// Made from dial-indicator.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change dial-indicator.json, not this file, and run the script again.
export default {
  "_doc": "A dial indicator (dial test gauge) with a plunger, for measuring small movements. kind as in x1c.json.",
  "name": "dial-indicator",
  "rules": {
    "stem": {
      "value": 8,
      "unit": "mm",
      "rule": "Mounting stem diameter (8h6)",
      "kind": "spec",
      "source": "DIN 878 / ISO 463",
      "checked": "2026-10-27"
    },
    "travel": {
      "value": 10,
      "unit": "mm",
      "rule": "Plunger travel of the common 0.01 mm, 10 mm range gauge",
      "kind": "community",
      "source": "Typical 0.01 mm / 10 mm dial indicators (Mitutoyo 2046 series and alike)",
      "checked": "2026-10-27"
    }
  }
};
