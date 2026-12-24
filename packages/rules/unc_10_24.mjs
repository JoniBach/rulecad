// Made from unc_10_24.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change unc_10_24.json, not this file, and run the script again.
export default {
  "_doc": "10-24 UNC: a unified inch thread and what hangs off it, for general inch hardware. Holes (ASME B18.2.8), the socket cap, button and flat countersunk heads (ASME B18.3), nuts, washer, set screw and strength are from the standards as tabulated on the pages each source names; the lock nut and the lengths sold are from distributors' lists and say so. Values are in millimetres, and each rule's text gives the inch figure it was converted from (1 in = 25.4 mm). Its heat-set insert (CNC Kitchen's) is a community figure until measured. Its pilot in plastic is an estimate where no figure is published, to measure before trusting. kind as in x1c.json.",
  "name": "unc_10_24",
  "part": "thread",
  "interface": {
    "screw_clearance": "clearance",
    "screw_head": "head",
    "screw_head_height": "head_height"
  },
  "rules": {
    "thread_form": {
      "value": "unified",
      "rule": "A unified inch thread (60° flanks), coarse series",
      "kind": "spec",
      "source": "ASME B1.1 (unified inch screw threads), as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard and in the thread columns of https://www.fasten.it/norms/norm/asme_b18.3_table_1a",
      "checked": "2026-11-14"
    },
    "thread": {
      "value": "10-24 UNC",
      "rule": "The thread as it is written: 10-24 UNC is a #10 gauge screw (0.19 in across) with 24 threads to the inch",
      "kind": "spec",
      "source": "ASME B1.1 (unified inch screw threads), as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard and in the thread columns of https://www.fasten.it/norms/norm/asme_b18.3_table_1a",
      "checked": "2026-11-14"
    },
    "major_diameter": {
      "value": 4.826,
      "unit": "mm",
      "rule": "10-24 UNC major (nominal) diameter: 0.19 in",
      "kind": "spec",
      "source": "ASME B1.1 (unified inch screw threads), as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard and in the thread columns of https://www.fasten.it/norms/norm/asme_b18.3_table_1a",
      "checked": "2026-11-14"
    },
    "pitch": {
      "value": 1.05833,
      "unit": "mm",
      "rule": "10-24 UNC pitch: 24 threads to the inch, 1/24 in",
      "kind": "spec",
      "source": "ASME B1.1 (unified inch screw threads), as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard and in the thread columns of https://www.fasten.it/norms/norm/asme_b18.3_table_1a",
      "checked": "2026-11-14"
    },
    "pitch_fine": {
      "value": 0.79375,
      "unit": "mm",
      "rule": "The pitch of its fine partner 10-32 UNF: 1/32 in",
      "kind": "spec",
      "source": "ASME B1.1 (unified inch screw threads), as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard and in the thread columns of https://www.fasten.it/norms/norm/asme_b18.3_table_1a",
      "checked": "2026-11-14"
    },
    "tap_drill": {
      "value": 3.7973,
      "unit": "mm",
      "rule": "Drill for tapping 10-24 UNC in metal: a #25 drill, 0.1495 in",
      "kind": "community",
      "source": "Tap drill for the unified thread, as tabulated at https://en.wikipedia.org/wiki/Unified_Thread_Standard (preferred cutting tap drill), the drill's size from https://en.wikipedia.org/wiki/List_of_drill_and_tap_sizes; the thread is ASME B1.1",
      "checked": "2026-11-14"
    },
    "clearance_close": {
      "value": 5.232,
      "unit": "mm",
      "rule": "Clearance hole for a 10-24 UNC screw, close fit: a #5 drill, 0.206 in, the least the hole may be",
      "kind": "spec",
      "source": "ASME B18.2.8 (clearance holes for bolts, screws and studs), as tabulated at https://amesweb.info/screws/Clearance-Hole-Chart.aspx (ASME B18.2.8-1999) and https://tabelic.com/drills-holes/clearance-hole-chart/",
      "checked": "2026-11-14"
    },
    "clearance": {
      "value": 5.613,
      "unit": "mm",
      "rule": "Clearance hole for a 10-24 UNC screw, normal fit: a #2 drill, 0.221 in, the least the hole may be",
      "kind": "spec",
      "source": "ASME B18.2.8 (clearance holes for bolts, screws and studs), as tabulated at https://amesweb.info/screws/Clearance-Hole-Chart.aspx (ASME B18.2.8-1999) and https://tabelic.com/drills-holes/clearance-hole-chart/",
      "checked": "2026-11-14"
    },
    "clearance_loose": {
      "value": 6.045,
      "unit": "mm",
      "rule": "Clearance hole for a 10-24 UNC screw, loose fit: a letter B drill, 0.238 in, the least the hole may be",
      "kind": "spec",
      "source": "ASME B18.2.8 (clearance holes for bolts, screws and studs), as tabulated at https://amesweb.info/screws/Clearance-Hole-Chart.aspx (ASME B18.2.8-1999) and https://tabelic.com/drills-holes/clearance-hole-chart/",
      "checked": "2026-11-14"
    },
    "head": {
      "value": 7.925,
      "unit": "mm",
      "rule": "10-24 UNC socket head cap screw head diameter, at most: 0.312 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 1A, as tabulated at https://www.fasten.it/norms/norm/asme_b18.3_table_1a (ASME B18.3-2003) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/",
      "checked": "2026-11-14"
    },
    "head_height": {
      "value": 4.826,
      "unit": "mm",
      "rule": "10-24 UNC socket head cap screw head height, at most: 0.19 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 1A, as tabulated at https://www.fasten.it/norms/norm/asme_b18.3_table_1a (ASME B18.3-2003) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/",
      "checked": "2026-11-14"
    },
    "head_key": {
      "value": 3.96875,
      "unit": "mm",
      "rule": "Hex key for a 10-24 UNC socket head cap screw: 5/32 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 1A, as tabulated at https://www.fasten.it/norms/norm/asme_b18.3_table_1a (ASME B18.3-2003) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/",
      "checked": "2026-11-14"
    },
    "button_head": {
      "value": 9.169,
      "unit": "mm",
      "rule": "10-24 UNC button head socket screw head diameter, at most: 0.361 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 3, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_3 (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "button_head_height": {
      "value": 2.565,
      "unit": "mm",
      "rule": "10-24 UNC button head socket screw head height, at most: 0.101 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 3, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_3 (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "button_key": {
      "value": 3.175,
      "unit": "mm",
      "rule": "Hex key for a 10-24 UNC button head socket screw: 1/8 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 3, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_3 (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "countersunk_head": {
      "value": 10.439,
      "unit": "mm",
      "rule": "10-24 UNC flat countersunk socket screw head diameter where its cone would meet a sharp edge: 0.411 in (theoretical sharp, at most). A seat this wide takes any head flush. The head as made is at least 0.359 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 2A, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_2a (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "countersunk_head_height": {
      "value": 3.226,
      "unit": "mm",
      "rule": "10-24 UNC flat countersunk socket screw head height: 0.127 in, a reference figure: the depth of the cone from the sharp edge",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 2A, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_2a (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "countersunk_angle": {
      "value": 82,
      "unit": "deg",
      "rule": "10-24 UNC flat countersunk head cone angle, across the whole cone: 82°, where a metric head is 90°",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 2A, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_2a (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "countersunk_key": {
      "value": 3.175,
      "unit": "mm",
      "rule": "Hex key for a 10-24 UNC flat countersunk socket screw: 1/8 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series) table 2A, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.3_table_2a (ASME B18.3-2008) and https://www.aftfasteners.com/socket-cap-screws-dimensions-and-mechanical-properties/ (ASME B18.3-2003)",
      "checked": "2026-11-14"
    },
    "nut_flats": {
      "value": 9.525,
      "unit": "mm",
      "rule": "10-24 UNC hex machine screw nut width across flats: 3/8 in",
      "kind": "spec",
      "source": "ASME B18.2.2 (nuts for general applications) table 1-1, square and hex machine screw nuts, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.2.2_table_1-1 (ASME B18.2.2-2010) and, as ANSI B18.6.3-1991, at https://www.engineersedge.com/hardware/hexagon_machine_screw_nuts_14062.htm",
      "checked": "2026-11-14"
    },
    "nut_height": {
      "value": 3.302,
      "unit": "mm",
      "rule": "10-24 UNC hex machine screw nut thickness, at most: 0.13 in",
      "kind": "spec",
      "source": "ASME B18.2.2 (nuts for general applications) table 1-1, square and hex machine screw nuts, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.2.2_table_1-1 (ASME B18.2.2-2010) and, as ANSI B18.6.3-1991, at https://www.engineersedge.com/hardware/hexagon_machine_screw_nuts_14062.htm",
      "checked": "2026-11-14"
    },
    "square_nut_flats": {
      "value": 9.525,
      "unit": "mm",
      "rule": "10-24 UNC square machine screw nut width across flats: 3/8 in",
      "kind": "spec",
      "source": "ASME B18.2.2 (nuts for general applications) table 1-1, square and hex machine screw nuts, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.2.2_table_1-1 (ASME B18.2.2-2010) and, as ANSI B18.6.3-1991, at https://www.engineersedge.com/hardware/hexagon_machine_screw_nuts_14062.htm",
      "checked": "2026-11-14"
    },
    "square_nut_height": {
      "value": 3.302,
      "unit": "mm",
      "rule": "10-24 UNC square machine screw nut thickness, at most: 0.13 in",
      "kind": "spec",
      "source": "ASME B18.2.2 (nuts for general applications) table 1-1, square and hex machine screw nuts, as tabulated at https://www.fasten.it/en/norms/norm/asme_b18.2.2_table_1-1 (ASME B18.2.2-2010) and, as ANSI B18.6.3-1991, at https://www.engineersedge.com/hardware/hexagon_machine_screw_nuts_14062.htm",
      "checked": "2026-11-14"
    },
    "lock_nut_flats": {
      "value": 9.55,
      "unit": "mm",
      "rule": "10-24 UNC nylon-insert lock nut width across flats: 0.376 in on a distributor's chart, the one page found for this size. Measure yours",
      "kind": "community",
      "source": "A distributor's chart with no standard named: US nylon inserted hex lock nut size chart, Albany County Fasteners, https://www.albanycountyfasteners.com/v/nutchart/us-nylon-inserted-hex-lock-nut-size-chart.pdf",
      "checked": "2026-11-14"
    },
    "lock_nut_height": {
      "value": 6.325,
      "unit": "mm",
      "rule": "10-24 UNC nylon-insert lock nut height over its nylon ring: 0.249 in on a distributor's chart, the one page found for this size. Measure yours",
      "kind": "community",
      "source": "A distributor's chart with no standard named: US nylon inserted hex lock nut size chart, Albany County Fasteners, https://www.albanycountyfasteners.com/v/nutchart/us-nylon-inserted-hex-lock-nut-size-chart.pdf",
      "checked": "2026-11-14"
    },
    "washer_bore": {
      "value": 5.563,
      "unit": "mm",
      "rule": "10-24 UNC plain washer hole: 0.219 in (Type A, the one series made below 1/4 in)",
      "kind": "spec",
      "source": "ASME B18.21.1 (washers, inch series) Type A plain washers, as tabulated at https://amesweb.info/Fasteners/Washers/Type-A-Plain-Washers-Dimensions-Chart.aspx (ASME B18.21.1-2009) and https://www.brightonbest.com/download/pds/SAE%20Flat%20Washers.pdf",
      "checked": "2026-11-14"
    },
    "washer_diameter": {
      "value": 12.7,
      "unit": "mm",
      "rule": "10-24 UNC plain washer outside diameter: 0.5 in (Type A, the one series made below 1/4 in)",
      "kind": "spec",
      "source": "ASME B18.21.1 (washers, inch series) Type A plain washers, as tabulated at https://amesweb.info/Fasteners/Washers/Type-A-Plain-Washers-Dimensions-Chart.aspx (ASME B18.21.1-2009) and https://www.brightonbest.com/download/pds/SAE%20Flat%20Washers.pdf",
      "checked": "2026-11-14"
    },
    "washer_thickness": {
      "value": 1.245,
      "unit": "mm",
      "rule": "10-24 UNC plain washer thickness: 0.049 in (basic)",
      "kind": "spec",
      "source": "ASME B18.21.1 (washers, inch series) Type A plain washers, as tabulated at https://amesweb.info/Fasteners/Washers/Type-A-Plain-Washers-Dimensions-Chart.aspx (ASME B18.21.1-2009) and https://www.brightonbest.com/download/pds/SAE%20Flat%20Washers.pdf",
      "checked": "2026-11-14"
    },
    "set_screw_key": {
      "value": 2.38125,
      "unit": "mm",
      "rule": "Hex key for a 10-24 UNC socket set screw: 3/32 in",
      "kind": "spec",
      "source": "ASME B18.3 (socket cap, shoulder and set screws, inch series), socket set screws, as tabulated at https://aftfasteners.com/socket-set-screws-dimensions-mechanical-properties (ASME B18.3-2003) and https://torqbolt.com/asme-b18-3-hexagon-and-spline-socket-set-screws-dimensions-standards-specifications",
      "checked": "2026-11-14"
    },
    "lengths": {
      "value": [
        6.35,
        9.525,
        12.7,
        15.875,
        19.05,
        22.225,
        25.4,
        31.75,
        38.1,
        44.45,
        50.8,
        57.15,
        63.5,
        69.85,
        76.2,
        88.9,
        101.6,
        114.3,
        127,
        152.4
      ],
      "unit": "mm",
      "rule": "The lengths a 10-24 UNC socket head cap screw is sold in, from under the head: 1/4, 3/8, 1/2, 5/8, 3/4, 7/8, 1, 1 1/4, 1 1/2, 1 3/4, 2, 2 1/4, 2 1/2, 2 3/4, 3, 3 1/2, 4, 4 1/2, 5, 6 in. One distributor's stock on the day, so a gap in it is that shop's and other lengths are sold elsewhere",
      "kind": "community",
      "source": "One distributor's catalogue on the day: Nutty.com, alloy steel socket head cap screws, https://www.nutty.com/socket-head-screws/socket-head-cap-screws-uss-coarse-thread/10-24-socket-head-cap-screws/ (both pages of the listing)",
      "checked": "2026-11-14"
    },
    "proof_stress": {
      "value": 965,
      "unit": "MPa",
      "rule": "Proof stress of an alloy steel socket head cap screw up to 1/2 in: 140 ksi (tensile strength 180 ksi at least). Inch socket screws carry no property class number: ASTM A574 has this one grade",
      "kind": "spec",
      "source": "ASTM A574 (alloy steel socket head cap screws), as tabulated at https://torqbolt.com/astm-a574-a574m-alloy-steel-socket-head-cap-screws-specifications-suppliers-manufacturers",
      "checked": "2026-11-14"
    },
    "stainless_class": {
      "value": "18-8 CW",
      "rule": "The stainless figure is for alloy group 1 (18-8: 302, 303, 304, 305), cold worked, condition CW. The pages read do not say which condition stock screws are supplied in",
      "kind": "spec",
      "source": "ASTM F837 (stainless steel socket head cap screws), as tabulated at https://torqbolt.com/astm-f837-f837m-stainless-steel-screws-specifications-suppliers-manufacturers and https://www.boltport.com.ferrobend.com/specifications/astm-f837",
      "checked": "2026-11-14"
    },
    "stainless_proof_stress": {
      "value": 276,
      "unit": "MPa",
      "rule": "Yield strength (0.2 % offset) of an 18-8 stainless socket head cap screw, cold worked: 40 ksi at least (tensile strength 80 ksi at least)",
      "kind": "spec",
      "source": "ASTM F837 (stainless steel socket head cap screws), as tabulated at https://torqbolt.com/astm-f837-f837m-stainless-steel-screws-specifications-suppliers-manufacturers and https://www.boltport.com.ferrobend.com/specifications/astm-f837",
      "checked": "2026-11-14"
    },
    "insert_diameter": {
      "value": 7.1,
      "unit": "mm",
      "rule": "CNC Kitchen #10-24 UNC x 9.5 heat-set insert: its diameter over the knurls (D1) (the maker's sheet is in millimetres)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_length": {
      "value": 9.5,
      "unit": "mm",
      "rule": "CNC Kitchen #10-24 UNC x 9.5 heat-set insert length (L) (the maker's sheet is in millimetres)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_hole": {
      "value": 6.5,
      "unit": "mm",
      "rule": "Printed hole for a CNC Kitchen #10-24 UNC x 9.5 heat-set insert (D2), straight, not tapered. Already sized for printing: no hole compensation. The maker says to test it on your printer, since holes print small",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_depth": {
      "value": 10.5,
      "unit": "mm",
      "rule": "Least depth of a blind hole for a CNC Kitchen #10-24 UNC x 9.5 insert: its length and 1 mm. A through hole need be no longer than the insert",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "insert_wall": {
      "value": 2.6,
      "unit": "mm",
      "rule": "Least wall of plastic round the hole of a CNC Kitchen #10-24 UNC x 9.5 insert (W)",
      "kind": "community",
      "source": "CNC Kitchen, heat-set insert dimensions and design guidelines (the maker's own sheet), https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf, with its guide page https://www.cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey",
      "checked": "2026-11-14"
    },
    "pilot": {
      "value": 4.35,
      "unit": "mm",
      "rule": "Hole to draw for a 10-24 UNC machine screw to form its own thread in printed plastic: 0.171 in. No published figure was found for this size: this is the thread's pitch diameter and 0.2 mm, the margin Bambu Lab's M3 and M4 figures have over theirs, since its guide says the printed hole should come out a little under the pitch diameter. Bambu Lab's guide stops at M4: for a thread this size an insert or a nut is the surer choice. Measure it on your printer before trusting it",
      "kind": "estimate",
      "source": "Worked out from Bambu Lab (MakerWorld official account), How to design screw holes for 3D printing, https://forum.bambulab.com/t/how-to-design-screw-holes-for-3d-printing/217352; pitch diameter by ASME B1.1 (major diameter less 0.6495 of the pitch)",
      "checked": "2026-11-14"
    }
  }
};
