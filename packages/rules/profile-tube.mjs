// Made from profile-tube.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-tube.json, not this file, and run the script again.
export default {
  "_doc": "The tube family of plain sections, with a starting size (25 x 25 x 2 mm, al6063-t5): a square or rectangular tube. A plain section has no slots and no maker's sheet: give the size, the wall and the material you have (profileModel('tube', { width: 40, height: 20, wall: 2, material: 's275' })), and its area, second moments, torsion constant and mass are worked out from its outline. It is fastened through drilled holes, clamps and printed saddles. The drawn outline leaves out the rounds inside an extruded tube's corners (drawn square inside when corner_radius is 0).",
  "name": "profile-tube",
  "part": "profile",
  "rules": {
    "family": {
      "value": "tube",
      "rule": "A square or rectangular tube",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 25,
      "unit": "mm",
      "rule": "Outside, across, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 25,
      "unit": "mm",
      "rule": "Outside, up, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "wall": {
      "value": 2,
      "unit": "mm",
      "rule": "Wall thickness, the same all round, to start from",
      "kind": "default",
      "source": "a starting value of the kit's: give your own with profileModel(family, { width, height, wall, material }) or in a set of your own",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 0,
      "unit": "mm",
      "rule": "Outside corners of an extruded aluminium tube are nearly square: drawn square. Give the radius where yours is rounded (cold-formed steel tube is, by about twice its wall)",
      "kind": "estimate",
      "source": "the kit's own guess: no sheet is behind it",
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
