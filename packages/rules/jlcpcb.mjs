// Made from jlcpcb.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change jlcpcb.json, not this file, and run the script again.
export default {
  "_doc": "JLCPCB's limits for standard two-layer FR-4 boards (1 oz copper). Fab limits, not targets: designs keep a margin over them (a board's own variables). kind as in x1c.json.",
  "name": "jlcpcb",
  "rules": {
    "track_min": {
      "value": 0.1,
      "unit": "mm",
      "rule": "Narrowest track",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "gap_min": {
      "value": 0.1,
      "unit": "mm",
      "rule": "Smallest gap between tracks",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "drill_min": {
      "value": 0.15,
      "unit": "mm",
      "rule": "Smallest drilled hole on a two-layer board",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "npth_min": {
      "value": 0.5,
      "unit": "mm",
      "rule": "Smallest unplated (non-plated through) hole on a 1 to 2 layer board",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "castellated_drill_min": {
      "value": 0.6,
      "unit": "mm",
      "rule": "Smallest castellated (half) hole on a rigid board",
      "kind": "spec",
      "source": "https://jlcpcb.com/blog/142-castellated-pcbs-introduction-and-design-requirements",
      "checked": "2026-10-31"
    },
    "castellated_gap_min": {
      "value": 0.6,
      "unit": "mm",
      "rule": "Castellated holes: edge to edge, at least (JLCPCB also gives 0.5 mm elsewhere: this is the stricter)",
      "kind": "spec",
      "source": "https://jlcpcb.com/blog/142-castellated-pcbs-introduction-and-design-requirements",
      "checked": "2026-10-31"
    },
    "via_hole": {
      "value": 0.15,
      "unit": "mm",
      "rule": "Smallest via hole",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "via_pad": {
      "value": 0.25,
      "unit": "mm",
      "rule": "Smallest via pad diameter",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "annular": {
      "value": 0.25,
      "unit": "mm",
      "rule": "Annular ring of a plated hole (a part's pin), recommended (0.18 mm absolute minimum). Vias have their own: via_annular",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "annular_min": {
      "value": 0.18,
      "unit": "mm",
      "rule": "Annular ring of a plated hole (a part's pin), absolute minimum: less fails; between this and annular is a warning. Vias have their own: via_annular_min",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "via_annular_min": {
      "value": 0.05,
      "unit": "mm",
      "rule": "A via's ring, least: its pad at least 0.1 mm wider than its hole; less fails",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "via_annular": {
      "value": 0.075,
      "unit": "mm",
      "rule": "A via's ring, preferred: its pad 0.15 mm wider than its hole; between via_annular_min and this is a warning",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "via_hole_track": {
      "value": 0.2,
      "unit": "mm",
      "rule": "A via's hole to a track of another net, edge to edge, at least",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "silk_line": {
      "value": 0.15,
      "unit": "mm",
      "rule": "Thinnest silkscreen line",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "silk_text": {
      "value": 1,
      "unit": "mm",
      "rule": "Smallest silkscreen text height",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-11-07"
    },
    "thickness": {
      "value": 1.6,
      "unit": "mm",
      "rule": "Board thickness: the usual choice of 0.4 to 2.0 mm, and what MX switches are made for",
      "kind": "spec",
      "source": "https://jlcpcb.com/capabilities/pcb-capabilities",
      "checked": "2026-10-14"
    },
    "cheap_size": {
      "value": 100,
      "unit": "mm",
      "rule": "Two-layer boards up to 100 × 100 mm get JLCPCB's lowest price; past that it rises steeply",
      "kind": "community",
      "source": "https://hwdocs.hackclub.dev/user-contrib-guides/jlc-cost-optimizing/",
      "checked": "2026-10-14"
    }
  }
};
