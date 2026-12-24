// Made from t8-screw.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change t8-screw.json, not this file, and run the script again.
export default {
  "_doc": "A T8 trapezoidal lead screw, 8 mm outside, 2 mm thread pitch, the unbranded hobby part: community until measured. The main figures are the common 4-start, 8 mm lead (Tr8x8(P2)); variants lead-2 and lead-4 are the 1-start and 2-start screws on the same thread form. DIN 103 / ISO 2904 tabulates Tr8 only at 1.5 mm pitch, so the 2 mm thread is not a tabulated size: its dimensions come from the standard's formulas. Efficiency and self-locking are estimates at a friction nobody publishes for brass or POM on these screws: measure it before trusting a screw to hold a load unpowered.",
  "name": "t8-screw",
  "part": "leadscrew",
  "variants": {
    "lead-2": {
      "kind": "community",
      "source": "Wenzel Lab T8 lead screw nut, https://wenzel-lab.github.io/syringe-pumps-and-controller/parts/mech/lead-screw-nut.html",
      "checked": "2026-11-10",
      "values": {
        "lead": 2,
        "starts": 1,
        "thread": "Tr8x2",
        "helix_angle": 5.2
      }
    },
    "lead-4": {
      "kind": "community",
      "source": "Rat Rig POM lead screw nut, TR8*4, https://ratrig.com/leadscrew-nut-pom-tr8-4.html",
      "checked": "2026-11-10",
      "values": {
        "lead": 4,
        "starts": 2,
        "thread": "Tr8x4(P2)",
        "helix_angle": 10.31
      }
    }
  },
  "rules": {
    "thread": {
      "value": "Tr8x8(P2)",
      "rule": "Trapezoidal, 8 mm outside, 8 mm lead, 2 mm pitch, four starts",
      "kind": "community",
      "source": "Pololu traveling nut for TR8x8(P2) rods, https://pololu.com/product/2688/specs",
      "checked": "2026-11-09"
    },
    "diameter": {
      "value": 8,
      "unit": "mm",
      "rule": "Outside diameter of the thread",
      "kind": "community",
      "source": "Handson Technology T8 flange nut data sheet, https://handsontec.com/dataspecs/linear%20motion/T8-Copper-Nut.pdf",
      "checked": "2026-11-09"
    },
    "pitch": {
      "value": 2,
      "unit": "mm",
      "rule": "Thread pitch, flank to flank of the next start",
      "kind": "community",
      "source": "Handson Technology T8 flange nut data sheet, https://handsontec.com/dataspecs/linear%20motion/T8-Copper-Nut.pdf",
      "checked": "2026-11-09"
    },
    "lead": {
      "value": 8,
      "unit": "mm",
      "rule": "Travel in one turn: pitch times starts",
      "kind": "community",
      "source": "Handson Technology T8 flange nut data sheet, https://handsontec.com/dataspecs/linear%20motion/T8-Copper-Nut.pdf",
      "checked": "2026-11-09"
    },
    "starts": {
      "value": 4,
      "unit": "",
      "rule": "Independent threads on the screw",
      "kind": "community",
      "source": "Handson Technology T8 flange nut data sheet, https://handsontec.com/dataspecs/linear%20motion/T8-Copper-Nut.pdf",
      "checked": "2026-11-09"
    },
    "pitch_diameter": {
      "value": 7,
      "unit": "mm",
      "rule": "Pitch diameter, from the ISO 2904 formula d2 = d - 0.5 P (Tr8 at 2 mm pitch is not in its table)",
      "kind": "community",
      "source": "Roymech trapezoidal threads (ISO 2904 table and formulas), https://roymech.org/Useful_Tables/Screws/Trapezoidal.html",
      "checked": "2026-11-09"
    },
    "root_diameter": {
      "value": 5.5,
      "unit": "mm",
      "rule": "Root diameter d3 = d - 2 (0.5 P + ac), ISO 2904 formula, with ac = 0.25 mm taken from the table's 9 mm x 2 mm row (D4 = 9.5). That table has typos elsewhere: measure it",
      "kind": "community",
      "source": "Roymech trapezoidal threads (ISO 2904 table and formulas), https://roymech.org/Useful_Tables/Screws/Trapezoidal.html",
      "checked": "2026-11-09"
    },
    "helix_angle": {
      "value": 19.99,
      "unit": "deg",
      "rule": "Lead angle at the pitch diameter, atan(lead / (pi * pitch_diameter))",
      "kind": "community",
      "source": "Roymech trapezoidal threads (ISO 2904 table and formulas), https://roymech.org/Useful_Tables/Screws/Trapezoidal.html",
      "checked": "2026-11-09"
    },
    "friction_coefficient": {
      "value": 0.15,
      "unit": "",
      "rule": "An assumed thread friction: igus's published figure for iglidur J running dry. No figure was found for brass or POM on these screws",
      "kind": "estimate",
      "source": "igus blog on lead screw efficiency, https://blog.igus.eu/?p=19485",
      "checked": "2026-11-09"
    },
    "efficiency_note": {
      "value": "eta = tan(a) / tan(a + atan(f / cos 15 deg)), with a the helix angle. At f = 0.15: lead 8: helix 19.99 deg, about 66%, back-drives; lead 4: helix 10.31 deg, about 52%, back-drives; lead 2: helix 5.2 deg, about 36%, self-locks. Self-locking while tan(a) < f / cos 15 deg. igus finds dry single-start trapezoidal nuts run at 20 to 48%",
      "rule": "Efficiency and back-driving, computed at the assumed friction. PBC Linear says efficiency is a calculated value and testing decides",
      "kind": "estimate",
      "source": "igus blog on lead screw efficiency, https://blog.igus.eu/?p=19485; PBC Linear, what is lead screw efficiency, https://pbclinear.com/blogs/blog/what-is-lead-screw-efficiency-in-linear-motion",
      "checked": "2026-11-09"
    }
  }
};
