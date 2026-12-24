// Made from profile-angle-al-25x25x3.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-angle-al-25x25x3.json, not this file, and run the script again.
export default {
  "_doc": "A 25 x 25 x 3 mm aluminium angle, as a ready size of the angle family (profile-angle holds the family and how to give any other size). It has no maker's sheet: every dimension is the nominal one stock is sold by, so measure the bar in hand, and its area, second moments, torsion constant and mass are worked out from its outline. The drawn outline leaves out the round in the root between the legs and at their toes.",
  "name": "profile-angle-al-25x25x3",
  "part": "profile",
  "rules": {
    "family": {
      "value": "angle",
      "rule": "An angle (an L): two legs meeting at the lower left corner",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 25,
      "unit": "mm",
      "rule": "The leg along the bottom",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 25,
      "unit": "mm",
      "rule": "The leg up the side",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "wall": {
      "value": 3,
      "unit": "mm",
      "rule": "Thickness of both legs",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t5",
      "rule": "Extruded aluminium, EN AW-6063 T5: one of the alloys such sections are extruded in (6060 and 6063 in Europe, 6061 and 6063 in America). Name the alloy on your supplier's sheet where it matters",
      "kind": "default",
      "source": "the nominal size this set is named for: stock is sold by it, and no one maker's sheet is behind it",
      "checked": "2026-11-15"
    }
  }
};
