// Made from hexkey.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change hexkey.json, not this file, and run the script again.
export default {
  "_doc": "Hexagon socket screw keys (L-shaped hex keys) and the tools that turn a fixing: what a key needs to reach a screw's head. Sizes by the key's width across its flats, each list in the same order as sizes. A fixing reads its key size from its thread's set (m3.head_key and the rest) and its reach from here. kind as in x1c.json.",
  "name": "hexkey",
  "rules": {
    "sizes": {
      "value": [
        1.5,
        2,
        2.5,
        3,
        4,
        5,
        6,
        8,
        10,
        12
      ],
      "unit": "mm",
      "rule": "Hex key sizes, across the flats (s nominal), in the order of the lists below",
      "kind": "spec",
      "source": "ISO 2936:2001 (assembly tools for screws and nuts, hexagon socket screw keys), as tabulated at https://amesweb.info/Tools/Hexagon-Socket-Screw-Key-Chart.aspx",
      "checked": "2026-11-15"
    },
    "corners": {
      "value": [
        1.63,
        2.18,
        2.75,
        3.31,
        4.44,
        5.58,
        6.71,
        8.97,
        11.23,
        13.44
      ],
      "unit": "mm",
      "rule": "A hex key's width across its corners, at least (e min), size by size: the round the key turns in, so the room a key needs across its axis",
      "kind": "spec",
      "source": "ISO 2936:2001 (assembly tools for screws and nuts, hexagon socket screw keys), as tabulated at https://amesweb.info/Tools/Hexagon-Socket-Screw-Key-Chart.aspx",
      "checked": "2026-11-15"
    },
    "long_arm": {
      "value": [
        46.5,
        52,
        58.5,
        66,
        74,
        85,
        96,
        108,
        122,
        137
      ],
      "unit": "mm",
      "rule": "A standard hex key's long arm (l1), size by size: a key put in along the screw's axis by its long arm, turned by its short arm, needs this much clear over the head",
      "kind": "spec",
      "source": "ISO 2936:2001 (assembly tools for screws and nuts, hexagon socket screw keys), standard series, as tabulated at https://amesweb.info/Tools/Hexagon-Socket-Screw-Key-Chart.aspx",
      "checked": "2026-11-15"
    },
    "short_arm": {
      "value": [
        15.5,
        18,
        20.5,
        23,
        29,
        33,
        38,
        44,
        50,
        57
      ],
      "unit": "mm",
      "rule": "A standard hex key's short arm (l2), size by size: the least a key can reach down to a head with, its long arm then swung round as the handle",
      "kind": "spec",
      "source": "ISO 2936:2001 (assembly tools for screws and nuts, hexagon socket screw keys), standard series, as tabulated at https://amesweb.info/Tools/Hexagon-Socket-Screw-Key-Chart.aspx",
      "checked": "2026-11-15"
    },
    "ball_end_tilt": {
      "value": 25,
      "unit": "deg",
      "rule": "How far off a screw's axis a ball-end hex key still turns it: a head the straight line cannot reach may be reached tilted this far. A ball end takes less torque than a straight key, so a screw only a ball end reaches is said",
      "kind": "community",
      "source": "Bondhus Balldriver keys, a 25 degree working angle as the maker's figure is given in sellers' listings: https://marssupply.com/Product/BON26554 (2.5 mm), https://www.pelicansalessupply.com/products/bondhus-balldriver-l-wrench-keys-5-mm-4-7-in-long. No standard covers ball ends",
      "checked": "2026-11-15"
    },
    "socket_wall": {
      "value": 2,
      "unit": "mm",
      "rule": "The wall of a socket or ring spanner round a hexagon head, taken for the room a hexagon head needs round its corners: an estimate, no standard was read for it",
      "kind": "estimate",
      "source": "A working figure of @rulecad/cad, to be measured on the sockets in use",
      "checked": "2026-11-15"
    }
  }
};
