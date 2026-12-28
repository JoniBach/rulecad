// Made from profile-bar.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-bar.json, not this file, and run the script again.
export default {
  "_doc": "The bar family of plain sections, with a starting size (25 x 5 mm, al6063-t5): a flat or square bar: a solid rectangle. A plain section has no slots and no maker's sheet: give the size, the wall and the material you have (profileModel('bar', { width: 30, height: 5, material: 's275' })), and its area, second moments, torsion constant and mass are worked out from its outline. It is fastened through drilled holes, clamps and printed saddles. The drawn outline leaves out the small radius on a drawn bar's edges.",
  "name": "profile-bar",
  "part": "profile",
  "rules": {
    "family": {
      "value": "bar",
      "rule": "A flat or square bar: a solid rectangle",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 25,
      "unit": "mm",
      "rule": "Across, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 5,
      "unit": "mm",
      "rule": "Thickness, up, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t5",
      "rule": "Extruded aluminium, EN AW-6063 T5: one of the alloys such sections are extruded in (6060 and 6063 in Europe, 6061 and 6063 in America). Name the alloy on your supplier's sheet where it matters",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    }
  }
};
