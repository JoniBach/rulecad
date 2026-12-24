// Made from profile-4080-openbuilds-cbeam.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change profile-4080-openbuilds-cbeam.json, not this file, and run the script again.
export default {
  "_doc": "OpenBuilds C-Beam 40x80 Linear Rail: an 80 x 40 mm C, six cells of 20 mm, with a channel 40 wide and 20 deep between its arms for a lead screw and a gantry, in 6063 T-5 aluminium, anodised clear or black. The size, the slot's opening and width, the bore and the pitch of the cells are printed on OpenBuilds' drawing; it publishes no area, second moments or mass that this build could read, so a beam's figures are worked out from the drawn outline. OpenBuilds shares its design work under CC BY-SA 4.0: dimensions are taken, the shape is not. The drawn outline leaves out the small V marks on the cores and the true corners of the hollows; the two hollows beside the uprights have a shape of their own on the drawing, and are drawn here as the others.",
  "name": "profile-4080-openbuilds-cbeam",
  "part": "profile",
  "rules": {
    "family": {
      "value": "v-slot",
      "rule": "A slotted rail whose slots are V tracks for wheels",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "series": {
      "value": 20,
      "unit": "mm",
      "rule": "Cells 20 mm apart: \"20\" between the bores on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "cells_across": {
      "value": 4,
      "unit": "",
      "rule": "4 cells side by side",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "cells_up": {
      "value": 2,
      "unit": "",
      "rule": "2 cells high",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "cells_absent": {
      "value": "2,2; 3,2",
      "rule": "A C: four cells along the bottom and one standing on each end, so the two upper middle cells are not there. The open faces they leave (the floor of the C and the insides of its arms) have slots like the outside",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 80,
      "unit": "mm",
      "rule": "Across the section, 80 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 40,
      "unit": "mm",
      "rule": "Up the section, 40 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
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
      "rule": "Every face of every cell has the V-Slot slot: 14 in all, 4 of them inside the C (2 in its floor, 1 on the inside of each arm)",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    },
    "chamber_width": {
      "value": 16.4,
      "unit": "mm",
      "rule": "The closed hollow between two cells, out to a wall of about 1.8 mm at each face: 16.4 by the drawing's scale. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/ (1500 pixels for 63.8 mm; the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "chamber_length": {
      "value": 5.4,
      "unit": "mm",
      "rule": "The hollow keeps its full width for about 5.4 mm, then steps in 2 mm and closes along the flanks. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/ (1500 pixels for 63.8 mm; the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "bore_diameter": {
      "value": 4.2,
      "unit": "mm",
      "rule": "Centre bore of each cell, Ø4.20 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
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
      "rule": "OpenBuilds' page for the 20x20 gives \"6063 T-5\"; this size's page names no alloy, and is taken to be the same",
      "kind": "community",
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
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"C-Beam 40x80 Linear Rail\" (image 13596), https://us.openbuilds.com/c-beam-linear-rail/ as the Internet Archive saved it on 2025-12-13, https://web.archive.org/web/2025/https://us.openbuilds.com/c-beam-linear-rail/",
      "checked": "2026-11-15"
    }
  }
};
