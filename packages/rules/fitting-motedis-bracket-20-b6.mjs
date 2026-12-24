// Made from fitting-motedis-bracket-20-b6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change fitting-motedis-bracket-20-b6.json, not this file, and run the script again.
export default {
  "_doc": "Motedis' Winkel 20 B-Typ Nut 6 (S6BBR20): a closed cast corner bracket for 20 mm B-type profiles (Bosch Rexroth's 6 mm slot), 18 mm each way, fixed with an M4 hammer nut and an M4x8 low-head cap screw on each leg. Sizes from Motedis' drawing; the screw's place along each leg is read off it; the price from its shop page.",
  "name": "fitting-motedis-bracket-20-b6",
  "part": "fitting",
  "rules": {
    "fitting_kind": {
      "value": "corner-bracket",
      "rule": "A corner bracket: one leg on each beam, a screw and slot nut through each",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Made for 20 mm profiles of B type (6 mm slot)",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "slot": {
      "value": "slot-6-motedis",
      "rule": "Made for the 6 mm B-type slot: centring lugs on each leg key into it",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "material": {
      "value": "cast metal (Motedis names it metal; a closed, ribbed casting as drawn)",
      "rule": "What it is made of as Motedis names it, with the form its drawing shows",
      "kind": "community",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6; Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "thread": {
      "value": "M4",
      "rule": "The fixing set Motedis lists: 2 x hammer nut B-type slot 6 [M4] and 2 x DIN 7984 M4x8 screws",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "screw_form": {
      "value": "cap",
      "rule": "DIN 7984 is a low-head socket cap screw; the kit draws an ISO 4762 cap head, which is taller, so the head stands higher than drawn and its length under the head is the same",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "screw_length": {
      "value": 8,
      "unit": "mm",
      "rule": "M4x8, as the fixing set lists",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "screw_count": {
      "value": 2,
      "unit": "",
      "rule": "One screw on each leg",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6; Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "nut_kind": {
      "value": "hammer",
      "rule": "Hammer nuts (Hammermutter), turned in through the opening anywhere along the slot",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "leg": {
      "value": 18,
      "unit": "mm",
      "rule": "Each leg 18 mm from the outside of the corner, dimensioned on the drawing",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "width": {
      "value": 18,
      "unit": "mm",
      "rule": "Across the bracket: 18 mm, dimensioned on the drawing",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "thickness": {
      "value": 3.5,
      "unit": "mm",
      "rule": "The wall under each screw head: 3.5 mm, dimensioned on the section",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "mount_hole_diameter": {
      "value": 5.2,
      "unit": "mm",
      "rule": "Each leg's hole is a slot 5.2 mm wide (11 mm long), dimensioned on the drawing; the kit draws it as a round hole of its width",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "holes_b": {
      "value": [
        11,
        0
      ],
      "unit": "mm",
      "rule": "The screw on b's leg: the slotted hole's middle about 11 mm from the outside of the corner, on the leg's middle. Not dimensioned: read off the drawing between the 3.5 mm wall and the 18 mm leg's end",
      "kind": "estimate",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "holes_a": {
      "value": [
        11,
        0
      ],
      "unit": "mm",
      "rule": "The screw on a's leg, as on b's",
      "kind": "estimate",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), drawing https://www.motedis.com/shop/products_files/Motedis_S6BBR20-Drawing.pdf",
      "checked": "2026-11-17"
    },
    "cost": {
      "value": 0.36,
      "unit": "EUR",
      "rule": "One bracket in a pack of 10: 3.60 EUR the pack with 20% VAT (3.00 EUR without), on the date checked. Screws and nuts are sold apart (about 0.05 and 0.17 EUR each with VAT)",
      "kind": "spec",
      "source": "Motedis, Winkel 20 B-Typ Nut 6 (S6BBR20), product page https://www.motedis.com/de/Winkel-20-B-Typ-Nut-6",
      "checked": "2026-11-17"
    },
    "bending_stiffness": {
      "value": 3000000,
      "unit": "N mm/rad",
      "rule": "How stiffly this cast bracket, its two hammer nuts tight, holds a beam's end against turning across its axis, its screws tight. The maker gives no figure, so this is frames' working guess for this kind of join (JOIN_STIFFNESS.bracket): the same figure a join with \"fitting\": \"bought\" gets, so choosing this set changes no stiffness until the joint rig measures it",
      "kind": "estimate",
      "source": "A working guess of @rulecad/frames, with no measurement or published figure behind it: the joint rig (issue 264) measures it and cad measured replaces it",
      "checked": "2026-11-17"
    },
    "twist_stiffness": {
      "value": 1000000,
      "unit": "N mm/rad",
      "rule": "How stiffly this cast bracket, its two hammer nuts tight, holds a beam's end against twisting about its own axis. The maker gives no figure, so this is frames' working guess (JOIN_STIFFNESS.bracket): the same figure a join with \"fitting\": \"bought\" gets, so choosing this set changes no stiffness until the joint rig measures it",
      "kind": "estimate",
      "source": "A working guess of @rulecad/frames, with no measurement or published figure behind it: the joint rig (issue 264) measures it and cad measured replaces it",
      "checked": "2026-11-17"
    }
  }
};
