// Made from m3.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change m3.json, not this file, and run the script again.
export default {
  "_doc": "M3: the ISO metric coarse thread and what hangs off it, for motor faces and most printed parts. Holes, the socket cap, button, countersunk and hexagon heads, nuts, washer, set screw, the lengths sold and its strength, each from its standard as tabulated on the pages its source names; its heat-set insert (CNC Kitchen's) is a community figure until measured; its pilot in plastic is Bambu Lab's figure, community until measured. The names designs have always read keep their values: clearance is the ISO 273 normal hole, head and head_height the ISO 4762 socket cap head, nut_flats and nut_height the ISO 4032 nut. kind as in x1c.json.",
  "name": "m3",
  "part": "thread",
  "interface": {
    "screw_clearance": "clearance",
    "screw_head": "head",
    "screw_head_height": "head_height"
  },
  "variants": {
    "M3x3": {
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-15",
      "values": {
        "insert_length": 3,
        "insert_depth": 4
      }
    },
    "M3x5x4-voron": {
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-15",
      "values": {
        "insert_length": 4,
        "insert_depth": 5,
        "insert_diameter": 5,
        "insert_hole": 4.4
      }
    }
  },
  "rules": {
    "thread_form": {
      "value": "metric",
      "rule": "An ISO metric thread, coarse pitch (60° flanks)",
      "kind": "spec",
      "source": "ISO 261 and ISO 262 (general purpose metric threads, coarse and fine pitches), as tabulated at https://en.wikipedia.org/wiki/ISO_metric_screw_thread and in the thread column of https://www.fasteners.eu/standards/ISO/4762/",
      "checked": "2026-11-14"
    },
    "thread": {
      "value": "M3",
      "rule": "The thread as it is written: M3 is 3 mm across with a 0.5 mm pitch",
      "kind": "spec",
      "source": "ISO 261 and ISO 262 (general purpose metric threads, coarse and fine pitches), as tabulated at https://en.wikipedia.org/wiki/ISO_metric_screw_thread and in the thread column of https://www.fasteners.eu/standards/ISO/4762/",
      "checked": "2026-11-14"
    },
    "major_diameter": {
      "value": 3,
      "unit": "mm",
      "rule": "M3 major (nominal) diameter",
      "kind": "spec",
      "source": "ISO 261 and ISO 262 (general purpose metric threads, coarse and fine pitches), as tabulated at https://en.wikipedia.org/wiki/ISO_metric_screw_thread and in the thread column of https://www.fasteners.eu/standards/ISO/4762/",
      "checked": "2026-11-14"
    },
    "pitch": {
      "value": 0.5,
      "unit": "mm",
      "rule": "M3 coarse pitch",
      "kind": "spec",
      "source": "ISO 261 and ISO 262 (general purpose metric threads, coarse and fine pitches), as tabulated at https://en.wikipedia.org/wiki/ISO_metric_screw_thread and in the thread column of https://www.fasteners.eu/standards/ISO/4762/",
      "checked": "2026-11-14"
    },
    "tap_drill": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Drill for tapping M3 coarse in metal: the major diameter less the pitch",
      "kind": "spec",
      "source": "ISO 2306 (drills for use before tapping), as tabulated at https://amesweb.info/Screws/metric-tap-drill-chart.aspx and https://www.engineeringtoolbox.com/metric-threads-d_777.html",
      "checked": "2026-11-14"
    },
    "clearance_close": {
      "value": 3.2,
      "unit": "mm",
      "rule": "Clearance hole for an M3 screw, close fit (ISO 273 fine series)",
      "kind": "spec",
      "source": "ISO 273 (clearance holes for bolts and screws), as tabulated at https://www.amesweb.info/Screws/Metric-Clearance-Hole-Chart.aspx and in IS 1821:1987 (identical with ISO 273:1979) at https://law.resource.org/pub/in/bis/S01/is.1821.1987.pdf",
      "checked": "2026-11-14"
    },
    "clearance": {
      "value": 3.4,
      "unit": "mm",
      "rule": "Clearance hole for an M3 screw, normal fit (ISO 273 medium series)",
      "kind": "spec",
      "source": "ISO 273 (clearance holes for bolts and screws), as tabulated at https://www.amesweb.info/Screws/Metric-Clearance-Hole-Chart.aspx and in IS 1821:1987 (identical with ISO 273:1979) at https://law.resource.org/pub/in/bis/S01/is.1821.1987.pdf",
      "checked": "2026-11-14"
    },
    "clearance_loose": {
      "value": 3.6,
      "unit": "mm",
      "rule": "Clearance hole for an M3 screw, loose fit (ISO 273 coarse series)",
      "kind": "spec",
      "source": "ISO 273 (clearance holes for bolts and screws), as tabulated at https://www.amesweb.info/Screws/Metric-Clearance-Hole-Chart.aspx and in IS 1821:1987 (identical with ISO 273:1979) at https://law.resource.org/pub/in/bis/S01/is.1821.1987.pdf",
      "checked": "2026-11-14"
    },
    "head": {
      "value": 5.5,
      "unit": "mm",
      "rule": "M3 socket head cap screw head diameter, at most (dk max, plain head; a knurled head may be 5.68)",
      "kind": "spec",
      "source": "ISO 4762 (hexagon socket head cap screws), as tabulated at https://www.fasteners.eu/standards/ISO/4762/ and https://fasten.it/norms/norm/din_en_iso_4762 (DIN EN ISO 4762:2004-06)",
      "checked": "2026-11-14"
    },
    "head_height": {
      "value": 3,
      "unit": "mm",
      "rule": "M3 socket head cap screw head height, at most (k max)",
      "kind": "spec",
      "source": "ISO 4762 (hexagon socket head cap screws), as tabulated at https://www.fasteners.eu/standards/ISO/4762/ and https://fasten.it/norms/norm/din_en_iso_4762 (DIN EN ISO 4762:2004-06)",
      "checked": "2026-11-14"
    },
    "head_key": {
      "value": 2.5,
      "unit": "mm",
      "rule": "Hex key for an M3 socket head cap screw (s nominal)",
      "kind": "spec",
      "source": "ISO 4762 (hexagon socket head cap screws), as tabulated at https://www.fasteners.eu/standards/ISO/4762/ and https://fasten.it/norms/norm/din_en_iso_4762 (DIN EN ISO 4762:2004-06)",
      "checked": "2026-11-14"
    },
    "head_face": {
      "value": 5.07,
      "unit": "mm",
      "rule": "M3 socket head cap screw: the diameter of the flat face under its head that bears on the part, at least (dw min). The head's rim past it is rounded off, so the load is spread over a ring this wide, not the whole head",
      "kind": "spec",
      "source": "ISO 4762 (hexagon socket head cap screws), as tabulated at https://www.fasteners.eu/standards/ISO/4762/ and https://fasten.it/norms/norm/din_en_iso_4762 (DIN EN ISO 4762:2004-06)",
      "checked": "2026-11-30"
    },
    "button_head": {
      "value": 5.7,
      "unit": "mm",
      "rule": "M3 button head socket screw head diameter, at most (dk max)",
      "kind": "spec",
      "source": "ISO 7380-1 (hexagon socket button head screws), as tabulated at https://www.fasteners.eu/standards/ISO/7380/ and https://fasten.it/norms/norm/din_en_iso_7380-1",
      "checked": "2026-11-14"
    },
    "button_head_height": {
      "value": 1.65,
      "unit": "mm",
      "rule": "M3 button head socket screw head height, at most (k max)",
      "kind": "spec",
      "source": "ISO 7380-1 (hexagon socket button head screws), as tabulated at https://www.fasteners.eu/standards/ISO/7380/ and https://fasten.it/norms/norm/din_en_iso_7380-1",
      "checked": "2026-11-14"
    },
    "button_key": {
      "value": 2,
      "unit": "mm",
      "rule": "Hex key for an M3 button head socket screw (s nominal): a size smaller than the cap screw's",
      "kind": "spec",
      "source": "ISO 7380-1 (hexagon socket button head screws), as tabulated at https://www.fasteners.eu/standards/ISO/7380/ and https://fasten.it/norms/norm/din_en_iso_7380-1",
      "checked": "2026-11-14"
    },
    "button_head_face": {
      "value": 5,
      "unit": "mm",
      "rule": "M3 button head socket screw: the diameter of the flat face under its head that bears on the part, at least (dw min). The head's rim past it is rounded off, so the load is spread over a ring this wide, not the whole head",
      "kind": "spec",
      "source": "ISO 7380-1 (hexagon socket button head screws), as tabulated at https://www.fasteners.eu/standards/ISO/7380/ and https://fasten.it/norms/norm/din_en_iso_7380-1",
      "checked": "2026-11-30"
    },
    "countersunk_head": {
      "value": 6.72,
      "unit": "mm",
      "rule": "M3 countersunk socket screw head diameter where its cone would meet a sharp edge (dk theoretical max): a seat this wide takes any head flush. The head as made is at least 5.54. The older DIN 7991 gave 6: this is the current ISO figure",
      "kind": "spec",
      "source": "ISO 10642 (hexagon socket countersunk head screws), as tabulated at https://fasten.it/norms/norm/din_en_iso_10642 (DIN EN ISO 10642:2020-02) and https://engineersedge.com/hardware/bs_en_iso_10642_14583.htm",
      "checked": "2026-11-14"
    },
    "countersunk_head_height": {
      "value": 1.86,
      "unit": "mm",
      "rule": "M3 countersunk socket screw head height, at most (k max): the depth of the cone from the sharp edge to the thread",
      "kind": "spec",
      "source": "ISO 10642 (hexagon socket countersunk head screws), as tabulated at https://fasten.it/norms/norm/din_en_iso_10642 (DIN EN ISO 10642:2020-02) and https://engineersedge.com/hardware/bs_en_iso_10642_14583.htm",
      "checked": "2026-11-14"
    },
    "countersunk_angle": {
      "value": 90,
      "unit": "deg",
      "rule": "M3 countersunk head cone angle, across the whole cone (90° +2°)",
      "kind": "spec",
      "source": "ISO 10642 (hexagon socket countersunk head screws), as tabulated at https://fasten.it/norms/norm/din_en_iso_10642 (DIN EN ISO 10642:2020-02) and https://engineersedge.com/hardware/bs_en_iso_10642_14583.htm",
      "checked": "2026-11-14"
    },
    "countersunk_key": {
      "value": 2,
      "unit": "mm",
      "rule": "Hex key for an M3 countersunk socket screw (s nominal)",
      "kind": "spec",
      "source": "ISO 10642 (hexagon socket countersunk head screws), as tabulated at https://fasten.it/norms/norm/din_en_iso_10642 (DIN EN ISO 10642:2020-02) and https://engineersedge.com/hardware/bs_en_iso_10642_14583.htm",
      "checked": "2026-11-14"
    },
    "hex_head_flats": {
      "value": 5.5,
      "unit": "mm",
      "rule": "M3 hexagon head screw width across flats (s nominal, the spanner size)",
      "kind": "spec",
      "source": "ISO 4017 (hexagon head screws, threaded to the head), as tabulated at https://www.fasteners.eu/standards/ISO/4017/ and https://fasten.it/norms/norm/din_en_iso_4017 (DIN EN ISO 4017:2014-10)",
      "checked": "2026-11-14"
    },
    "hex_head_height": {
      "value": 2,
      "unit": "mm",
      "rule": "M3 hexagon head screw head height (k nominal)",
      "kind": "spec",
      "source": "ISO 4017 (hexagon head screws, threaded to the head), as tabulated at https://www.fasteners.eu/standards/ISO/4017/ and https://fasten.it/norms/norm/din_en_iso_4017 (DIN EN ISO 4017:2014-10)",
      "checked": "2026-11-14"
    },
    "hex_head_face": {
      "value": 4.57,
      "unit": "mm",
      "rule": "M3 hexagon head screw: the diameter of the flat face under its head that bears on the part, at least (dw min, product grade A; grade B is a little smaller). The head's corners are chamfered off underneath, so the load is spread over a ring this wide, not across the flats",
      "kind": "spec",
      "source": "ISO 4017 (hexagon head screws, threaded to the head), as tabulated at https://www.fasteners.eu/standards/ISO/4017/ and https://fasten.it/norms/norm/din_en_iso_4017 (DIN EN ISO 4017:2014-10)",
      "checked": "2026-11-30"
    },
    "nut_flats": {
      "value": 5.5,
      "unit": "mm",
      "rule": "M3 hexagon nut width across flats (s nominal)",
      "kind": "spec",
      "source": "ISO 4032 (hexagon regular nuts, style 1), as tabulated at https://www.fasteners.eu/standards/ISO/4032/ and https://fasten.it/norms/norm/din_en_iso_4032 (DIN EN ISO 4032:2013-04), and in the standard's own table 1 (ISO 4032:1999) at https://cdn.standards.iteh.ai/samples/26382/0f8d850e82f741f5b13e5ed78b236426/ISO-4032-1999.pdf",
      "checked": "2026-11-14"
    },
    "nut_height": {
      "value": 2.4,
      "unit": "mm",
      "rule": "M3 hexagon nut height, at most (m max)",
      "kind": "spec",
      "source": "ISO 4032 (hexagon regular nuts, style 1), as tabulated at https://www.fasteners.eu/standards/ISO/4032/ and https://fasten.it/norms/norm/din_en_iso_4032 (DIN EN ISO 4032:2013-04), and in the standard's own table 1 (ISO 4032:1999) at https://cdn.standards.iteh.ai/samples/26382/0f8d850e82f741f5b13e5ed78b236426/ISO-4032-1999.pdf",
      "checked": "2026-11-14"
    },
    "square_nut_flats": {
      "value": 5.5,
      "unit": "mm",
      "rule": "M3 thin square nut width across flats (s nominal)",
      "kind": "spec",
      "source": "DIN 562 (square thin nuts), as tabulated at https://fasten.it/norms/norm/din_562 (DIN 562:2013-05) and https://www.fasteners.eu/standards/DIN/562/",
      "checked": "2026-11-14"
    },
    "square_nut_height": {
      "value": 1.8,
      "unit": "mm",
      "rule": "M3 thin square nut height, at most (m max)",
      "kind": "spec",
      "source": "DIN 562 (square thin nuts), as tabulated at https://fasten.it/norms/norm/din_562 (DIN 562:2013-05) and https://www.fasteners.eu/standards/DIN/562/",
      "checked": "2026-11-14"
    },
    "lock_nut_flats": {
      "value": 5.5,
      "unit": "mm",
      "rule": "M3 nylon-insert lock nut width across flats, as DIN 985 gives it (ISO 10511 gives the same)",
      "kind": "spec",
      "source": "DIN 985 (prevailing torque hexagon nuts with a nylon insert, thin; withdrawn in favour of ISO 10511), as tabulated at https://www.fasteners.eu/standards/DIN/985/ and https://fasten.it/norms/norm/din_985; ISO 10511 as tabulated at https://fasten.it/norms/norm/din_en_iso_10511",
      "checked": "2026-11-14"
    },
    "lock_nut_height": {
      "value": 4,
      "unit": "mm",
      "rule": "M3 nylon-insert lock nut height, at most, as DIN 985 gives it (h max): ISO 10511, which replaced it, gives 3.9, so this is the taller of the two",
      "kind": "spec",
      "source": "DIN 985 (prevailing torque hexagon nuts with a nylon insert, thin; withdrawn in favour of ISO 10511), as tabulated at https://www.fasteners.eu/standards/DIN/985/ and https://fasten.it/norms/norm/din_985; ISO 10511 as tabulated at https://fasten.it/norms/norm/din_en_iso_10511",
      "checked": "2026-11-14"
    },
    "washer_bore": {
      "value": 3.2,
      "unit": "mm",
      "rule": "M3 plain washer hole (d1 nominal, its least)",
      "kind": "spec",
      "source": "ISO 7089 (plain washers, normal series, product grade A), as tabulated at https://www.fasteners.eu/standards/ISO/7089/ and https://fasten.it/norms/norm/din_en_iso_7089",
      "checked": "2026-11-14"
    },
    "washer_diameter": {
      "value": 7,
      "unit": "mm",
      "rule": "M3 plain washer outside diameter (d2 nominal, its most)",
      "kind": "spec",
      "source": "ISO 7089 (plain washers, normal series, product grade A), as tabulated at https://www.fasteners.eu/standards/ISO/7089/ and https://fasten.it/norms/norm/din_en_iso_7089",
      "checked": "2026-11-14"
    },
    "washer_thickness": {
      "value": 0.5,
      "unit": "mm",
      "rule": "M3 plain washer thickness (h nominal)",
      "kind": "spec",
      "source": "ISO 7089 (plain washers, normal series, product grade A), as tabulated at https://www.fasteners.eu/standards/ISO/7089/ and https://fasten.it/norms/norm/din_en_iso_7089",
      "checked": "2026-11-14"
    },
    "set_screw_key": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Hex key for an M3 socket set screw (s nominal)",
      "kind": "spec",
      "source": "ISO 4026 (hexagon socket set screws with flat point), as tabulated at https://www.fasteners.eu/standards/ISO/4026/ and https://fasten.it/norms/norm/din_en_iso_4026 (DIN EN ISO 4026:2004-05)",
      "checked": "2026-11-14"
    },
    "set_screw_point": {
      "value": 2,
      "unit": "mm",
      "rule": "M3 flat point set screw: the diameter of its end, at most (dp max)",
      "kind": "spec",
      "source": "ISO 4026 (hexagon socket set screws with flat point), as tabulated at https://www.fasteners.eu/standards/ISO/4026/ and https://fasten.it/norms/norm/din_en_iso_4026 (DIN EN ISO 4026:2004-05)",
      "checked": "2026-11-14"
    },
    "lengths": {
      "value": [
        5,
        6,
        8,
        10,
        12,
        16,
        20,
        25,
        30
      ],
      "unit": "mm",
      "rule": "The lengths an M3 socket head cap screw is sold in, from under the head. Longer ones are made but lie outside the standard's range for this thread, and the 18 and 75 mm some catalogues list are not ISO lengths",
      "kind": "spec",
      "source": "ISO 4762 nominal lengths, as tabulated at https://www.fasteners.eu/standards/ISO/4762/, within the range listed as commercial for this thread at https://fasten.it/norms/norm/din_en_iso_4762",
      "checked": "2026-11-14"
    },
    "property_class": {
      "value": 8.8,
      "unit": "",
      "rule": "The steel property class the strength figure is for: 8.8, the lowest of the classes ISO 4762 screws are made in (8.8, 10.9, 12.9). A 10.9 screw's proof stress is 830 MPa and a 12.9 screw's 970",
      "kind": "spec",
      "source": "ISO 898-1 (mechanical properties of steel fasteners), as tabulated by Bossard (01-2025) at https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/screws-property-class-04-to-12/ and, as JIS B 1051, at https://www.mikipulley.co.jp/en/resources/standards-steel-bolts-screws; proof loads at https://www.engineeringtoolbox.com/metric-bolts-minimum-ultimate-tensile-proof-loads-d_2026.html; the classes ISO 4762 screws are made in as reproduced at https://www.boltport.com.ferrobend.com/standards/IS-2269",
      "checked": "2026-11-14"
    },
    "proof_stress": {
      "value": 580,
      "unit": "MPa",
      "rule": "Stress under proof load of a class 8.8 steel screw up to M16 (Sp): what an M3 screw holds with no permanent set. Its tensile strength is 800 MPa",
      "kind": "spec",
      "source": "ISO 898-1 (mechanical properties of steel fasteners), as tabulated by Bossard (01-2025) at https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/screws-property-class-04-to-12/ and, as JIS B 1051, at https://www.mikipulley.co.jp/en/resources/standards-steel-bolts-screws; proof loads at https://www.engineeringtoolbox.com/metric-bolts-minimum-ultimate-tensile-proof-loads-d_2026.html; the classes ISO 4762 screws are made in as reproduced at https://www.boltport.com.ferrobend.com/standards/IS-2269",
      "checked": "2026-11-14"
    },
    "stainless_class": {
      "value": "A2-70",
      "rule": "The stainless grade and class the second strength figure is for: A2-70, austenitic steel, cold worked, the class ISO 4762 names for stainless screws up to M20",
      "kind": "spec",
      "source": "ISO 3506-1 (mechanical properties of stainless steel fasteners), as tabulated by Bossard (01-2025) at https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/stainless-steel-fasteners/: the one page read for the figure; the class from ISO 4762:1989 table 2, https://cdn.standards.iteh.ai/samples/10750/9750e048db9946af8360e67adb8cf0f9/ISO-4762-1989.pdf",
      "checked": "2026-11-14"
    },
    "stainless_proof_stress": {
      "value": 450,
      "unit": "MPa",
      "rule": "0.2 % proof stress of an A2-70 stainless screw (Rp0.2), at least. Its tensile strength is 700 MPa at least",
      "kind": "spec",
      "source": "ISO 3506-1 (mechanical properties of stainless steel fasteners), as tabulated by Bossard (01-2025) at https://www.bossard.com/ie-en/knowledge-hub/resources/technical-information/stainless-steel-fasteners/: the one page read for the figure; the class from ISO 4762:1989 table 2, https://cdn.standards.iteh.ai/samples/10750/9750e048db9946af8360e67adb8cf0f9/ISO-4762-1989.pdf",
      "checked": "2026-11-14"
    },
    "insert_diameter": {
      "value": 4.6,
      "unit": "mm",
      "rule": "CNC Kitchen M3 x 5.7 heat-set insert: its diameter over the knurls (D1)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_length": {
      "value": 5.7,
      "unit": "mm",
      "rule": "CNC Kitchen M3 x 5.7 heat-set insert length (L)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_hole": {
      "value": 4,
      "unit": "mm",
      "rule": "Printed hole for a CNC Kitchen M3 x 5.7 heat-set insert (D2), straight, not tapered. Already sized for printing: no hole compensation. The maker says to test it on your printer, since holes print small",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_depth": {
      "value": 6.7,
      "unit": "mm",
      "rule": "Least depth of a blind hole for a CNC Kitchen M3 x 5.7 insert: its length and 1 mm. A through hole need be no longer than the insert",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_wall": {
      "value": 1.6,
      "unit": "mm",
      "rule": "Least wall of plastic round the hole of a CNC Kitchen M3 x 5.7 insert (W)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "pilot": {
      "value": 2.9,
      "unit": "mm",
      "rule": "Hole to draw for an M3 machine screw to form its own thread in printed PLA, the hole upright on the bed: Bambu Lab's figure for its own printers, as drawn, no hole compensation. Lying on its side the same hole is drawn 2.72. A starting figure: a printer's measured one comes first (x1c.pilot_m3)",
      "kind": "community",
      "source": "Bambu Lab (MakerWorld official account), How to design screw holes for 3D printing, https://forum.bambulab.com/t/how-to-design-screw-holes-for-3d-printing/217352",
      "checked": "2026-11-14"
    },
    "pilot_depth": {
      "value": 5,
      "unit": "mm",
      "rule": "Length of thread an M3 machine screw should engage in printed plastic, as Bambu Lab gives it",
      "kind": "community",
      "source": "Bambu Lab (MakerWorld official account), How to design screw holes for 3D printing, https://forum.bambulab.com/t/how-to-design-screw-holes-for-3d-printing/217352",
      "checked": "2026-11-14"
    }
  }
};
