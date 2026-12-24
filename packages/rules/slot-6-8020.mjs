// Made from slot-6-8020.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-6-8020.json, not this file, and run the script again.
export default {
  "_doc": "The T-slot of 80/20's 10 series (1 inch) profiles, in mm with each inch figure in its rule. Opening, lip, width under the lips, depth and the 2 degree \"drop lock\" (the lips lean in, so a tightened fastener springs them flat and locks) are printed on 80/20's catalogue drawing; the floor's width is the drawing's core dimension, and the flanks follow the webs, which run along the section's diagonals. The drawn slot leaves out the rounds at the floor and the lips' tips, and the small \"align-a-grooves\" on the faces.",
  "name": "slot-6-8020",
  "part": "slot",
  "rules": {
    "opening": {
      "value": 6.5,
      "unit": "mm",
      "rule": "Between the lips: .256 in TYP on the drawing",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "lip_thickness": {
      "value": 2.21,
      "unit": "mm",
      "rule": "Lip thickness at its tip: .087 in TYP on the drawing. At the cavity's wall the lip is .093 in thick, by the drop lock's 2 degrees: the drawing's .323 depth less its .23 under the lip",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "lip_angle": {
      "value": 2,
      "unit": "deg",
      "rule": "Drop lock: the underside of each lip slopes 2 degrees, thicker toward the cavity's wall",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "cavity_width": {
      "value": 14.83,
      "unit": "mm",
      "rule": "Width under the lips: .584 in TYP on the drawing",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "cavity_depth": {
      "value": 8.2,
      "unit": "mm",
      "rule": "From the face to the floor: .323 in TYP on the drawing",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "floor_width": {
      "value": 5.87,
      "unit": "mm",
      "rule": "Width of the floor, taken where the webs' straight sides would meet it: the webs are .087 in thick (TYP on the drawing) and run along the section's diagonals, so their sides cross the .323 in depth this far apart. The drawing rounds them into the core, which is .356 in across",
      "kind": "derived",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "flank_angle": {
      "value": 45,
      "unit": "deg",
      "rule": "The flanks are the sides of the webs, which run from the core to the corners along the section's diagonals: 45 degrees",
      "kind": "derived",
      "source": "80/20 Inc., Product Catalog 24, page 2-16 (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    },
    "nut_family": {
      "value": "slot-6-8020",
      "rule": "It takes 80/20's 10 series T-nuts (1/4-20 and others): slide-in, drop-in and roll-in",
      "kind": "spec",
      "source": "80/20 Inc., Product Catalog 24, page 8-1 and after (Fasteners) (read from a distributor's copy of the catalogue; 8020.net)",
      "checked": "2026-11-15"
    }
  }
};
