// Made from usb-c.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change usb-c.json, not this file, and run the script again.
export default {
  "_doc": "USB Type-C: a cable's plug and the socket it goes into, for sizing a case's port and checking it with @rulecad/shapes' plug(). The plug and the socket's mouth are the USB-IF's own figures; the overmould is the largest the USB-IF allows, so a port that passes it takes any cable made to the rules. The socket's outside varies from maker to maker: measure yours. kind as in x1c.json.",
  "name": "usb-c",
  "rules": {
    "plug_width": {
      "value": 8.25,
      "unit": "mm",
      "rule": "The plug's metal shell, across its width (plus or minus 0.03): a flat oval, its ends fully round",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-1, dimension 6 'Plug width'",
      "checked": "2026-12-18"
    },
    "plug_height": {
      "value": 2.4,
      "unit": "mm",
      "rule": "The plug's metal shell, its thickness (plus or minus 0.03)",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-1, dimension 16 'Plug thickness'",
      "checked": "2026-12-18"
    },
    "plug_length": {
      "value": 6.65,
      "unit": "mm",
      "rule": "The plug's metal shell from its tip to the overmould (plus or minus 0.1)",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-1, dimension 15 'Plug length'",
      "checked": "2026-12-18"
    },
    "overmould_width": {
      "value": 12.35,
      "unit": "mm",
      "rule": "The plug's overmould (the moulded grip round the plug), its widest allowed: a port this wide plus a clearance takes any cable made to the rules",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-1, dimension 1 'Plug overmold/insulator width', 12.35 max",
      "checked": "2026-12-18"
    },
    "overmould_height": {
      "value": 6.5,
      "unit": "mm",
      "rule": "The plug's overmould, its tallest allowed",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-1, dimension 14 'Plug overmold/insulator height', 6.5 max",
      "checked": "2026-12-18"
    },
    "overmould_length": {
      "value": 20,
      "unit": "mm",
      "rule": "How far the overmould runs back from the plug before the cable: only how far a reference plug reaches out of a case. Measure your cable",
      "kind": "estimate",
      "source": "Not set by the USB-IF; a typical straight plug's grip. Measure one",
      "checked": "2026-12-18"
    },
    "opening_width": {
      "value": 8.34,
      "unit": "mm",
      "rule": "The socket's mouth inside, across (plus 0.06, minus 0.02)",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-5, dimension 1 'Receptacle inside opening'",
      "checked": "2026-12-18"
    },
    "opening_height": {
      "value": 2.56,
      "unit": "mm",
      "rule": "The socket's mouth inside, its height (plus or minus 0.04)",
      "kind": "spec",
      "source": "USB-IF, USB Type-C Connectors and Cable Assemblies Compliance Document, revision 1.2 (2017, https://www.usb.org/sites/default/files/USB_Type-C_Compliance_Document_rev_1_2.pdf), drawing in figure B-5, dimension 9 'Receptacle inside thickness'",
      "checked": "2026-12-18"
    },
    "receptacle_width": {
      "value": 8.94,
      "unit": "mm",
      "rule": "A mid-mount socket's metal shell outside, across: what a case's wall must clear round the socket itself. It varies from maker to maker",
      "kind": "community",
      "source": "HRO TYPE-C-31-M-12 socket, as given at https://yksi.ai/learn/usb-c-dimensions/. Measure the socket on your board",
      "checked": "2026-12-18"
    },
    "receptacle_height": {
      "value": 3.26,
      "unit": "mm",
      "rule": "The same socket's height above the board it is soldered to",
      "kind": "community",
      "source": "HRO TYPE-C-31-M-12 socket, as given at https://yksi.ai/learn/usb-c-dimensions/. Measure the socket on your board",
      "checked": "2026-12-18"
    }
  }
};
