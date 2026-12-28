// Made from barrel-jack-5-5.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change barrel-jack-5-5.json, not this file, and run the script again.
export default {
  "_doc": "The 5.5 x 2.1 mm DC barrel plug (the usual 12 V supply's) and the jack it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). The plug's barrel is Same Sky's PP3-002A as its distributor lists it; no standard sets the plug's moulded grip or the jack's body, so those are estimates. Community until measured. kind as in x1c.json.",
  "name": "barrel-jack-5-5",
  "rules": {
    "plug_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "The plug's metal barrel, outside",
      "kind": "community",
      "source": "Same Sky PP3-002A plug, as listed by DigiKey (https://www.digikey.com/en/products/detail/same-sky-formerly-cui-devices/PP3-002A/992136): 5.50 mm outside, 2.10 mm inside",
      "checked": "2026-12-18"
    },
    "pin_diameter": {
      "value": 2.1,
      "unit": "mm",
      "rule": "The jack's centre pin, which the plug's barrel takes inside it",
      "kind": "community",
      "source": "Same Sky PP3-002A plug, as listed by DigiKey (https://www.digikey.com/en/products/detail/same-sky-formerly-cui-devices/PP3-002A/992136)",
      "checked": "2026-12-18"
    },
    "plug_length": {
      "value": 9.5,
      "unit": "mm",
      "rule": "The plug's metal barrel from its tip to the moulded grip",
      "kind": "community",
      "source": "Same Sky PP3-002A plug, as listed by DigiKey (https://www.digikey.com/en/products/detail/same-sky-formerly-cui-devices/PP3-002A/992136): mating length 9.50 mm",
      "checked": "2026-12-18"
    },
    "overmould_diameter": {
      "value": 10,
      "unit": "mm",
      "rule": "The plug's moulded grip, round, its widest: a port this wide plus a clearance takes the plug up to its grip. Measure your cable",
      "kind": "estimate",
      "source": "No standard sets it: a typical moulded 5.5 x 2.1 mm plug on a supply's lead. Measure one",
      "checked": "2026-12-18"
    },
    "overmould_length": {
      "value": 20,
      "unit": "mm",
      "rule": "How far the grip runs back from the barrel before the cable: only how far a reference plug reaches out of a case. Measure your cable",
      "kind": "estimate",
      "source": "A typical moulded plug's grip. Measure one",
      "checked": "2026-12-18"
    },
    "receptacle_width": {
      "value": 9,
      "unit": "mm",
      "rule": "A through-hole jack's body, across: what a case's wall must clear round the jack itself",
      "kind": "estimate",
      "source": "A common through-hole 5.5 x 2.1 mm jack (the PJ-002A kind). Measure the jack on your board",
      "checked": "2026-12-18"
    },
    "receptacle_height": {
      "value": 11,
      "unit": "mm",
      "rule": "The same jack's height above the board it is soldered to",
      "kind": "estimate",
      "source": "A common through-hole 5.5 x 2.1 mm jack (the PJ-002A kind). Measure the jack on your board",
      "checked": "2026-12-18"
    }
  }
};
