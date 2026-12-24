// Made from usb-a.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change usb-a.json, not this file, and run the script again.
export default {
  "_doc": "USB Standard-A (the full-size flat plug): a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). Community until measured: the figures are those widely quoted from the USB 2.0 documents, the overmould the largest they allow, and the socket's outside one common through-hole socket's. kind as in x1c.json.",
  "name": "usb-a",
  "rules": {
    "plug_width": {
      "value": 12,
      "unit": "mm",
      "rule": "The plug's metal shell, across its width",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing the USB-IF CCWG A Plug Form Factor Guideline 1.0: 12 mm wide and 4.5 mm thick",
      "checked": "2026-12-18"
    },
    "plug_height": {
      "value": 4.5,
      "unit": "mm",
      "rule": "The plug's metal shell, its thickness",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing the USB-IF CCWG A Plug Form Factor Guideline 1.0",
      "checked": "2026-12-18"
    },
    "plug_length": {
      "value": 12,
      "unit": "mm",
      "rule": "The plug's metal shell from its tip to the overmould. Measure your cable",
      "kind": "estimate",
      "source": "A typical Standard-A plug, about as long as it is wide. Measure one",
      "checked": "2026-12-18"
    },
    "overmould_width": {
      "value": 16,
      "unit": "mm",
      "rule": "The plug's overmould (the moulded grip round the plug), its widest allowed",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing USB 2.0 Engineering Change Notice 1: the overmould boot at most 16 by 8 mm for the Standard-A plug",
      "checked": "2026-12-18"
    },
    "overmould_height": {
      "value": 8,
      "unit": "mm",
      "rule": "The plug's overmould, its tallest allowed",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), citing USB 2.0 Engineering Change Notice 1",
      "checked": "2026-12-18"
    },
    "overmould_length": {
      "value": 25,
      "unit": "mm",
      "rule": "How far the overmould runs back from the plug before the cable: only how far a reference plug reaches out of a case. Measure your cable",
      "kind": "estimate",
      "source": "A typical straight Standard-A plug's grip. Measure one",
      "checked": "2026-12-18"
    },
    "opening_width": {
      "value": 12.5,
      "unit": "mm",
      "rule": "The socket's mouth inside, across: the plug's 12 mm and its play",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, from the USB 2.0 Specification's Standard-A receptacle: opening 12.5 by 5.12 mm. Not read in the specification itself",
      "checked": "2026-12-18"
    },
    "opening_height": {
      "value": 5.12,
      "unit": "mm",
      "rule": "The socket's mouth inside, its height",
      "kind": "community",
      "source": "Wikipedia, 'USB hardware' (https://en.wikipedia.org/wiki/USB_hardware), its table of connector sizes, from the USB 2.0 Specification's Standard-A receptacle. Not read in the specification itself",
      "checked": "2026-12-18"
    },
    "receptacle_width": {
      "value": 13.1,
      "unit": "mm",
      "rule": "A through-hole socket's metal shell outside, across: what a case's wall must clear round the socket itself. It varies from maker to maker",
      "kind": "estimate",
      "source": "A common horizontal through-hole Standard-A socket, about 13.1 mm across. Measure the socket on your board",
      "checked": "2026-12-18"
    },
    "receptacle_height": {
      "value": 5.7,
      "unit": "mm",
      "rule": "The same socket's shell outside, its height",
      "kind": "estimate",
      "source": "A common horizontal through-hole Standard-A socket, about 5.7 mm tall. Measure the socket on your board",
      "checked": "2026-12-18"
    }
  }
};
