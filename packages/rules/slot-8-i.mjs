// Made from slot-8-i.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-8-i.json, not this file, and run the script again.
export default {
  "_doc": "The 8 mm slot of the 40 mm series as European sellers stock it (\"I-type\", made to match item's Line 8), for unbranded stock: the figures one named seller's CAD outline gives (KJN), agreeing with a second seller's drawing where that prints one (Dold Mechatronik). Far-East \"4040\" stock has thinner lips under the same name: about 2 mm against 4.5 (Systeal's and Spool3D's drawings). Every figure is community: measure the bar you have. The drawn slot leaves out the small step at the mouth and the V groove in the floor, and draws the rounded flanks as straight ones at 45 degrees.",
  "name": "slot-8-i",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 8,
      "unit": "mm",
      "rule": "Between the lips: 8 in KJN's outline, \"8,0 + 0,4 mm\" at Dold. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 4.5,
      "unit": "mm",
      "rule": "From the face to the lip's underside, in KJN's outline (Dold dimensions none). Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 20,
      "unit": "mm",
      "rule": "Width under the lips, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 12.25,
      "unit": "mm",
      "rule": "From the face to the floor: KJN's outline and Dold's drawing agree. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 7.12,
      "unit": "mm",
      "rule": "Width of the flat floor in KJN's outline, which reaches it by two arcs and a short 45 degree flat. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees between their arcs, in KJN's outline",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-8-i",
      "rule": "Sold with \"slot 8 I-type\" nuts; not the B-type nuts of the 30 mm series",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    }
  }
};
