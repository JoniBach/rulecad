// Made from slot-6.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-6.json, not this file, and run the script again.
export default {
  "_doc": "The 6 mm slot of the 20 mm series as European sellers stock it (\"B-type\", made to match Bosch Rexroth's), for unbranded stock: the figures one named seller's CAD outline gives (KJN), agreeing with a second seller's drawing where that prints one (Dold Mechatronik). Stock sold from the Far East as \"2020 EU standard\" has another slot under the same name: 6.2 between the lips, 11 under them and 6.1 deep (Spool3D's drawing). Every figure is community: measure the bar you have. The drawn slot leaves out the small step at the mouth and the V groove in the floor.",
  "name": "slot-6",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 6,
      "unit": "mm",
      "rule": "Between the lips: 6 in KJN's outline, \"6,0 + 0,3 mm\" at Dold. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 1.5,
      "unit": "mm",
      "rule": "From the face to the lip's underside, in KJN's outline (Dold dimensions none). Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 12,
      "unit": "mm",
      "rule": "Width under the lips, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 5.5,
      "unit": "mm",
      "rule": "From the face to the floor: KJN's outline and Dold's drawing agree. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 6.88,
      "unit": "mm",
      "rule": "Width of the flat floor in KJN's outline, reached by 45 degree flanks. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, in KJN's outline",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-6",
      "rule": "Sold with \"slot 6\" or \"B-type 6\" nuts; a nut made for one seller's slot is not promised in another's",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    }
  }
};
