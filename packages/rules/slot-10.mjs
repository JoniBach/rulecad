// Made from slot-10.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-10.json, not this file, and run the script again.
export default {
  "_doc": "The 10 mm slot of the 40 and 45 mm series as European sellers stock it (\"B-type\", made to match Bosch Rexroth's), for unbranded stock. One named seller prints the opening and its tolerance (Dold Mechatronik: 10,0 +0,4 mm, on 40x40L and 45x45L alike); no seller's page read so far dimensions the lip, the cavity or the depth, so those are Rexroth's figures for the 40 mm series, which the 45 mm heavy sections share (the 45 mm light sections are 14.5 deep: slot-10-bosch-45l). Every figure is community: measure the bar you have. The drawn slot leaves out the steps that thin each lip toward the opening.",
  "name": "slot-10",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 10,
      "unit": "mm",
      "rule": "Between the lips: \"Groove dimension 10,0 + 0,4 mm\" at Dold. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Aluminum Profile Complete Catalog, version 2026_01_29, pages 55 (40x40L B-Type Groove 10) and 58 (45x45L B-Type Groove 10)",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 6,
      "unit": "mm",
      "rule": "From the face to the lip's underside where it meets the cavity's wall: Rexroth's figure. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "slot-10-bosch rule set (Bosch Rexroth MGE 14.0, page 2-23): the slot B-type stock is sold to match; not printed by an unbranded seller",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20.1,
      "unit": "mm",
      "rule": "Width under the lips: Rexroth's figure. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "slot-10-bosch rule set (Bosch Rexroth MGE 14.0, page 2-23): the slot B-type stock is sold to match; not printed by an unbranded seller",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 12.5,
      "unit": "mm",
      "rule": "From the face to the floor: Rexroth's figure for its 40 mm and 45 mm heavy sections. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "slot-10-bosch rule set (Bosch Rexroth MGE 14.0, page 2-23): the slot B-type stock is sold to match; not printed by an unbranded seller",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 12.2,
      "unit": "mm",
      "rule": "Width of the flat floor: as slot-10-bosch, itself scaled off Rexroth's drawing. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "slot-10-bosch rule set (Bosch Rexroth MGE 14.0, page 2-23): the slot B-type stock is sold to match; not printed by an unbranded seller",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as slot-10-bosch",
      "kind": "community",
      "source": "slot-10-bosch rule set (Bosch Rexroth MGE 14.0, page 2-23): the slot B-type stock is sold to match; not printed by an unbranded seller",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-10",
      "rule": "Sold with \"slot 10 B-type\" nuts",
      "kind": "community",
      "source": "Dold Mechatronik, Aluminum Profile Complete Catalog, version 2026_01_29, pages 55 (40x40L B-Type Groove 10) and 58 (45x45L B-Type Groove 10)",
      "checked": "2026-11-15"
    }
  }
};
