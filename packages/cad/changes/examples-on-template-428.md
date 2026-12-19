---
title: An assembly named like an object is refused by both names; cad rules lists what a design reads; the tutorial and worked examples leave the new workspace's designs as they were
bump: minor
---

### Added

- An assembly and an object of one project under one name (`projects/home/assemblies/box.json` beside
  `projects/home/objects/box.json`) are now refused by both files, with the code `name.clash`: by any command given
  the name (`cad check home/box`, `cad values home/box` and the rest), by `cad new` making either, and by `cad add`,
  `set`, `move` and `remove` editing the assembly. Before, the assembly hid the object without a word, and `cad values
  home/box` answered that it "doesn't work on an assembly". If a workspace of yours has such a pair, rename one of
  them: an object's two files and the `name` in its `.json`, with the items and `uses` that name it, or the
  assembly's file.
- `cad rules <design> --all` lists every rule of the sets the design uses, as `cad rules <design>` did before.

### Changed

- `cad rules <design>` lists the design's own variables and the rules it reads: those its values rest on, those its
  code reads (`v.x1c.layer`), those a hole or seat it drew with `v.fixings` rests on, and the rules those rest on in
  turn. A last line says how many rules of its sets are left out and that `--all` lists them. The soap tray of a new
  workspace now lists its 10 variables and 3 rules, where it listed 35 lines. `--json` still gives every rule, each with `read: true` or `false`.
- EXAMPLES.md chapter 3's box on a hinge is now `hinge-base`, `hinge-lid` and `hinged-box` (and chapter 4 measures
  `hinge-base`): followed in the workspace `npm create rulecad` makes, it wrote its own `lid.json` and `lid.js` over the
  workspace's lid, which broke the lidded box, and added an assembly `box` beside the object `box`. Chapter 1 names its
  second filament with `cad set home filaments.base.slot=1 filaments.legend.slot=2`, where it replaced the project's
  file and lost its material and list of objects. If you followed the chapters before, your `home/lid` may be chapter
  3's: `npm create rulecad` in a new folder gives the workspace's own back.
- TUTORIAL.md says the workspace comes with two designs and shows everything `cad check home/soap-tray` prints. The
  wall hook places its screw with a variable of its own, `screw_x`, where it wrote `v.plate / 2 / 2`, a way round the
  rule that a design's `.js` types no numbers; the hook on its screw reads `hook.screw_x`.

No printed size moves: the hook's hole is where it was, and nothing else changes a design's figures.
