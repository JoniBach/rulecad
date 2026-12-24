// Made from mill-3axis.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change mill-3axis.json, not this file, and run the script again.
export default {
  "_doc": "Milling on a 3-axis machine, from a machining service's design guide: the tool comes in along one axis, so a part optimised for it has no undercuts from that side (the problem's mill, '+z' for a tool from above). Read with the problem's filter (about the thinnest wall) and cell. kind community: a service's published guidance, not a standard; your shop's own figures beat it.",
  "name": "mill-3axis",
  "rules": {
    "wall_metal": {
      "value": 0.8,
      "unit": "mm",
      "rule": "Thinnest wall recommended in a metal part (0.5 mm is feasible)",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "wall_metal_feasible": {
      "value": 0.5,
      "unit": "mm",
      "rule": "Thinnest wall feasible in a metal part, at a cost",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "wall_plastic": {
      "value": 1.5,
      "unit": "mm",
      "rule": "Thinnest wall recommended in a plastic part (1.0 mm is feasible): plastics warp from residual stress and soften with heat",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "wall_plastic_feasible": {
      "value": 1,
      "unit": "mm",
      "rule": "Thinnest wall feasible in a plastic part, at a cost",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "corner_per_depth": {
      "value": 0.3333,
      "rule": "An inside corner along the tool's axis is round: its radius at least a third of the pocket's depth (a little more lets the tool follow an arc)",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "depth_per_width": {
      "value": 4,
      "unit": ":1",
      "rule": "A pocket at most four times as deep as it is wide, with standard tools",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    },
    "hole_min": {
      "value": 1,
      "unit": "mm",
      "rule": "Smallest hole feasible; a standard drill size is recommended",
      "kind": "community",
      "source": "Protolabs Network (Hubs), How to design parts for CNC machining, https://www.hubs.com/knowledge-base/how-design-parts-cnc-machining/",
      "checked": "2026-11-24"
    }
  }
};
