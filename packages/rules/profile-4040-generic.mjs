// Made from profile-4040-generic.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4040-generic.json, not this file, and run the script again.
export default {
  "_doc": "A 40 x 40 mm slotted aluminium profile as sold unbranded (\"4040, 40x40 slot 8, I-type light\"): a stand-in until the bar in hand is measured (cad measure, or a caliper and cad rules draft profile). Its outline is one named seller's CAD outline (KJN), its section figures and alloy another's catalogue (Dold Mechatronik), and every figure is community. This is the light section; a heavy one with no corner hollows is sold under the same name (KJN IR02603: 916 mm², 2.47 kg/m), and Far-East \"4040\" stock has lips about 2 mm thick, not 4.5. The drawn outline leaves out the rounded mouths, the pocket cut behind each lip (which makes the lips hooks) and the curve of the flanks, so it comes out about a fifth heavier and stiffer than the sellers' figures: a beam should use those, not the drawn ones.",
  "name": "profile-4040-generic",
  "part": "profile",
  "rules": {
    "family": {
      "value": "t-slot",
      "rule": "A slotted section for T-nuts",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 40,
      "unit": "mm",
      "rule": "Slots 40 mm apart",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 40,
      "unit": "mm",
      "rule": "Across the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 4,
      "unit": "mm",
      "rule": "Outside corners, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-8-i",
      "rule": "Every face has the series' 8 mm slot",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 6.8,
      "unit": "mm",
      "rule": "Centre bore, plain round: 6.8 in KJN's outline and \"Core hole 6,8 - 0,2 mm\" at Dold. Measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M8",
      "rule": "Sellers offer M8 cut in the end (\"Core is suitable for accepting an M8 thread\" at Dold; an \"M8\" end-tapping option at KJN)",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "corner_hollow_width": {
      "value": 6.4,
      "unit": "mm",
      "rule": "A closed hollow in each corner, 6.4 mm square with rounded corners in KJN's outline (drawn square here). Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "corner_hollow_wall": {
      "value": 1.8,
      "unit": "mm",
      "rule": "The wall outside each corner hollow, in KJN's outline. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "KJN Aluminium Profile, DXF of part IR02633 (40x40L), https://www.aluminium-profile.co.uk/wp-content/uploads/downloadfiles/DXF_Files/ITM%20PROFILES/8mm%20Slot/40X40L%20ITM02633.DXF",
      "checked": "2026-11-15"
    },
    "area": {
      "value": 648.9,
      "unit": "mm²",
      "rule": "Area, 648,9 mm² in Dold's table for its 40x40L I-Type Groove 8. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_x": {
      "value": 90645,
      "unit": "mm⁴",
      "rule": "Second moment 90645 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "inertia_y": {
      "value": 90645,
      "unit": "mm⁴",
      "rule": "Second moment 90645 mm⁴ in Dold's table. Unbranded stock differs from seller to seller: measure yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_x": {
      "value": 4532.2,
      "unit": "mm³",
      "rule": "Section modulus 4532,2 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "section_modulus_y": {
      "value": 4532.2,
      "unit": "mm³",
      "rule": "Section modulus 4532,2 mm³ in Dold's table",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "mass_per_metre": {
      "value": 1.759,
      "unit": "kg/m",
      "rule": "Mass \"ca. 1,759\" kg/m in Dold's table. Weigh a metre of yours",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "EN AW-6063",
      "rule": "European sellers print EN-AW 6063 T66 (Dold, Alux), hobby sellers 6063-T5 (Spool3D, Systeal): the alloy is the same, the temper is not known for unbranded stock",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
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
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    },
    "cut_length_max": {
      "value": 6000,
      "unit": "mm",
      "rule": "Sellers cut up to 6000 mm, the usual bar",
      "kind": "community",
      "source": "Dold Mechatronik, Datasheet Aluminum Profiles (complete catalogue), version 2026_01_29, page 118, https://www.dold-mechatronik.de/documents/Datasheets/AluminumProfiles/Dold_Mechatronik_Aluminum_Profile_CompleteCatalog.pdf",
      "checked": "2026-11-15"
    }
  }
};
