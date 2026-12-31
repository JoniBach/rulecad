# Changelog: @rulecad/pcb

What changed in each release, for someone upgrading a workspace. A **drilled size** here is a dimension the fab
makes (a hole's diameter in the drill file). Each release says whether any drilled or printed size moved, and why.

## 0.17.0: the autorouter joins a contact that has another behind it; an edge connector's courtyard may reach past the board's edge; one KiCad footprint reads as it does on a whole board; a part's courtyard and its 3D model are where its pads are; solder paste has the shape of its pad, and bare contacts from KiCad are read

### Fixed

- **A part is no longer failed for its courtyard alone passing the board's edge (#1164).** An edge connector's courtyard
  is the room for its socket, and reaches past the edge. `pcb.drc` took it for the connector itself, so a board with one
  always failed. A part is now judged by its pads, its holes and its body. One whose pads or holes pass the edge still
  fails, and the finding now says how far they pass, not how far the courtyard does.

Upgrading: read the new info finding `pcb.drc.body` on your boards. It names each part that failed for its courtyard and
no longer does, with how far it passes the edge. If you gave a part a `courtyard` as the size of its body, give it as
`body` too, to have it fail again. A standard footprint (`part('J1', 'pinrow4', ...)`) has a courtyard of its own and no
body, so the same goes for it. The switches, the Pico and the XIAO need nothing: they fail as they did.

- **`fromKicad` gives a footprint the pads and holes that `fromKicadPcb` and `clone` give it on a board.** Both now go
  through the same code (#1124). A footprint read on its own came out wrong, without a word, in these ways:
  - A surface pad whose copper KiCad sets off its place (`(drill (offset x y))`) was laid at the place, not at the
    copper.
  - An unplated slot was a round hole as wide as the slot's first size, so a longer peg did not go in. It is now a round
    hole as wide as the slot is long, with the slot's own sizes in `slot`, as on a board.
  - A round surface pad was made square, and an oval or rounded one had square corners, unless it was turned by other
    than a quarter turn.
  - KiCad's own corner radius (`roundrect_rratio`) was not read where KiCad writes it, after the pad's layers. A quarter
    of the shorter side was taken.
  - A footprint cut out of a board's file kept the turn it had there in each pad, and one on the back was mirrored. One
    cut from the back now comes out turned half a turn from the library's, as `fromKicadPcb` gives it.
- `clone` keeps the corners of a rounded or oval surface pad, and a round one round, where the pad or its part is turned
  by other than a quarter turn. They were drawn with square corners. An oval surface pad as wide as it is long is round
  too.

Upgrading: a footprint kept in a rule set stays as it was read. If one came from `fromKicad` and has surface pads,
rounded pads or an unplated slot, or was cut out of a board's file, whatever its pads, read its file again, and compare
the board with the maker's drawing before you order it. A board from `clone` with pads or parts at 45° and the like can
have rounder pads: build it again.

- **A KiCad footprint's courtyard is drawn where the footprint has it (#1168).** `fromKicad` read its size and not its
  middle, so it was drawn round the part's origin. Most connectors have their first pin there: KiCad's
  `BUS_PCIexpress_x1` had its courtyard 9.5 mm to one side. Two parts that would collide could pass, and two clear of
  each other could fail. The courtyard now has its middle too, `{ w, h, x, y }`, turned and mirrored with the part. How
  far it passes the board's edge (`pcb.drc.body`) is right with it.
- **An arc in a courtyard is read**, as its lines, rectangles and polygons are. A battery holder's, drawn half in arcs,
  came out up to 28 mm short. A footprint written on one line has its courtyard read; it was lost without a word. A
  courtyard drawn as one circle still isn't read, and is `null`. One with a corner that has no place is refused
  (`pcb.file`), as a pad is.
- **KiCad's files have a turned part's courtyard where it is.** On a part turned a quarter it was written with its sides
  swapped, and KiCad's own check judged it there.
- **The 3D model of a part on the back of a board is where its pads are (#1169).** It was half a turn round from
  them, so a case that cleared the drawn part could hit the real one. A board cloned from KiCad had its models right,
  and has them as before.

Upgrading: a board that passed can now fail, where a courtyard's true place overlaps another part's. Read a footprint
again with `fromKicad`, or run `cad clone` again, to get the middle: data kept in a rule set has none, and is drawn as
before. After running `cad clone` again, return `clone: { circuit, arranged }` from the design, or overlaps the source
has will fail. If you turned a back part's model by hand to put it on its pads, take that turn out.

- **Solder paste has the shape of its pad and lies on it (#1150).** Each opening was a rectangle, 90% of the pad's size,
  whatever the pad's shape. On a round, oval or rounded pad its corners passed the copper, so paste was laid on the
  board beside the pad, where it can make solder balls or join two pads. A round pad now gets round paste, an oval one
  an oval, and a rounded one a rounded outline, turned with the pad. The opening is still 90% of the pad each way. An
  L, a U or another outline that turns back on itself keeps its paste inside its copper too.
- **A KiCad board with bare contacts can be drawn (#1149).** KiCad's `connect` pads are copper that takes no solder
  paste: an edge connector's contacts, and the bare land round a mounting hole. A board with one was read and cloned,
  and `render` then refused it, asking for a hole. Each is now copper with a mask opening and no paste, on its own side
  of the board, in the fab files and in KiCad's.

Upgrading: compare the paste layer of a board with round, oval or rounded surface pads with the one you ordered. Order
a new stencil only if the old one gave trouble. Rectangular pads, and pads turned by other than a quarter turn, have
the paste they had, and so do pads of any other outline seen whole from their middle. A board whose fab files KiCad
plots (one with slots, or with rounded plated pads beside a plane) has KiCad's paste, the pad's own shape at full size,
and none of it moves. No copper or mask opening moves on any board.

- **The autorouter joins either contact of an edge connector (#1157).** Most edge connectors have a contact on each side
  of the board at one place. The end of a track there was taken to be on the smaller of the two, whatever side the track
  was on and whatever net. The other was then counted as left without a track, and `render` refused the board
  (`pcb.unrouted`). A track's end is now found by its own net and by the side of the board it is on.
- A track that comes in on the other side of the board from its pad now changes side clear of a longer pad behind it. One
  that changes side in a plated hole does it in its own net's hole, not in one close beside it.

### Added

- **One net can be on a contact and on the one behind it.** They are joined first, by a short track from one, through a
  via, to the other. The via is clear of both contacts. It stands past their ends on the way in from the board's
  edge. Where there is no room there, it stands beside them or between them and the board's edge, where a socket would
  slide over it. This also joins one pin with bare copper on both sides of the board and no hole. Where there is no
  room within 3 mm for the via and its track, `render` refuses the board (`pcb.unrouted`), names the two pads, and says
  what to do.

Upgrading: nothing to do. A board that was refused for this can be built again as it is. The tracks of the example
boards are the same as before.

- **A part can give its body, `body: { w, h }`**, in its options or beside its footprint's data. It is held inside the
  board's edge. `x` and `y` move it off the middle of the part.
- **A new info finding, `pcb.drc.body`.** It names the parts whose courtyard passes the edge and whose body isn't judged,
  and says how far each passes. A part that gives no body still fails where its 3D model, made of boxes, passes the edge.
- On a board with an `outline`, a part's body is not held to the edge, as before. The same finding now names the parts
  whose courtyard or body passes it. They passed without a word.

Upgrading: nothing to do.

- **A cloned board keeps its parts' courtyards**, so a part you move too near another fails. Where two overlap as they
  do on the source, that is said (`pcb.inherited`) and not failed, in KiCad's check too: the same two parts, on the same
  sides, the same way round and of the same sizes. Two parts of one name can't be told apart, so their overlap fails. A
  part's own `courtyard` can give its middle as `x` and `y`, and a `turn` in degrees.

Upgrading: a circuit cloned before has no courtyards in it, and is checked as before. After running `cad clone` again,
return `clone: { circuit, arranged }` from the design, or overlaps the source has will fail.

- A pad of a part can say `paste: false` (copper with no solder paste) and `other_side: true` (on the side of the board
  its part isn't on). Any other value than true or false is refused, naming the pad.

### Printed sizes that moved

- None. These are tracks on circuit boards.

- None. These are checks on circuit boards.

- None. These are pads and holes on circuit boards.

- None of a board. In a design that takes the board's `components` part, the 3D model of a part on the back moves half a
  turn round the part, on to its pads.

- None. This is copper and paste on circuit boards.

### Changed

- `fromKicad` refuses, by name, what it left out before: a named pad or an unplated hole with no place, size or drill,
  or one that is not a number, and a pad of a kind KiCad does not have.
- It also refuses text with a bracket never closed, and text of more than 4 million bracketed lists, as `fromKicadPcb`
  does.

Upgrading: nothing to do for a file that KiCad saved.

- **`fromKicad` gives KiCad's `connect` pads, which it left out.** Each has `paste: false`, and `other_side: true` where
  it is on the other side of the board. We read 5,059 footprints of KiCad's own library. 78 that were read before now
  have more pads: 72 mounting holes gain a bare land on one side or on both, and 6 edge connectors gain their contacts.
  44 more, edge connectors and a card slot, were refused as having no pads, and are now read. The land of a mounting
  hole is one pad with its plated hole, so nothing new has to be joined.
- The KiCad files write a pad with `paste: false` as a `connect` pad, off the paste layer.

Upgrading: a footprint kept in a rule set stays as it was read. If yours is a mounting hole with a bare land, or an edge
connector, read its file again to get its copper. A board cloned before with a `connect` pad in it could not be drawn:
clone it again.

## 0.16.0: every refusal carries a code, the field and the value; earcut 3.3

### Added

- **Every refusal carries a code.** What a function refuses now carries a `code`, the `field` refused
  (`board.parts[0].pads[1].x`) and the value it `got`. The words of a refusal it already made are the same but where a
  line below says otherwise (#1002).
  - `pcb.input`: a value missing, not a number, out of its range or not one of its words.
  - `pcb.fit`: sound values that do not go together, as a pin in two nets.
  - `pcb.name`: a part, a pin, a net, a layer, an option or a standard footprint there is none of.
  - `pcb.file`: text that can't be read as a KiCad board or footprint.
  - `pcb.limit`: a model or a KiCad file larger than the most that is read.
  - `pcb.router`: the autorouter is needed and can't be run.
  - `pcb.unrouted`: connections left with no track.
  - `pcb.fab`: the fab files can't be made as asked.

### Changed

- A wrong value inside a board, a circuit, a board's Circuit JSON, a rule set or the options is refused by its name. It
  stopped with a JavaScript error, or one of a library underneath ("radius must be finite and positive"), or it was
  taken and drawn wrong.
- So these are refused where they were taken: a pad, a hole, a track, a via or a part's outline with a size that is not
  above 0; a place or a size that is not a number; `null` for an option that has a default; and a KiCad file where a
  part, a pad, a track or a via has no place or size, or one that is not a number.
- Four of those were drawn, and need a value now:
  - a track in `traces` with no `width`: give one, for example the board's `track`;
  - a plated pad with no `hole`: give its drill's diameter, or make it a surface pad (`smd: true`, `w`, `h`);
  - an item of `silk` with neither `text` nor `rect`, which drew nothing: take it out;
  - a pad's `hint` that is empty: leave it out.
- `mountHole` refuses a figure in `set` that is not a number above 0. One that is text was passed over for the kit's own.
- What a route function of your own gives back is held to `{ traces: [{ route, source_trace_id, vias }] }`, each point of
  a track with its `route_type`, place, width and layer, and each via with its place and its two sizes.
- `clearLabels` given a step of `null`, and the id of a net or a port that is not a number, are refused. They ran for ever.
- Where the value given is of the wrong kind, the refusal says so first. It could say something further on instead, as
  "no part U1 in the circuit" for a circuit whose list of parts is broken.
- When one of the autorouter's ways of routing can't take a board at all, the next is tried. The build stopped there.

Upgrading: nothing to do where a board's values are numbers. If your code tells one of these errors by its words, use
its `code`.

- Uses `earcut` 3.3, from 3.2. No board's files change.

### Fixed

- `png` and `schematicPng` make the folder of a picture only once the picture is drawn. They left an empty folder when
  the board could not be drawn.
- `fromKicadPcb` reads an unplated slot. Its hole had a size that is not a number, so a board with one could be cloned and
  not drawn. It is now a round hole as wide as the slot is long, with the slot's own sizes in `slot`, and `clone` says so
  in its notes. A rule set cloned before this is still read: clone the board again to get the size of its slots.
- A surface pad whose copper KiCad sets off its place is no longer given a hole of infinite size.
- The round pads of a standard footprint (`bga64`) and the tab of `sot89` have their size. A board with one could be
  checked, and no fab files could be made of it.

### Printed sizes that moved

- None.

## 0.15.1: follows @rulecad/fixings 0.10.0

### Changed

- Takes @rulecad/fixings 0.10.0.

## 0.15.0: a board with its routes kept builds without the router; every export described; homepage on the docs site; a KiCad board read in named steps; thread sets handed to fixings; A mounting hole's unknown thread keeps @rulecad/fixings' refusal code; a part given no schematic place is placed automatically; a written stability policy; a via in a pad is held to the fab's via sizes whatever its shape

### Fixed

- A board whose routes are all kept in the route cache (`RULECAD_ROUTE_CACHE`, or a workspace's `.cache/routes`) now
  builds where the autorouter isn't installed. The router used to be loaded before the cache was read, and a route
  was kept under the version of the router found installed, so a machine without it stopped with "the autorouter
  isn't installed" even when the route was there. The cache is now read first, under the router version pcb names
  (the only one it routes with), and the router is loaded only for a route that isn't kept. A kept route that still
  needs a repair needs the router too, and says so with the install line.
- pcb's documents no longer give `jscad-electronics`, which pcb stopped installing, as a reason for its Node 24
  floor: the floor stays, because `circuit-to-svg` asks for Node 24.

Upgrading: nothing to change. Routes kept by a router installed at the version pcb names are found as before. No
copper, hole or printed size moves.

- Sixteen exports that had a plain comment or none (`views`, `png`, `schematicPng`, `render`, `solids`, `outputs`,
  `fromLayout`, `laneOrder`, `pico`, `picoPin`, `picoGpio`, `do35`, `stripModel`, `padsOnBoard`, `viaHoleGaps`,
  `sourceEdgeGap`) and `codes` say what they are in their JSDoc. Every export now has a sentence of its own on the
  package's new reference page on the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and
  in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- A part made with `mx()`, `pico()`, `hybridSwitch()` or `do35()` and given no place on the schematic was drawn there
  at no position at all: its symbol, its pins and its labels had no x and y, so the schematic's picture and KiCad file
  were wrong. Such a part is now placed automatically, in the rows a clone's parts go in, and so is any part whose
  `sch` gives no `x` and `y` (one that only names its pins, say). A switch or a diode placed this way keeps its wires
  and its nets' names, and a chip placed this way carries each net's name on its pin once.
- A net's name reads the same at every pin on the schematic: a `/` before it, as KiCad writes a net of a sheet, is left
  off at a switch and a diode as it already was at a chip placed automatically. Two chips placed automatically and
  joined by a drawn track that is in no net are now labelled at both ends; before, nothing showed the connection.

Upgrading: nothing to change. A part whose `sch` gives an `x` and a `y` stays where it was; a label that began with a
`/` loses it. Only the schematic is touched: no copper, hole or printed size moves.

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/pcb/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `fromKicadPcb()` is cut into named steps (the outline, each part, its pads, its holes, the nets, the planes), and
  reads every board as before (#886).

Upgrading: nothing to change; no printed size moves and no finding changes.

- @rulecad/fixings now loads its thread sets when asked. `mountHole` cannot wait for a load, so pcb reads every
  thread set fixings knows as it starts, each by its name in fixings' index, and hands them to it: `mountHole('M2',
  ...)` works as it did.

Upgrading: nothing to change. No printed size moves.

- `mountHole` given a thread `@rulecad/fixings` cannot read is refused in the words it always had, now carrying
  fixings' code, field and value (`fixings.name` for a thread it has no rule set for).

Upgrading: nothing to do. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- The board check now holds every via to the fab's smallest via hole and via pad, whatever its shape. A plated hole
  inside a surface pad of its own pin (a chip's thermal via) was compared only when it was a round hole in a round
  pad: a slotted one, or one in a rectangular or oval pad, always passed. Its hole is now read by its narrowest drill
  (a slot's narrow side) and its pad by its smallest copper width (a rectangle's or an oval's smaller side, an
  outline's narrowest way across), and `pcb.via.size` gives those two figures as `hole` and `pad`.
- In a pad drawn as an outline that is not convex (an L, or one with a notch), a slot's copper ring is now measured
  all along the slot, not only at its two ends, so the narrowest place beside the slot's middle is found. A slot whose
  middle crosses a notch in its pad is said to break out of the pad.

Upgrading: a board with an undersized slotted via in a pad, or with a slot whose ring is thin mid-way in an L-shaped
or notched pad, passed `pcb.via.size` or `pcb.ring` before and fails now; that is why this is a minor and not a
patch. Round vias, and holes in round, oval, rectangular and convex pads, are judged as before. Only the check
changes: no copper, hole or printed size moves.

## 0.14.0: Type declarations shipped; The README says where the KiCad tests run; Finding codes listed with their meaning and fix; mount is mountHole, grid is keyGrid and bounds is outlineBox; README examples are run by a test

### Fixed

- `@rulecad/pcb` now ships type declarations (`pcb.d.mts`, one beside each module, and `codes.d.mts`), named in its
  `exports` with a `types` condition. Before, a TypeScript project that imported it was refused ("could not find a
  declaration file") and an editor showed no help.
- `fabFiles`, `kicadFiles`, `pinHeaders` and `clearLabels` now say the options they read (`source`, `clearance`,
  `track`, `edgeExempt`; a header's sizes; a label's `reach`, `area` and the rest) and what they give.

Upgrading: nothing to do in JavaScript. TypeScript users get the types, and may see new errors where their code relied
on the package being untyped. Many board functions still take and give plain objects. No board, file or check changes.

- A test now runs the README's JavaScript examples as written, each copied into a file of its own (#431). The pad
  data `fromKicad` gives, written out to read, is marked not to be run, with that reason beside it; nothing in what
  the README shows has changed.

Upgrading: nothing to change; no printed size moves.

### Changed

- The README says that the files `kicadFiles` writes need KiCad 9 or later, and that pcb's tests of KiCad's
  design-rule check and fab files skip in the ordinary test runs (no KiCad there) and run in a CI job of their own
  with KiCad 10 installed. Documentation only: no code or printed size changes.

- `mount(thread, x, y)` is now `mountHole`: @rulecad/motors' `mount` cuts a motor's mount into a part (#490). Its
  refusals name `mountHole`. In a cad design `v.pcb.mountHole` reads the workspace's thread sets, as `v.pcb.mount` did.
- `grid(rows, cols, pitch)` is now `keyGrid`: @rulecad/fea's `grid` is a grid of cells for an analysis.
- `bounds(points)` is now `outlineBox`: it gives an outline's centre, width and height, where @rulecad/fea/geom's and
  @rulecad/printcheck's `bounds` give the lowest and highest corners (`{ lo, hi }`).

Upgrading: `mount`, `grid` and `bounds` still work for one more release and are the same functions; move to the new names. No
board changes.

### Added

- `@rulecad/pcb/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

## 0.13.2: follows @rulecad/fixings 0.7.0

### Changed

- Takes @rulecad/fixings 0.7.0.

## 0.13.1: a fresh install of pcb exports a board's KiCad files

### Fixed

- In a new workspace, `cad export` of a board wrote the fab zip and then stopped with "Cannot find package 'earcut'",
  writing no KiCad files, and `cad check` skipped KiCad's design-rule check with a warning (`pcb.kicad.failed`). The
  library that writes KiCad's files needs `earcut` (a package that cuts outlines into triangles) but does not name
  it, and since pcb 0.13.0 stopped installing tscircuit nothing else brought it in. pcb now names it among its own
  dependencies, at the range that library was built with (`^3.0.2`): one more small package (about 130 kB) installed
  with pcb.

Upgrading: update pcb (`npm install @rulecad/pcb@latest` in the workspace). Anyone who installed `earcut` by hand to
get round this can leave it or remove it. No board or printed size moves.

## 0.13.0: Shape geometry library 1.7.1; board findings carry codes and values; findings are typed with the kit's one Finding type, its level pass, info, warn or fail; Installing pcb brings 90 packages and 110 MB, not 363 and 850 MB; the autorouter is installed on its own; Silkscreen given without a layer is printed on the top of the board; any layer but top or bottom is refused; pcb split into modules, with one copy of each geometry helper

### Changed

- pcb, and the board checks it uses, now get @flatten-js/core 1.7.1 (was 1.6.14), the library that measures pads,
  tracks and outlines against each other. Its new releases fix how it tells whether a point is inside a shape where a
  shape's edge runs along the line it measures on, or has very short edges: a rounded pad could make it stop with an
  error. Boards come out as before: the 70 boards of pcb's tests give the same findings, their Gerbers are byte for
  byte the same, and the thin-picro module exports as the same board (its recorded fingerprint).

Upgrading: nothing to do. No board or printed size moves.

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

- Installing @rulecad/pcb no longer installs tscircuit. pcb named it only because the Gerber and drill writer it uses,
  `circuit-json-to-gerber`, asks for the whole of tscircuit beside it, although it never loads it. That writer is now
  copied into pcb as it was published (version 0.0.113, its files unchanged, with its MIT licence: `vendor/README.md`
  and THIRD-PARTY.md), and what it imports is in pcb's own dependencies. A fresh install measured in December 2026:
  90 packages, about 110 MB, 12 seconds, every package from npm and none running a script as it installs, against 363
  packages, about 850 MB, a library fetched from GitHub and an image library that builds itself as it installs.
  `npm audit` lists 8 advisories in it, against 24.
- The autorouter (`@tscircuit/capacity-autorouter`) is now an optional add-on, installed on its own: most boards are
  drawn whole by rule, and it brings about 50 packages and 160 MB more, React and a library from GitHub among them. A
  board that leaves connections to it (a keyboard with its Pico under the board, or any board with `autoroute: true`)
  built without it stops with: "this board has connections left for the autorouter to draw, and the autorouter isn't
  installed (it comes separately from @rulecad/pcb): run  npm install @tscircuit/capacity-autorouter@0.0.982  in the
  same folder you installed @rulecad/pcb, and build again". A different version of the autorouter installed in its
  place (npm only warns about one) is refused the same way, with the version found and the same install line: its
  tracks are not the ones pcb's boards were checked with.
- Three packages tscircuit's libraries import without naming them, which tscircuit used to bring, are now named by pcb
  at the versions they had: `@tscircuit/solver-utils` (the design checks and the copper pour), `kicadts` (the KiCad
  files) and `graphics-debug` (the drawings the design checks make when debugging, at 0.0.99 rather than 0.0.95: the
  one function the checks use from it is the same, and 0.0.99 does not install an image library with a build script).
  React is still installed, unused, by way of `graphics-debug`; it is never loaded.

Upgrading: if your boards use the autorouter, run `npm install @tscircuit/capacity-autorouter@0.0.982` beside
@rulecad/pcb once (in a workspace made by `create-rulecad`, in the workspace's folder). Nothing printed or made moves:
every board in pcb's tests and the board paths writes the same Gerbers and drill files, byte for byte but for the time
each file was made, as with the writer installed from npm. The board pictures (`views`) may draw the letters `i` and
`l` of silkscreen text as the Gerbers do, where a fresh install used to give the pictures a newer copy of tscircuit's
lettering than the Gerbers.

- pcb's code is in modules by what each does, where before it was two long files (pcb.mjs, over 4,000 lines, and
  circuit.mjs, nearly 3,000): parts, the keyboard, KiCad footprints and boards, clones, placement, 3D models, board
  shapes, the board checks (their context, the copper checks, the making checks, and the ordered list), the files,
  and under circuit.mjs the routing, repair, planes, kept copper and schematic. pcb.mjs is the entry and gives every
  name it gave before, and no more; circuit.mjs and kicad.mjs give the same names as before too. No module is much
  over 600 lines.
- The geometry the modules had written again and again is written once: the distance from a point to a segment (nine
  copies), whether a point is inside a polygon (three), the gap between two segments, where a row crosses an outline,
  and union-find (seven copies, for joining tracks and pins into nets) now come from geometry.mjs, which takes the
  shared ones from @rulecad/fea/geom, as @rulecad/smooth does. pcb now depends on @rulecad/fea (already installed
  with smooth). The four copies of the repairs' "which design-rule errors are new" helper are one, designErrors.
- `inside(points, x, y)` is fea's even-odd test. It reaches the same answer by working each edge's crossing from its
  other end, so for a point exactly on an edge, or a hair from one, the last digit of that sum can differ and the
  point can read the other way. The same goes for the strips a shaped board's outline gives the router, and the gap
  between a board's edge and a pad. pcb's tests pass unchanged, and the docs' macropad (on its rectangle and on a
  rounded outline), an autorouted board with its repairs and a four-layer board with a plane give the same Circuit
  JSON and the same findings, KiCad's check among them, to the byte.

Upgrading: nothing to do. No board or printed size moves. A cached board is built again once, as the board engine's
code changed.

### Added

- Every finding the board checks give (`checks()`, each of `BOARD_CHECKS`, `sameCircuit` and `placementChecks`) now
  carries a code and values, in the kit's one shape `{ level, text, code, values }`. The code is `pcb.` and what was
  checked (`pcb.drill`, `pcb.ring`, `pcb.outline`, `pcb.circuit.split`, ...), the same whatever the words say; the
  values are the numbers behind it (the narrowest track, the thinnest ring, how far a part is from its pin, in mm). The
  README lists every code beside its check. `cad check --json` on a board shows them, so a program can act on a board's
  findings without reading the sentences.

Upgrading: nothing to do. The sentences, the levels and the order of the findings are as they were, and no printed or
drilled size moves; each finding only gains the two fields. A program that matched a finding's words to learn which
check it was can match its code instead.

### Fixed

- A silkscreen label or bar in a board's `silk` list given without a `layer` was passed on with no layer at all. No
  fab file printed it, so the board passed its checks and came back from the fab without the label. It now goes on
  the top silkscreen, as a part does when it names no side.
- A silkscreen entry naming a layer other than `'top'` or `'bottom'` (`'front'`, `'F.SilkS'`) was lost the same way. It
  is now refused before anything is built, with a message naming the entry and its text: "the board's silkscreen 2
  ("HELLO"): its layer is "front", and it must be 'top' or 'bottom' (or left out, for the top)".

Upgrading: a board whose silkscreen names its layer, as the kit's own boards do, makes the same files as before. A
board with silkscreen that named no layer now has those labels on its top silkscreen file, and its pictures show them;
nothing else printed or made moves. A board naming another layer stops with the message above: give it `'top'` or
`'bottom'`. cad builds such boards again rather than reading a kept build, as the board engine has changed.

## 0.12.0: The board checks run as an ordered list of small checks, each of which can be run alone; The README says how large a board install is, and that one library comes from GitHub; A board part with rectangular or oval plated pads gets a real place, never NaN

### Changed

- `checks()` now runs its checks one after another from a list, each a small function that reads one shared,
  read-only account of the board (its pads and holes, the half holes on its edge, what a clone's source has too) and
  returns its findings. What it says is unchanged: every finding of every board in pcb's own tests comes back in the
  same order, with the same level and words (a test holds them all, with KiCad's check left out, as it differs from
  one computer to another).

- The README now says, where boards are introduced, what installing @rulecad/pcb brings: 363 packages and about
  850 MB, nearly all of it tscircuit's libraries and what they install; that `npm audit` lists advisories in that
  tree, whose fixes need newer major versions than those libraries accept so far; and that one of them,
  `@tscircuit/pcb-trace-linter`, is fetched from GitHub rather than npm, so a board install needs to reach GitHub.

Upgrading: nothing in the package's code changes, and nothing printed or made moves.

### Added

- New, for anyone who wants to run or test one check on its own: `BOARD_CHECKS` (the checks, in the order `checks()`
  runs them) and `boardContext(json, values, matrix, source, options)` (the account the checks read; `options.kicadDrc`
  runs another KiCad check in place of KiCad's, so that a test can run without KiCad). These are new public names of
  the package. `BOARD_CHECKS` is frozen, as `checks()` runs it for everything that imports pcb.

Upgrading: nothing to change. No finding, and no printed size, moves.

### Fixed

- A part drawn with a plated hole in a rectangular or oval pad (`rect: { w, h }`) and no round `outer` size had its
  middle and size worked out as not-a-number. The KiCad board then said `(at NaN NaN 0)` for the part and all its
  pads, so KiCad could not open it, and the placement file (pick-and-place) gave the part no position. Such a pad is
  now measured by its rectangle as it is drawn (turned with the pad and with the part), so the part gets a real place.
  A pad that gives `outer` is measured by `outer`, as before.
- A plated pad with neither `outer` nor `rect`, or with an `outer` or a `rect` side that is not a size, is now refused,
  naming the part and the pad, instead of letting NaN into the files. So is a castellated pad (a half hole on the
  board's edge) with a `rect` and no `outer`: tracks join it part-way across its round copper, and without `outer`
  that join had no place.

Upgrading: nothing printed or made moves, and a board whose plated pads all give `outer` comes out exactly as before
(the thin module and the macropad are byte for byte the same). A design that gave a plated pad no copper size, which
used to export NaN, now stops with a message saying which pad to size. Where a pad gives both and its rectangle is
larger than `outer`, the part's box is still measured by `outer`, a little small; measuring the rectangle there would
move the thin module's routed copper, so it waits for the module's next re-route.

## 0.11.0: The ring check measures every plated hole, and a hole with no size fails the drill check

### Fixed

- The check of the copper ring round each plated hole (the annular ring, which the fab needs wide enough to drill
  without breaking out) looked only at round holes in round pads. A slotted hole, and any hole in a rectangular or
  oval pad (every oval, square or off-centre through-hole pad, a cloned board's pads, square pin-1 pads and a USB-C
  socket's slotted legs), was never measured, however thin its ring. Each is now measured where it is thinnest: a slot
  on its narrow side, a hole off its pad's centre on its near side. They are counted with the plated holes in every
  ring finding. A hole set so far off its pad's centre that it breaks out of the copper fails as having no ring, with
  how far it breaks out.
- A hole, via or plated hole with no size given made the drill check's smallest drill NaN ("smallest NaN mm"), which
  passed. It now fails, naming the hole, and the drill check prints its smallest drill rounded as the other lines do.
  Where tscircuit's own design checks cannot read the board (they stop on a hole with no size), that is now a failure
  of its own and the rest of the checks still run, instead of the check stopping with an error.

Upgrading: a board with a thin ring round a slotted hole or a hole in a rectangular pad, which used to pass, now fails
the ring check (or warns, under JLCPCB's recommended 0.25 mm). Widen the pad or narrow the hole. This release is a new
minor version, not a patch, because such a board, which passed before, now fails. No printed size moves.

## 0.10.0: A cloned part turned by any angle keeps its through-hole pads' shape and turn; planesReady loads the copper pour solver ahead of time; A board's repairs after routing are bounded by work, not time

### Fixed

- `clone` (and so `cad clone`): a through-hole pad on a part turned by other than a quarter turn (a connector at 45°)
  was drawn square to the board, as if the part were not turned, and a square one was drawn as a round ring; a hole
  set off its pad's centre stayed where the unturned part had it. The copper sent to the fab stood crooked to its pin's
  slot and to the pads beside it, and could come closer to them than the source board allows. Such a pad is now made
  as the source has it: its oval, rectangular or square copper turned with the part, its slot turned along the same
  angle, a hole off its centre turned with it. The design checks, the fab files (Gerber, drill and KiCad's), the 3D
  view and the clearance checks all read the turned copper.
- KiCad's files for a board: a hole set off its pad's centre, in a pad turned on its part or on a part turned a
  quarter, was put off by the turn between them (KiCad reads the offset in the pad's own frame). It is now written in
  the pad's frame, so KiCad's check and its fab files drill it where the design has it.
- A pad description may give `rect.turn` (degrees, counter-clockwise): the pad turned on its part, its hole and slot
  with it (its `w`, `h`, `offset` and `slot` as they are before the turn).

Upgrading: a cloned board with a through-hole part turned by other than a quarter turn changes copper. Its turned
pads now stand as the source has them, so their size and place on the board move (a square pad is square again, not
a ring); clone it again or rebuild it, and run `cad check`. Boards with no such parts are unchanged, apart from an
off-centre hole on a part turned a quarter, whose KiCad files now drill it in the right place.

- After routing, the connections in a design-rule error are routed again (the repair). Each try used to be given a
  minute of clock time, so on a busy machine or a slow test runner a try stopped sooner and the board came out with
  other tracks: two people checking the same design could get different results. Each try is now held to a count of
  the router's steps (100 000), the same on every machine, so the same board always gets the same repair. A clock
  stops a try only if it runs for half an hour, as a safety stop; the checks then warn ("routing: … cut short by the
  clock") that the board may come out otherwise on another machine.

Upgrading: a board whose repairs used to run out of their minute may now be repaired further, so its tracks can
differ from the last build (no printed size moves). Routes kept in `.cache/routes` from a repair are found again once,
as the cache now names the work a repair was allowed.

### Added

- `planesReady()`: loads tscircuit's copper pour solver, which pours a board's planes, with its geometry (a WASM build
  of Manifold), and keeps it, as the first board with planes would. The solver's loader looks up where its `.wasm`
  file is on an object that inherits from `Object.prototype`, so code in the same process that changed that could make
  it read another file; cad's sandbox now calls `planesReady()` before a board's design runs, so the design finds it
  loaded already (issue #779). Nothing changes in the boards it makes.

## 0.9.0: Pads brought in from KiCad keep their shape at the fab; A slotted hole is checked by its narrow side and drawn as a slot in 3D

### Fixed

- A surface pad turned by other than a quarter turn (brought in by `fromKicad`, or copied by `clone`) now gets a solder
  paste opening: its outline drawn in towards its centre, as a plain pad's opening is. It used to get none, so an
  assembler would not paste it and the part would not be soldered.
- A square through-hole pad (KiCad's `rect` or `roundrect` with equal sides, which often marks pin 1) stays square. It
  used to be made round. A rectangular through-hole pad keeps its square corners too (it used to be drawn with round
  ends), and a `roundrect` one its own corners: pad data now carries them as `rect.corner`.
- `clone` no longer drops a slotted hole in a pad whose copper is as wide as it is long.

Upgrading: footprints already kept in a rule set are unchanged until imported again with `fromKicad`; import them
again to get square pads. A board made by `clone` changes at once, from the circuit already kept: its square pads are
square and its rectangular ones have their own corners, so check its clearances again. The copper of square and
rectangular pads changes on the board and in its fab files (no printed part moves); square-cornered pads need no KiCad
to plot beside a copper plane, so such a board may now be plotted without it. `fromKicad` now refuses a square
through-hole pad turned by other than a quarter turn, as it does any pad that isn't round: turn it in KiCad and turn
the part instead.

- A slotted hole (a long, narrow drilled hole, as a USB-C socket's legs need) is checked against the fab's smallest
  drill by its narrow side. It used to be taken by its size along x, so a slot 4 mm long and 0.1 mm wide lying along x
  passed as a 4 mm hole. A board with such a slot now fails the check, which says how narrow the hole is; KiCad's
  project settings take the board's smallest hole the same way.
- The 3D board cuts a slot as a slot (two half circles joined by a band) of its length and width, and a rectangular
  hole as a rectangle. A slot used to be cut as a round hole as wide as its size along x. Only the 3D view of the board
  changes: no printed size moves, and the fab files are as before.

Upgrading: a board whose slots are narrower than the fab drills now fails; widen the slot's narrow side to the fab's
least (JLCPCB: 0.15 mm, or 0.5 mm for an unplated slot). The 3D board now also turns a slot or rectangular hole by its
`hole_ccw_rotation`, as the edge check already did.

## 0.8.1: follows @rulecad/fixings 0.4.0

### Changed

- Takes @rulecad/fixings 0.4.0.

## 0.8.0: The readers of KiCad's files refuse text over 64 MB, or made to unfold into far more than its size, saying the limit

### Fixed

- `fromKicadPcb`, `fromKicad`, `wrlMesh` and `stepBounds` read whatever text they were given, however long, and parsed
  it into many times its size: a board or a part's model from someone else's repository (what `cad clone` downloads)
  could fill the memory. Each now refuses text of more than 64 MB before it parses any, saying what it is and the
  limit (`the KiCad board is more than 64 MB of text, the most @rulecad/pcb reads`). A large board is a few MB, and so
  are KiCad's largest models.
- Text within 64 MB could still be written to cost far more than its size. A model's face of millions of corners was
  fanned into as many triangles (4 MB of text into most of a gigabyte), and every bracketed list of a board took some
  200 bytes once read, however short: 12 MB of the one or 20 MB of the other filled the memory. `wrlMesh` now refuses
  a model of more than 2 million triangles, or of more than three times as many points in one shape, and
  `fromKicadPcb` a file of more than 4 million bracketed lists (a large board has a few hundred thousand), each saying
  its limit: `the VRML model has more than 2,000,000 triangles, the most @rulecad/pcb reads`. What is within the
  limits is read in less memory than before.
- Text made so that a reader began again from every place in it took time with the square of its size: 256 KB of
  `coordIndex[` took `wrlMesh` ten seconds, 256 KB of `\"` took `fromKicadPcb` a minute and 128 KB of pads with no
  `(layers` took `fromKicad` as long, so a file of the size that is read would have taken days. Each of the four
  readers now takes time in proportion to its text, whatever is in it.
- `fromKicad` on a footprint whose courtyard has hundreds of thousands of corners gave `RangeError: Maximum call
  stack size exceeded`. It is measured.

### Added

- `wrlMesh(text, unit, { triangles })` reads with another limit than 2 million triangles.

For someone upgrading: nothing to change unless you read KiCad text of more than 64 MB, a board of more than 4 million
bracketed lists or a model of more than 2 million triangles, which are now refused. No board, footprint or model
within those limits reads differently, and no printed or fabricated size moves.

## 0.7.1: routes are kept whole, and never written through a link

### Fixed

- A route the autorouter found was written into the route cache (`RULECAD_ROUTE_CACHE`, a workspace's `.cache/routes`
  when cad builds a trusted board) in place: a run stopped part way through left the file cut short, and a file there
  that was a link to a file elsewhere, as a workspace cloned from someone else may carry, had that file overwritten. A
  route is now written to a new file beside its place and then renamed over it: the file is whole or not there, and a
  link in its place is replaced, never written through.

For someone upgrading: nothing to do. No printed size moves.

## 0.7.0: unused names removed and ignored failures explained; a hole that breaks through a round or rounded board's edge fails; KiCad footprints with oval, slotted or turned pads import; back text mirrored; simple mistakes refused; needs Node 24 or later, as two of the libraries it draws with do; on a shaped board, rectangular pads and slotted holes are checked against the edge by their whole shape

### Changed

- Names the code set and never read are gone, and each place that ignores a failure (a route that is tried another
  way, a cache that can't be written) says why in a comment. No printed size moves, and nothing a design or a check
  does changes.

- pcb now states Node 24 or later in its `engines`. It said Node 20.6, while routing needed Node 22 and two of the
  libraries it draws with, `circuit-to-svg` and `jscad-electronics`, state Node 24 only, so npm warned about them
  instead of about pcb. The rest of rulecad needs Node 22.13; pcb is the one package that needs more, and the tests hold
  it to that.
- Routing a board below Node 22 still stops before the router starts, and now says that pcb needs Node 24 or newer.

Upgrading: on Node 22 or 23, npm now warns at install that pcb needs Node 24; boards still build there as before, but
only Node 24 and later are supported. Install Node 24. No printed size moves.

### Fixed

- On a board with an `outline` (`shape.circle`, `shape.rounded`, or any other shape), a hole that broke through the edge used to pass: the check asked only whether each hole's centre was inside the board, so an M3 `mount()` hole with 1.2 mm of it past the rim passed, and the fab would mill a notch where the screw goes. Every hole is now checked as a circle against the edge, on every board shape (a rectangular board's edge is its four sides): its centre inside the board and its whole circle within it. A round plated hole is checked by its copper ring, a hole in an oval pad by its drill.
- The fail names each hole and says how far it breaks out: `the board can't be made as drawn: mounting hole 1 (3.4 mm) breaks through the board's edge by 1.2 mm at (14.5, 0)` (a part's hole reads `J1's hole`, a plated one `J1.pin3's hole`). It used to say only `1 holes break through the board's edge`.
- A round surface pad on a shaped board is checked as a circle against the edge too, not by its centre alone.
- Castellated half holes, and a clone's parts that reach past the edge as its source has them, are left out of the test as before (the clone's parts on a shaped board only, as before).
- On a shaped board a hole that crosses the edge is said once, in that fail, not also as one of the `pads or holes outside the board's outline`; the outline's line then reads `its pads are inside it, but not its holes (above)` (an info) in place of the pass `all N pads and holes inside it`.

Upgrading: a shaped board with a hole that crosses its rim, which passed before, now fails `cad check` (and `checks()`) until the hole is moved in. No printed size moves.

- `fromKicad` then `footprint` (the README's "Parts from KiCad") crashed with `Cannot read properties of undefined (reading '0')` on any through-hole pad whose width and height differ, so USB-C sockets, barrel jacks and slide switches could not be used. Such a pad now renders as KiCad draws it. Its `rect` is `{ w, h, offset, slot }`: `offset` is where the hole is from the copper's centre (a KiCad drill `(offset ...)` is now read, where it used to be ignored), and `slot` is a slotted hole's size, now drilled as a slot. `footprint()` used to drop the slot silently. Footprint data kept from before (`slot` beside `rect`, no `offset`) still reads the same.
- A pad turned by anything but a quarter turn was read as if it were not turned, giving wrong copper with no warning. An SMD pad so turned now comes through turned, as its copper's outline (`points`), with rounded ends for oval and rounded pads. Such a pad gets no solder paste (as a cloned board's outline pads don't), so a board assembled by a fab needs paste added for it by hand. A through-hole pad that isn't round, turned so, is refused by name: turn it in KiCad by a quarter turn.
- A KiCad 5 footprint (`(module ...`) was refused as having "no pads". It is now named as a KiCad 5 file, with what to do: open it in KiCad 6 or later and save it.
- Text on a back layer of the KiCad board (back silkscreen, back fabrication layer) is now always mirrored, so it reads the right way round from below, and `kicadFab` refuses to plot fab files if KiCad's own check still finds back text that isn't mirrored (KiCad counts that only a warning). The back silkscreen texts written today were already mirrored; KiCad's warnings came from the diodes' `+` and `-` marks on the back fabrication layer, which is not plotted.
- Simple mistakes are refused in plain words before anything is built, where they used to crash far away: a board with no size (`render({})` said `reading 'toFixed'`), a place that isn't a number (`Illegal Parameters`; NaN and Infinity are now shown as themselves, where `mount()` said `got null`), `header()` with no pin count (it built an "undefined-pin header"), `shape.rounded` with a corner radius over half the shorter side (it drew an outline crossing itself), and a net taking in both ends of one diode (shorting it).

Upgrading: a board with no `width`/`height` (or `outline`), no `center` (without an outline), a part, pad, hole or track point that isn't a finite number, a `header()` without `pins`, a `shape.rounded` radius over half the shorter side, or a net on both ends of a diode now throws where it used to build. Data from `fromKicad` has `slot` inside `rect` now; read it there. The back fabrication layer of KiCad boards changes (mirrored text); no printed size moves, and the plotted back silkscreen (GBO) is as before.

- On a board with an `outline` (`shape.circle`, `shape.rounded`, or any other shape), a rectangular surface pad, and the copper of a plated hole in a rectangular (oval) or pill-shaped pad, was checked against the edge by its centre alone: a 4 mm square pad whose corner hung 0.5 mm past a round board's rim passed `shaped board: all N pads and holes inside it`, and the fab would cut through its copper. Each pad is now checked by its whole copper: a rectangle by its corners and sides, turned as it is, its rounded corners as rounded; a pill as a slot; a polygon by its corners and sides. One that crosses the edge fails `N pads or holes outside the board's outline`.
- A slotted hole was checked as a circle as wide as the hole's width across the board (its x size), so a slot running towards the edge could pass with its end through it (a 1 × 4 mm slot 0.3 mm past a round board's rim passed), and a slot lying along the edge could fail when it was well inside. A slot is now checked as its true shape, its two end circles and the band between them, turned as it is, on every board shape; the fail names it as a slot: `J1.1's hole (a 1 × 4 mm slot) breaks through the board's edge by 0.3 mm at (0, 13.3)`. A rectangular hole from Circuit JSON made elsewhere is checked by its corners.

Upgrading: a shaped board with a rectangular pad or a slot that crosses its rim, which passed before, now fails `cad check` (and `checks()`) until the part is moved in. A board, of any shape, with a slot lying along its edge that used to fail as a hole through the edge may now pass. No printed size moves.

## 0.6.0: diodes are wired the right way round, with pad 1 as the cathode; routeStore keeps the autorouter's results where its caller says; pcb ships tscircuit's notice for the code it follows

### Fixed

- A net or track joined to a diode's `cathode` now reaches the diode's cathode. The board engine used to name a diode's two ports by the order of its pads, the first one the anode, whatever the pads said they were. On a DO-35 diode (`do35()`) the first pad is the square cathode pad, so every net joined to `D.cathode` went to the round anode pad instead, against the band printed on the board. A pad named `cathode` or `anode` (or `K`, `A`) is now that end; a diode whose pads are only numbered has pad 1 as its cathode, as KiCad and assemblers number a diode's pads.
- A diode's cathode is now its pin 1 in every file the board makes: the KiCad board and schematic, and the placement file. The keyboard's SOD-123 diodes (`keyboard()`) are turned half round on the back so that pad 1, the cathode, is on the row's side. Their copper and the bar printed by each one do not move; the KiCad files and the placement file change (each diode is placed at 180° rather than 0°).
- A diode with other than two pads, or with both pads at the same end, is refused with a message saying how to name them.

### Changed

- A diode's ports are `pin1` (also `cathode`, `neg`, `K`, `1`) and `pin2` (also `anode`, `pos`, `A`, `2`). The names `left` and `right`, which meant the first and second pad, are gone: use `cathode` and `anode`.

### Boards made before this change

- **thin-picro macropads** (`examples/thin-picro`, `macropad:front` and `macropad:rear`), and any other board with `do35()` diodes: every diode was wired backwards. Fitted by the band on the board, no key reads with COL2ROW firmware. To tell: on the old board, the row's track (the one running along to the next diode in the row) goes to the round pad. A board already made works if each diode is fitted with its band at the round pad, the opposite of the band printed on the board, or with firmware set to ROW2COL.
- **Keyboards made with `keyboard()`**, hand-soldered by the printed bar: these were right, and still are. Assembled by a fab from the old placement file, or drawn from the old KiCad files, every diode may be reversed, because those files gave the anode as pad 1. To tell: in the old KiCad board, each diode's pad 1 is on its switch's net. Check an assembled board's diodes: the band (cathode) should be on the side of the row track; if it is on the switch's side, set the firmware to ROW2COL.
- Build the boards again to get new Gerbers, KiCad files and placement files. The macropads' tracks to their diodes move; no printed size moves.

### Added

- `routeStore({ get, put })` sets where the autorouter's results are kept, in place of the `RULECAD_ROUTE_CACHE` folder: `get(key)` gives a route's JSON text or nothing, `put(key, text)` keeps one, each key the 64 hex digits of a SHA-256 of the router's input and version, as the folder's file names are. `routeStore(null)` goes back to the folder. cad uses it to run board designs in its sandbox, which can't write files: the routes found there go back to cad, which writes them.
- Upgrading: nothing to do; without a store the folder is used as before. No printed size changes.

- A note, THIRD-PARTY.md, shipped with the package and linked from a new Licence section in the README: `fixedTraces` in circuit.mjs follows `withFixedTraces` in tscircuit's core, which is under the MIT licence, and the note carries that licence's copyright notice and text, as the licence asks. It also says that `@tscircuit/copper-pour-solver`, one of pcb's dependencies, is published without a licence although its repository is MIT. The code is unchanged: no board, and no printed size, changes.

## 0.5.5: tracks finished for the fab, a route cache, a footprint for MX or Choc switches

### Added

- `hybridSwitch(name, x, y, mx, choc)`: one footprint that takes a Cherry MX or a Kailh Choc v1 switch, soldered.
  Both switches' pins keep their own holes, a pair per pin (pin1: MX's pin 1 and Choc's pin 1; pin2 likewise), joined
  by a track. The centre hole is MX's 4.0 mm (a Choc post fits it); each side's two pegs, 0.42 mm apart, share one
  hole round both (2.12 mm).
- A switch or diode with more than one pad on a pin draws as one symbol in the schematic, as chips already did.
- `finish: true` on a board: once routed, every track leaves its surface-mount pads square to the pad's edge, and
  every acute corner between tracks of a net is filled (`@rulecad/smooth` 0.2's `finishCircuit`), kept tracks too. A
  new check reports any left: it fails a board that asks for finishing, and tells any other board. The kept-routing
  check counts a source's track redrawn to leave its pad square (the same ends) as the source's.
- A route cache: with `RULECAD_ROUTE_CACHE` set to a folder (cad sets its workspace's `.cache/routes`), the autorouter's
  result for an input it has routed before is read back, not searched again: a board changed only after routing
  (its finish, repairs, checks, or the library) builds in seconds, not minutes.
- Checks: a board whose keys are wired straight to GPIO (`matrix.direct`, `{ K1: 'GP20', ... }`) is checked for no
  GPIO used twice, in place of the row and column check.

### Drilled and printed sizes that moved

None: existing footprints are unchanged. A board with `finish: true` gets new copper (square exits, corner fills).

## 0.5.4: a board's mounting holes named by thread (Fixings 3)

### What reads fixings now

- `mount(thread, x, y, { fit, d, keepout, set, sets })` sizes a board's own mounting hole from the thread's rule set
  through `@rulecad/fixings`: `mount('M2', x, y)` is `m2.clearance`, 2.4 mm, the normal clearance hole of ISO 273. The
  fab drills it, so no printer's compensation is added. `{ fit: 'close' }` and `{ fit: 'loose' }` take ISO 273's other
  two holes.
- `{ d }` keeps a hole the board's maker gives (a Raspberry Pi Pico's 2.1 mm), and refuses one no wider than the thread.
- `mount` refuses a non-thread, a whole screw's name, a hole the screw would not pass, an unknown option or fit.
- The keyboard recipe's corner holes (`mount_holes: 1`) are now `mount('M2', ...)`.
- New dependency: `@rulecad/fixings`.

### Drilled and printed sizes that moved

None. The keyboard recipe's corner holes stay 2.4 mm (`m2.clearance`, as before). The thin-picro module in the
repository keeps the Pico's 2.1 mm holes through `{ d: 2.1 }`, so it fits cases made for a Pico; its fab files are
unchanged.

### What a workspace should change

- A board that typed its mounting hole's diameter can name the thread instead: `holes: [mount('M2', 10, 5)]`. Typed
  holes keep working.
- In cad, a case under a board can read the board's holes (`v.pcb.board_holes`), draw an insert's boss under each
  with `v.fixings.insertBoss('M2', ...)`, and the assembly can screw the board down with a `fasten` through the
  board's own holes (`"holes": "pcb.board"`). cad's EXAMPLES, chapter 6, does this end to end.
