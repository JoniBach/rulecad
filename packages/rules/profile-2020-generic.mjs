// Made from profile-2020-generic.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2020-generic.json, not this file, and run the script again.
export default {
  "_doc": "A 20 x 20 mm slotted aluminium profile as sold unbranded (\"2020, 20x20 slot 6, B-type\"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). Its outline is one named seller's CAD outline (KJN), its section figures and alloy another's catalogue (Dold Mechatronik), and every figure is community. Stock from the Far East sold as \"2020 EU standard\" is a different section (a slot 6.2 wide, 11 under the lips and 6.1 deep, a round 5 mm bore, about 0.5 kg/m). The drawn outline leaves out the four notches round the bore, the step at each mouth and the V groove in each slot's floor, so its torsion constant comes out high.",
  "name": "profile-2020-generic",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Slots 20 mm apart",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 20,
      "unit": "mm",
      "rule": "Across the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Outside corners, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6",
      "rule": "Every face has the series' 6 mm slot",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "Centre bore, 5.5 in KJN's outline and \"Core hole 5,5 +0,2/-0,1 mm\" at Dold, with four notches reaching 7 mm across (left out here). Far-East stock has a plain round 5 mm bore. Measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part KJN992888 (20x20), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ALUMINIUM%20PROFILE/6mm%20Slot/20X20_KJN992888.dxf",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M6",
      "rule": "Sellers offer M6 cut in the end (\"Core is suitable for accepting an M6 thread\" at Dold; an \"M6\" end-tapping option at KJN)",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 162.1,
      "unit": "mm²",
      "rule": "Area, 162,1 mm² in Dold's table for its 20x20L B-Type Groove 6. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 6688.1,
      "unit": "mm⁴",
      "rule": "Second moment 6688,1 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 6688.1,
      "unit": "mm⁴",
      "rule": "Second moment 6688,1 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 668.8,
      "unit": "mm³",
      "rule": "Section modulus 668,8 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 668.8,
      "unit": "mm³",
      "rule": "Section modulus 668,8 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 0.439,
      "unit": "kg/m",
      "rule": "Mass \"ca. 0,439\" kg/m in Dold's table. Weigh a metre of yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "EN AW-6063",
      "rule": "European sellers print EN-AW 6063 T66 (Dold, Alux), hobby sellers 6063-T5 (Spool3D, Systeal): the alloy is the same, the temper is not known for unbranded stock",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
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
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Sellers cut up to 6000 mm, the usual bar",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 28, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    }
  }
};
