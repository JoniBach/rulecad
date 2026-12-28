// Made from slot-6-openbuilds.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-6-openbuilds.json, not this file, and run the script again.
export default {
  "_doc": "The slot of OpenBuilds V-Slot linear rail: a T-slot whose mouth is a V, so that a wheel with a V rim runs in it. Opening (6.25), the lip (1.80), the width under the lips (11), the height under the lips (4.30), the V's width at the face (9.16) and its angle (90 degrees) are printed on OpenBuilds' drawings; the floor and the flanks are scaled off them, and say so. OpenBuilds shares its design work under CC BY-SA 4.0: dimensions are taken, the shape is not, and the kit draws the slot from these figures. The drawn slot leaves out the small V mark in the middle of the floor. Clones are sold under the same name with other figures: measure yours.",
  "name": "slot-6-openbuilds",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 6.25,
      "unit": "mm",
      "rule": "Between the lips below the V, 6.25 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 1.8,
      "unit": "mm",
      "rule": "From the face to the underside of the lip: 1.80 on the drawing (the gallery image's scale gives 1.79)",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"V-Slot 20X40 Linear Rail\" (PDF), as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "cavity_width": {
      "value": 11,
      "unit": "mm",
      "rule": "Width under the lips, 11 on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 6.1,
      "unit": "mm",
      "rule": "From the face to the floor: the drawing prints 1.80 from the face to the underside of the lip and 4.30 from there to the floor, so 6.10",
      "kind": "derived",
      "source": "OpenBuilds, dimension drawing \"V-Slot 20X40 Linear Rail\" (PDF), as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "floor_width": {
      "value": 5.7,
      "unit": "mm",
      "rule": "Width of the flat floor: the walls run straight to about 3.4 mm below the face, then close in at 45 degrees. Not dimensioned: measure yours",
      "kind": "estimate",
      "source": "scaled off OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/ (1500 pixels for 63.8 mm; the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks close in at 45 degrees, as drawn. Not dimensioned",
      "kind": "estimate",
      "source": "scaled off OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/ (1500 pixels for 63.8 mm; the drawing prints no figure for it)",
      "checked": "2026-11-15"
    },
    "track_width": {
      "value": 9.16,
      "unit": "mm",
      "rule": "Width of the V at the face, where a wheel's rim enters: 9.16 on the drawing, the V running 1.455 mm down to the 6.25 opening at 45 degrees a side. A clone's track may differ: measure yours before a wheel is fitted to it",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"V-Slot 20X40 Linear Rail\" (PDF), as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "track_angle": {
      "value": 90,
      "unit": "deg",
      "rule": "The V's two sides are at right angles to each other (each at 45 degrees to the face): 90 degrees on the drawing",
      "kind": "spec",
      "source": "OpenBuilds, dimension drawing \"V-Slot 20X40 Linear Rail\" (PDF), as mirrored in the OpenBuilds drawings folder of github.com/eric-wieser/2.12-robot, https://github.com/eric-wieser/2.12-robot/tree/master/hardware/Third-party/Openbuilds/PDF%20Drawings",
      "checked": "2026-11-17"
    },
    "nut_family": {
      "value": "slot-6-openbuilds",
      "rule": "It takes the tee nuts sold for V-Slot (M5): the cavity is narrower and shallower than a 20 mm T-slot's (11 against 12), so not every 20 series nut goes in",
      "kind": "community",
      "source": "OpenBuilds, dimension drawing in the gallery of its product page \"V-Slot 20x40 Linear Rail\" (image 13605), https://us.openbuilds.com/v-slot-20x40-linear-rail/ as the Internet Archive saved it on 2025-12-07, https://web.archive.org/web/2025/https://us.openbuilds.com/v-slot-20x40-linear-rail/",
      "checked": "2026-11-15"
    }
  }
};
