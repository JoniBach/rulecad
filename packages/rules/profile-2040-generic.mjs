// Made from profile-2040-generic.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2040-generic.json, not this file, and run the script again.
export default {
  "_doc": "A 40 x 20 mm slotted aluminium profile as sold unbranded (\"2040, 20x40 slot 6, B-type\"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). Its outline is one named seller's CAD outline (KJN), its section figures and alloy another's catalogue (Dold Mechatronik), and every figure is community. Far-East \"2040\" stock differs as the 2020 does. Described lying flat, so inertia_x is the smaller second moment. The drawn outline leaves out the notches round each bore, the steps at the mouths and the V grooves.",
  "name": "profile-2040-generic",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Slots 20 mm apart",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 2,
      "unit": "",
      "rule": "2 cells side by side, bores 20 mm apart",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Outside corners, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6",
      "rule": "Every face has the series' 6 mm slot",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 17,
      "unit": "mm",
      "rule": "The closed hollow between the cells, behind a skin of 1.5 mm each side, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 5,
      "unit": "mm",
      "rule": "The hollow is 5 mm long at its full width, a wall of 1.5 mm from each neighbouring slot, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "Centre bore of each cell, 5.5 in KJN's outline and \"Core hole 5,5 +0,2/-0,1 mm\" at Dold, with four notches (left out here). Measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992891 (20x40), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X40_KJN992891.dxf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "Sellers offer M6 cut in the end (\"Core is suitable for accepting an M6 thread\" at Dold; an \"M6\" end-tapping option at KJN)",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 285.3,
      "unit": "mm²",
      "rule": "Area, 285,3 mm² in Dold's table for its 20x40L B-Type Groove 6. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 11875,
      "unit": "mm⁴",
      "rule": "Second moment 11875 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 45789.2,
      "unit": "mm⁴",
      "rule": "Second moment 45789,2 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 1187.5,
      "unit": "mm³",
      "rule": "Section modulus 1187,5 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 2289.5,
      "unit": "mm³",
      "rule": "Section modulus 2289,5 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.773,
      "unit": "kg/m",
      "rule": "Mass \"ca. 0,773\" kg/m in Dold's table. Weigh a metre of yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "EN AW-6063",
      "rule": "European sellers print EN-AW 6063 T66 (Dold, Alux), hobby sellers 6063-T5 (Spool3D, Systeal): the alloy is the same, the temper is not known for unbranded stock",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t5",
      "rule": "The weaker of the two tempers sellers print (T5), so a check on unbranded stock errs on the safe side",
      "kind": "community",
      "source": "al6063-t5 rule set (EN 755-2 minimums, from Hydro's data sheet); the choice of temper is this kit's",
      "checked": "2026-11-15"
    },
    "cut_length_min": {
      "value": 50,
      "unit": "mm",
      "rule": "Sellers cut from 50 mm (Dold) or 100 mm (KJN)",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Sellers cut up to 6000 mm, the usual bar",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 30, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    }
  }
};
