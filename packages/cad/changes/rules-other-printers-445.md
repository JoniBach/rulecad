---
title: designs name the printer as printer, cad rules draft printer, and three more printers
bump: minor
---
### Added

- `"uses": ["printer"]` reads the rule set of the printer the project prints on (`project.json`'s `printer`, else
  `cad.config.json`'s) as `printer.<rule>`, and `v.printer` in a design's code. One design now prints on any printer:
  `cad set <project> printer=mk4` and it is drawn and checked with the MK4's figures. It works in objects, assemblies,
  problems, releases, `cad set` and `cad add` (an edit's expressions are checked against the project's printer), and
  `cad measured printer.<rule>=<figure>` (and `--strike <date> printer.<rule>`) writes into the printer's own set and
  ledger rows. `cad measured --table` lists such a rule once, by the printer's own name.
- `cad rules draft printer <name>`: a printer of your own in `rules/<name>.json`, every rule the X1C has, each figure
  the X1C's marked `estimate` with a source that starts DRAFT, so `cad rules check` names each until it is set. A
  name the kit has a set for is refused without `--force`, and `printer` itself is refused as a printer's name.
- The kit's printers now include `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4) and `ender3-v3` (Creality
  Ender-3 V3) (@rulecad/rules), so `cad new <project> --printer mk4` makes a project that checks.
- A guide, "Your printer" (docs/guides/your-printer.md, on the docs site): pick a printer, draft one, print the
  coupons and write back what you measure.

### Changed

- `cad new <project>` objects and `cad new <project>/<assembly> --assembly` write `"uses": ["printer"]` and
  `printer.` expressions (`printer.layer * 50`, `printer.fit`) in place of `x1c`, as do the workspace `npm create
  rulecad` makes (the soap tray, the box, the lid and the lidded box) and the coupons `cad coupons` adds, which are now
  drawn from the printer `cad.config.json` names rather than always the X1C. The tutorial, the worked examples, the
  README and AGENTS.md write `printer.` too.
- A project naming a printer the kit and the workspace have no set for is refused saying the kit's printers and that
  `cad rules draft printer <name>` writes one to edit. `"printer": "printer"` in `project.json` or `cad.config.json` is
  refused: it names no printer.
- A workspace that already has a rule set of its own called `printer` (`rules/printer.json`) keeps reading it for
  `printer.<rule>`, as before, rather than its project's printer. No command now writes a new set by that name
  (`cad rules draft`, `cad clone`, `cad measure --rules` refuse it), since it would stand for every project's printer.
- `cad check` reads the project's printer's own set against its schema where a design names `printer`, as it does any
  set a design names; a machine's task names `printer.<rule>` with the kind of the project's printer's rule.
- `cad coupons` says which set a result is written into, and no longer says the coupons are drawn from the X1C's
  rules on another printer.

Upgrading: a design that names `x1c` reads the X1C as before, whatever its project prints on, and its kept build is
unchanged. A design written as the documents now show (`printer.line`) on a workspace that prints on the X1C draws the
same sizes as before; on another printer, its sizes follow that printer's figures. A new object from `cad new` reads
`printer.layer` and `printer.chamfer`, so a printer set of your own written by hand needs those two (`cad rules draft
printer` writes every rule the X1C has). A script that reads the `uses` of
an assembly `cad new --assembly` made finds `printer` where it found the printer's name. No printed size moves for a
workspace on the X1C.
