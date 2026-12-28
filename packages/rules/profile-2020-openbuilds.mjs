// Made from profile-2020-openbuilds.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-2020-openbuilds.json, not this file, and run the script again.
export default {
  "_doc": "OpenBuilds V-Slot 20x20 Linear Rail: a 20 x 20 mm rail with a V-Slot in each face, in 6063 T-5 aluminium, anodised clear or black. The size, the slot's opening and width, the bore and the pitch of the cells are printed on OpenBuilds' drawing; it publishes no area, second moments or mass that this build could read, so a beam's figures are worked out from the drawn outline. OpenBuilds shares its design work under CC BY-SA 4.0: dimensions are taken, the shape is not. The drawn outline leaves out the small V marks on the cores.",
  "name": "profile-2020-openbuilds",
  "part": "profile",
  "rules": {
    "family": {
      "value": "v-slot",
      "rule": "A slotted rail whose slots are V tracks for wheels",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "20 mm square",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 1,
      "unit": "",
      "rule": "One cell",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 1,
      "unit": "",
      "rule": "One cell high",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 20,
      "unit": "mm",
      "rule": "Across the section, 20 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 20,
      "unit": "mm",
      "rule": "Up the section, 20 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "corner_radius": {
      "value": 0.5,
      "unit": "mm",
      "rule": "Outside corners are just broken, about 0.5 mm by the drawing's scale. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/ (1500 pixels for 63.8 mm; the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "slot": {
      "value": "slot-6-openbuilds",
      "rule": "Every face of every cell has the V-Slot slot: 4 in all",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.2,
      "unit": "mm",
      "rule": "Centre bore of the section, Ø4.20 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "bore_thread": {
      "value": "M5",
      "rule": "The bore is the tap drill of M5, and V-Slot ends are commonly tapped M5 for an end screw. OpenBuilds' page on tapping V-Slot names its drill taps and not the thread, so this is not from its own words",
      "kind": "community",
      "source": "OpenBuilds documentation, \"Tips and Tricks: Tapping V-Slot\" (it points to OpenBuilds' drill taps and names no thread), https://github.com/OpenBuilds/docs-migrated/wiki",
      "checked": "2026-11-15"
    },
    "alloy": {
      "value": "6063 T-5",
      "rule": "As the page's specifications give it: \"6063 T-5\", \"Anodized Aluminum\"",
      "kind": "spec",
      "source": "OpenBuilds Part Store, \"V-Slot 20x20 Linear Rail\", specifications as the Internet Archive saved the page in 2015, http://openbuildspartstore.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "al6063-t5",
      "rule": "The kit's rule set for EN AW-6063 T5",
      "kind": "spec",
      "source": "OpenBuilds Part Store, \"V-Slot 20x20 Linear Rail\", specifications as the Internet Archive saved the page in 2015, http://openbuildspartstore.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    },
    "lengths": {
      "value": [
        250,
        500,
        1000,
        1500,
        2000
      ],
      "unit": "mm",
      "rule": "Lengths the page offers: 250, 500, 1000, 1500 and 2000 mm",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x20 Linear Rail\" (image 13592), https://us.openbuilds.com/v-slot-20x20-linear-rail/ as the Internet Archive saved it on 2025-11-10, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x20-linear-rail/",
      "checked": "2026-11-15"
    }
  }
};
