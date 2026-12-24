// Made from slot-nut-6-openbuilds-m5-drop-in.json by scripts/rule-modules.mjs in the rulecad repository: the same figures, as a module that loads
// everywhere a page or a CDN can load one. Change slot-nut-6-openbuilds-m5-drop-in.json, not this file, and run the script again.
export default {
  "_doc": "OpenBuilds' drop-in tee nut for V-Slot, M5: \"6 x 10.3 x 4.4mm\", carbon steel. Put in anywhere along a V-Slot or C-Beam after the frame is built. It is the turned rhomboid other makers call a hammer nut. OpenBuilds gives no hold.",
  "name": "slot-nut-6-openbuilds-m5-drop-in",
  "part": "slot_nut",
  "rules": {
    "slot": {
      "value": "slot-6-openbuilds",
      "rule": "Made for V-Slot and C-Beam (the page: \"add them to any location on a V-Slot or C-Beam Linear Rail\")",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "thread": {
      "value": "M5",
      "rule": "M5 Thread Size, as the page gives it",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "nut_kind": {
      "value": "drop-in",
      "rule": "A drop-in tee nut: put in through the opening and turned",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "length": {
      "value": 6,
      "unit": "mm",
      "rule": "Along the slot: the 6 of \"6 x 10.3 x 4.4mm\"",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "width": {
      "value": 10.3,
      "unit": "mm",
      "rule": "Across the slot: the 10.3 of \"6 x 10.3 x 4.4mm\"",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "height": {
      "value": 3.4,
      "unit": "mm",
      "rule": "The body under the lips: the 4.4 overall less a 1 mm step, the step taken from the same rhomboid nut drawn by Motedis (S6BHASNM5): OpenBuilds gives only the overall height",
      "kind": "estimate",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/; the step from Motedis' drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf",
      "checked": "2026-11-15"
    },
    "tongue_height": {
      "value": 1,
      "unit": "mm",
      "rule": "The step into the opening: taken from the same rhomboid nut drawn by Motedis (S6BHASNM5)",
      "kind": "estimate",
      "source": "Motedis, Hammermutter B Typ Nut 6 M5 (S6BHASNM5), drawing https://www.motedis.com/shop/products_files/Motedis_S6BHASNM5-Drawing.pdf",
      "checked": "2026-11-15"
    },
    "nut_entry": {
      "value": "anywhere",
      "rule": "Post build drop in (the page's words)",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "material": {
      "value": "carbon steel, chrome-plated",
      "rule": "Material as the page names it",
      "kind": "spec",
      "source": "OpenBuilds Part Store, Drop-In Tee Nuts (10 Pack), product specifications, archived at https://web.archive.org/web/20230922050033/https://openbuildspartstore.com/drop-in-tee-nuts-10-pack/",
      "checked": "2026-11-15"
    },
    "hold": {
      "value": 1700,
      "unit": "N",
      "rule": "Rexroth rates its T-nut in a 6 mm slot (M4) at 1700 N. An estimate until it is tested (Frames 2.13): the maker gives no figure for this nut",
      "kind": "estimate",
      "source": "Bosch Rexroth, Basic Mechanic Elements MGE 14.0 (3 842 540 392, 2019-07), page 3-4 to 3-9; the proof stress from the kit's m5 thread set (ISO 898-1)",
      "checked": "2026-11-15"
    }
  }
};
