// Made from endstop-10t85.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change endstop-10t85.json, not this file, and run the script again.
export default {
  "_doc": "The common lever microswitch endstop marked 10T85, body about 20 x 10 x 6 mm (KW12-3 and its twins: an unbranded part with no maker's drawing). Its figures are community until measured, one from a related family and one an estimate: read each rule's text and measure yours. The lever travel is left out because no figure for it was found: measure it on your switch. kind as in x1c.json. Mounting face at z = 0.",
  "name": "endstop-10t85",
  "part": "switch",
  "rules": {
    "body_shape": {
      "value": "box",
      "rule": "A rectangular case",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "body_width": {
      "value": 20,
      "unit": "mm",
      "rule": "Case length, as sold; measure yours",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "body_depth": {
      "value": 6,
      "unit": "mm",
      "rule": "Case thickness, as sold; measure yours",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "body_length": {
      "value": 10,
      "unit": "mm",
      "rule": "Case height, as sold; measure yours",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "mount_pattern": {
      "value": "pair",
      "rule": "Two holes through the case",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "mount_hole_spacing": {
      "value": 9.5,
      "unit": "mm",
      "rule": "Between the holes: the pitch usually given for this body size, not confirmed on any drawing of this switch; measure yours before cutting",
      "kind": "estimate",
      "source": "no drawing of this switch found; measure yours",
      "checked": "2026-11-09"
    },
    "mount_hole_diameter": {
      "value": 2.4,
      "unit": "mm",
      "rule": "Through the case, from the Omron SS family this body copies; measure yours",
      "kind": "community",
      "source": "Omron SS subminiature basic switches as listed by a distributor, https://elcodis.com/parts/1819145/SS-5_p6.html",
      "checked": "2026-11-09"
    },
    "actuation_force": {
      "value": 1.5,
      "unit": "N",
      "rule": "Force to operate, at most: the 1.5 N (150 gf) code of the KW4A family, measured with no lever, and a lever lowers it; measure yours",
      "kind": "community",
      "source": "KW4A micro switch series data sheet, https://p.globalsources.com/IMAGES/PDT/SPEC/456/K1055711456.pdf",
      "checked": "2026-11-09"
    },
    "rated_voltage": {
      "value": 250,
      "unit": "V",
      "rule": "Switching voltage, AC",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "rated_current": {
      "value": 5,
      "unit": "A",
      "rule": "Switching current, AC",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    },
    "rating_mark": {
      "value": "5A 250VAC 10T85",
      "rule": "The mark moulded on the case: T85 is its temperature rating, 85 degrees C",
      "kind": "community",
      "source": "KW4A micro switch series data sheet, https://p.globalsources.com/IMAGES/PDT/SPEC/456/K1055711456.pdf",
      "checked": "2026-11-09"
    },
    "mass": {
      "value": 0.002,
      "unit": "kg",
      "rule": "Mass, as sold",
      "kind": "community",
      "source": "KW12-3 10T85 microswitch as sold, https://domoticx.net/webshop/microswitch-3-polig-5a-250vac-met-roller-10t85-kw12-3",
      "checked": "2026-11-09"
    }
  }
};
