// Made from rail-mgn9.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change rail-mgn9.json, not this file, and run the script again.
export default {
  "_doc": "HIWIN MGN9 miniature linear guide: the rail, and its standard carriage (MGN9C) in the rules, its long carriage (MGN9H) as a variant. Figures from HIWIN's MG Series catalogue. Rail along x, its base on the face it is screwed to; the carriage rides over it. Other makers' MGN9 rails share the rail's size and hole pitch; their carriages' ratings differ: give a variant with their figures.",
  "name": "rail-mgn9",
  "part": "rail",
  "variants": {
    "MGN9C": {
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17",
      "values": {}
    },
    "MGN9H": {
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17",
      "values": {
        "carriage_length": 39.9,
        "carriage_length_max": 40.9,
        "carriage_body_length": 29.9,
        "carriage_hole_x": 16,
        "carriage_mass": 0.026,
        "dynamic_rating": 2550,
        "static_rating": 4020,
        "moment_roll": 19.6,
        "moment_pitch": 18.62,
        "moment_yaw": 18.62,
        "carriage_stiffness": 86000
      }
    }
  },
  "rules": {
    "rail_width": {
      "value": 9,
      "unit": "mm",
      "rule": "The rail's width across (WR)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_height": {
      "value": 6.5,
      "unit": "mm",
      "rule": "The rail's height from the face it is screwed to (HR)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_hole_pitch": {
      "value": 20,
      "unit": "mm",
      "rule": "Between the rail's mounting holes along it (P)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_hole_end": {
      "value": 7.5,
      "unit": "mm",
      "rule": "The standard distance from the rail's end to its last hole's centre (E). A rail cut to another length is best cut so E is no more than half the pitch",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf; and HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, 2-4-17 standard and maximum lengths of rail: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_hole_diameter": {
      "value": 3.5,
      "unit": "mm",
      "rule": "The rail's mounting hole through it, under the counterbore (d)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_counterbore_diameter": {
      "value": 6,
      "unit": "mm",
      "rule": "The counterbore for the screw's head (D)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_counterbore_depth": {
      "value": 3.5,
      "unit": "mm",
      "rule": "The counterbore's depth from the rail's top (h)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_thread": {
      "value": "M3",
      "rule": "The thread of the rail's screws",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf; and HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-14 rail mounting bolts: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_screw_length": {
      "value": 8,
      "unit": "mm",
      "rule": "The rail screw HIWIN lists, M3x8, into a tapped face; into a slot nut the length is the fasten check's to choose",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-14 rail mounting bolts: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_mass": {
      "value": 0.38,
      "unit": "kg/m",
      "rule": "The rail's mass per metre",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_length_max": {
      "value": 1200,
      "unit": "mm",
      "rule": "The longest rail sold in one piece",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, 2-4-17 standard and maximum lengths of rail: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "rail_parallelism": {
      "value": [
        125,
        0.014,
        200,
        0.015,
        250,
        0.016,
        315,
        0.017,
        400,
        0.018,
        500,
        0.019,
        630,
        0.02,
        800,
        0.022,
        1000,
        0.023,
        1200,
        0.025,
        1300,
        0.025,
        1400,
        0.026,
        1500,
        0.027,
        1600,
        0.028,
        1700,
        0.029,
        1800,
        0.03,
        1900,
        0.03,
        2000,
        0.031
      ],
      "unit": "mm",
      "rule": "Running parallelism of the carriage to the rail's base, normal class (C): the rail's length up to which it holds, then the tolerance. A rail shorter than 125 mm takes the 100 to 125 mm row's figure, the largest of the short rows, as the text of the first rows could not be read cleanly",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-5 accuracy of running parallelism, normal class (C): https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_length": {
      "value": 28.9,
      "unit": "mm",
      "rule": "The standard carriage's length along the rail with its end seals (L)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_length_max": {
      "value": 29.9,
      "unit": "mm",
      "rule": "The standard carriage's greatest length with its seal lips and screws (L max): the travel is counted from this",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_body_length": {
      "value": 18.9,
      "unit": "mm",
      "rule": "The standard carriage's steel body, without its end caps (L1)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_hole_x": {
      "value": 10,
      "unit": "mm",
      "rule": "Between the standard carriage's tapped holes along the rail (C)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_mass": {
      "value": 0.016,
      "unit": "kg",
      "rule": "The standard carriage's mass",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "dynamic_rating": {
      "value": 1860,
      "unit": "N",
      "rule": "The standard carriage's basic dynamic load rating C, 1.86 kN",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "static_rating": {
      "value": 2550,
      "unit": "N",
      "rule": "The standard carriage's basic static load rating C0, 2.55 kN, square to the rail's face",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "moment_roll": {
      "value": 11.76,
      "unit": "N m",
      "rule": "The standard carriage's static rated moment about the rail's axis (MR)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "moment_pitch": {
      "value": 7.35,
      "unit": "N m",
      "rule": "The standard carriage's static rated moment tipping it end over end (MP)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "moment_yaw": {
      "value": 7.35,
      "unit": "N m",
      "rule": "The standard carriage's static rated moment turning it across the rail (MY)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_stiffness": {
      "value": 59000,
      "unit": "N/mm",
      "rule": "The standard carriage's radial stiffness at very light preload (Z0), 59 N/µm. A light clearance (ZF) carriage is softer; HIWIN gives no figure for it",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-7 radial stiffness: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_width": {
      "value": 20,
      "unit": "mm",
      "rule": "The carriage's width across the rail (W)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_height": {
      "value": 10,
      "unit": "mm",
      "rule": "The carriage's top over the face the rail is screwed to (H)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_clearance": {
      "value": 2,
      "unit": "mm",
      "rule": "The gap under the carriage over that face (H1)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf; and HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-13 shoulder heights and fillets: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_hole_y": {
      "value": 15,
      "unit": "mm",
      "rule": "Between the carriage's tapped holes across the rail (B)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_thread": {
      "value": "M3",
      "rule": "The thread of the carriage's four tapped holes",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_thread_depth": {
      "value": 3,
      "unit": "mm",
      "rule": "How deep the carriage's tapped holes go (from Mxl)",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, the MGN dimension table: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    },
    "carriage_play": {
      "value": 0.01,
      "unit": "mm",
      "rule": "The most the carriage moves across its rail with no load, light clearance (ZF): 4 to 10 µm, the class most often sold. Very light preload (Z0) is 0 to 3 µm",
      "kind": "spec",
      "source": "HIWIN MG Series catalogue 2025 (G99TE24-2410), section 2-4, table 2-4-6 preload classes: https://s3.amazonaws.com/www.motionusa.com/hiwin/2025/MG%20Series-2025.pdf",
      "checked": "2026-11-17"
    }
  }
};
