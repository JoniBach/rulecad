// Made from micro-usb.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change micro-usb.json, not this file, and run the script again.
export default {
  "_doc": "USB Micro-B (micro-USB): a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). Community until measured: the overmould, the plug and the socket's mouth are the Micro-USB specification's figures as Wikipedia gives them, the overmould the largest allowed. kind as in x1c.json.",
  "name": "micro-usb",
  "rules": {
    "plug_width": {
      "value": 6.85,
      "unit": "mm",
      "rule": "The plug's metal shell across its wide side (its narrow side is chamfered: drawn square here, which is on the safe side). Measure your cable",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, citing the USB-IF Micro-USB Cables and Connectors Specification 1.01: plug 6.85 by 1.8 mm",
      "checked": "2026-12-18"
    },
    "plug_height": {
      "value": 1.8,
      "unit": "mm",
      "rule": "The plug's metal shell, its thickness. Measure your cable",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, citing the USB-IF Micro-USB Cables and Connectors Specification 1.01: plug 6.85 by 1.8 mm",
      "checked": "2026-12-18"
    },
    "plug_length": {
      "value": 6,
      "unit": "mm",
      "rule": "The plug's metal shell from its tip to the overmould (the specification's least is 5.4). Measure your cable",
      "kind": "estimate",
      "source": "A typical Micro-B plug, a little over the least the Micro-USB specification allows (5.4 mm, as Wikipedia's 'USB hardware' gives it). Measure one",
      "checked": "2026-12-18"
    },
    "overmould_width": {
      "value": 10.6,
      "unit": "mm",
      "rule": "The plug's overmould (the moulded grip round the plug), its widest allowed",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing the USB-IF Micro-USB Cables and Connectors Specification 1.01: plug body at most 10.6 by 8.5 mm",
      "checked": "2026-12-18"
    },
    "overmould_height": {
      "value": 8.5,
      "unit": "mm",
      "rule": "The plug's overmould, its tallest allowed",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing the USB-IF Micro-USB Cables and Connectors Specification 1.01",
      "checked": "2026-12-18"
    },
    "overmould_length": {
      "value": 18,
      "unit": "mm",
      "rule": "How far the overmould runs back from the plug before the cable: only how far a reference plug reaches out of a case. Measure your cable",
      "kind": "estimate",
      "source": "A typical straight Micro-B plug's grip. Measure one",
      "checked": "2026-12-18"
    },
    "opening_width": {
      "value": 6.9,
      "unit": "mm",
      "rule": "The socket's mouth inside, across",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, citing the USB-IF Micro-USB Cables and Connectors Specification 1.01: opening 6.9 by 1.85 mm",
      "checked": "2026-12-18"
    },
    "opening_height": {
      "value": 1.85,
      "unit": "mm",
      "rule": "The socket's mouth inside, its height",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, citing the USB-IF Micro-USB Cables and Connectors Specification 1.01: opening 6.9 by 1.85 mm",
      "checked": "2026-12-18"
    },
    "receptacle_width": {
      "value": 7.5,
      "unit": "mm",
      "rule": "A surface-mount socket's metal shell outside, across, without its fixing tabs: what a case's wall must clear round the socket itself",
      "kind": "estimate",
      "source": "A common surface-mount Micro-B socket. Measure the socket on your board",
      "checked": "2026-12-18"
    },
    "receptacle_height": {
      "value": 2.5,
      "unit": "mm",
      "rule": "The same socket's height above the board it is soldered to",
      "kind": "estimate",
      "source": "A common surface-mount Micro-B socket. Measure the socket on your board",
      "checked": "2026-12-18"
    }
  }
};
