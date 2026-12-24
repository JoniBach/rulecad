// Made from profile-round-tube-steel-25x2.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-round-tube-steel-25x2.json, not this file, and run the script again.
export default {
  "_doc": "A Ø25 x 2 mm steel round tube, as a ready size of the round tube family (profile-round-tube holds the family and how to give any other size). It has no maker's sheet: every dimension is the nominal one stock is sold by, so measure the bar in hand, and its area, second moments, torsion constant and mass are worked out from its outline. The drawn outline leaves out nothing a round tube has.",
  "name": "profile-round-tube-steel-25x2",
  "part": "profile",
  "rules": {
    "family": {
      "value": "round-tube",
      "rule": "A round tube",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 25,
      "unit": "mm",
      "rule": "Outside diameter",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 25,
      "unit": "mm",
      "rule": "Outside diameter again: a round section's width and height are both its diameter",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "wall": {
      "value": 2,
      "unit": "mm",
      "rule": "Wall thickness",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "s275",
      "rule": "Structural steel S275: the kit's steel. Hollow sections and bar are sold in several grades (S235, S275, S355): name the grade on your supplier's sheet where it matters",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    }
  }
};
