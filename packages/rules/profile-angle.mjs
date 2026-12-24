// Made from profile-angle.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-angle.json, not this file, and run the script again.
export default {
  "_doc": "The angle family of plain sections, with a starting size (25 x 25 x 3 mm, al6063-t5): an angle (an l): two legs meeting at the lower left corner. A plain section has no slots and no maker's sheet: give the size, the wall and the material you have (profileModel('angle', { width: 40, height: 25, wall: 3 })), and its area, second moments, torsion constant and mass are worked out from its outline. It is fastened through drilled holes, clamps and printed saddles. The drawn outline leaves out the round in the root between the legs and at their toes.",
  "name": "profile-angle",
  "part": "profile",
  "rules": {
    "family": {
      "value": "angle",
      "rule": "An angle (an L): two legs meeting at the lower left corner",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 25,
      "unit": "mm",
      "rule": "The leg along the bottom, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 25,
      "unit": "mm",
      "rule": "The leg up the side, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "wall": {
      "value": 3,
      "unit": "mm",
      "rule": "Thickness of both legs, to start from",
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
