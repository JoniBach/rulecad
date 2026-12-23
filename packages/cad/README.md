# @rulecad/cad

The `cad` command: design physical things in [JSCAD](https://github.com/jscad/OpenJSCAD.org) from rules you can trace,
check them for printing and for fit, version them by what fits, share them as links, and export them for the printer
(a 3MF in Bambu Studio's layout with each part on its own filament, which any slicer opens; an STL with `--stl`, or
from the model's link). Every measurement in a design is a variable,
and every variable says which rule it comes from: the printer, a standard (Cherry MX), or something you measured.

![A spool winder: a crank turns the spool four times a turn through a planetary gearbox, in six views](https://raw.githubusercontent.com/JoniBach/rulecad/main/docs/gallery/examples-09-winder.png)

A spool winder made with it, as `cad preview` draws it: a crank through a 4:1 planetary gearbox, every tooth drawn
from rules and checked as it turns. [The worked examples](EXAMPLES.md) build it in chapter 9, and
[the gallery](https://github.com/JoniBach/rulecad/blob/main/docs/guides/gallery.md) shows the rest.

<!-- contents -->
**Contents**

- [Looking into a design, and changing it](#looking-into-a-design-and-changing-it)
  - [Reading a check](#reading-a-check)
  - [What `--json` answers](#what---json-answers)
  - [Projects and assemblies, by command](#projects-and-assemblies-by-command)
- [The workspace](#the-workspace)
  - [Finding a rule set](#finding-a-rule-set)
  - [Your copies of the kit's rule sets](#your-copies-of-the-kits-rule-sets)
  - [What `cad rules check` holds a set to](#what-cad-rules-check-holds-a-set-to)
- [Links](#links)
- [Variables](#variables)
- [Versions](#versions)
  - [Measurements: `cad measured`](#measurements-cad-measured)
- [Parts](#parts)
- [Models from elsewhere](#models-from-elsewhere)
- [Assemblies](#assemblies)
  - [Screwed joints: `fasten`](#screwed-joints-fasten)
  - [Pins, magnets and printed bolts](#pins-magnets-and-printed-bolts)
  - [Joints and poses](#joints-and-poses)
  - [Motors](#motors)
  - [Beams](#beams)
  - [A frame from a size](#a-frame-from-a-size)
  - [The lightest profiles](#the-lightest-profiles)
  - [Building it](#building-it)
- [Optimised parts](#optimised-parts)
  - [Solid parts (3D)](#solid-parts-3d)
  - [Analysis](#analysis)
- [Boards](#boards)
  - [Speed](#speed)
  - [Assemblies: values from other parts](#assemblies-values-from-other-parts)
- [Mechanisms printed flat](#mechanisms-printed-flat)
- [Parts printed in place](#parts-printed-in-place)
- [Checks](#checks)
<!-- /contents -->

```sh
npm create rulecad my-designs        # a workspace with a soap tray to start from; or by hand:
mkdir my-designs && cd my-designs
npm init -y && npm pkg set type=module
npm install @rulecad/cad @jscad/modeling
npx cad new bathroom/soap-tray       # a design to start from: soap-tray.js (the shape) and .json (its variables)
npx cad check bathroom/soap-tray     # raw numbers in the design, then printability
npx cad preview bathroom/soap-tray   # six views as a PNG in .preview/ (needs Chrome or Chromium)
npx cad export bathroom/soap-tray    # a 3MF for your slicer, in exports/
npx cad link bathroom/soap-tray      # a link that opens the model in a browser (nothing is uploaded)
```

**New here?** [The tutorial](TUTORIAL.md) walks from an empty folder to a part of your own, checked against the thing
it fits, in about twenty minutes. This page is the reference. [The worked examples](EXAMPLES.md) go on from there: parts, variants and a release, a lid on a hinge, a model
measured into rules, an optimised arm, a board, and a mechanism printed flat, each tested as written.

```
rules/                     shared facts, one file per set: x1c.json (the printer), mx.json (Cherry MX). A set from
                           @rulecad/rules is copied here the first time a design uses it: yours to keep and correct
                           (cad rules update <set> takes the kit's later corrections; see The workspace)
projects/<project>/
  project.json             name, title, description, default material, printer, objects, filaments (AMS slots)
                           (schemas/project.schema.json; written by cad new <project>, changed by cad set <project>)
  objects/<object>.json    variables (value, unit, rule, source, label, show, interface, tweak), variants, parts
  objects/<object>.js      main(v): the shape, from variables only
  layouts/<name>.json      where the keys go, with each key's own properties (@rulecad/keyboard-layout)
  assemblies/<name>.json   objects placed together: to check a fit, or to print together
  CHANGELOG.md, prints.jsonl   release notes, and what was printed
cad.config.json            the workspace: printer, model page, targets
exports/ .preview/ .versions/ .cache/   generated (ignore them in git); .cache/builds holds built parts
```

```sh
npx cad rules bathroom/soap-tray                 # every variable and rule it reads, with its source
npx cad check bathroom/soap-tray --set width=60   # change variables that have a tweak range
npx cad check bathroom/tray-on-shelf --set tray.width=60   # in an assembly: <item>.<variable>
npx cad variants keyboard/keycap                 # named sets of inputs: keyboard/keycap:legend-f
npx cad compare keyboard/keycap dsa legend-f     # two variants (or releases) side by side
npx cad import-kle layout.json keyboard/mine     # a layout from keyboard-layout-editor.com, into layouts/
npx cad clone <github link to a .kicad_pcb> sea_picro   # a published board's circuit, into rules/, to redraw by rules
npx cad measure cover.3mf --rules cover --source "https://…"   # a model from elsewhere, measured into draft rules
npx cad measure beam.stl --profile profile-2020-mine   # a beam's profile from its maker's model or a DXF of its section
npx cad rules draft profile 2020-mine   # a beam's profile to fill from its maker's spec sheet; then cad rules check and draw
npx cad match legion-go/rail cover.3mf           # how closely a design matches that model, both ways
```

The keyboard examples below come from the project rulecad grew out of: a keycap, a switch plate, a case and their
circuit boards.

## Looking into a design, and changing it

```sh
npx cad values bathroom/soap-tray                # its variables, resolved (names after it pick some; --json)
npx cad why bathroom/soap-tray.wall              # what a value reads, down to the rules and their sources
npx cad set bathroom/soap-tray length=120        # change a variable, keeping the file's layout
npx cad set bathroom/soap-tray --new lip=3 --unit mm --rule "A lip to hold the soap"
npx cad add fit bathroom/tray-on-shelf --a tray.body --b shelf.body --min 0.2 --max 1 --note "Tray on its shelf"
npx cad check bathroom/soap-tray --json          # findings as data: each with a level, a code, its numbers
```

`set` and `add` (`fit`, `joint`, `item`, `loop`, `pose`) refuse an edit that leaves the file broken: its JSON, its
schema, or variables that no longer resolve. Options go before or after the names; a misspelt command or option is
refused by name, and so is an option the command does not take (`cad status home --torque 5`): `cad help` lists the
commands, and `cad help <command>` (or `cad <command> --help`) one command's forms and every option it takes; `--json`
gives the answer as data on every command that answers with data, and is refused on the few that answer only in words
(What `--json` answers, below). `cad agents` writes AGENTS.md, how an AI agent should design in the workspace: a short core.
`cad agents <topic>` writes a topic's note into `agents/` (frames, machines, boards, enclosures, gears, optimise and
more; `cad agents --list` names them), and CLAUDE.md includes each; the first time a design uses a topic whose note a
workspace with AGENTS.md lacks, `cad check` names the command (`agents.topic`, a note).
`cad --version` says which cad this is. Two switches for the tool itself: `CAD_NO_CACHE=1` builds
afresh, and `CAD_TRUST=1` runs designs in the tool's own process (see Sandbox).

### Reading a check

`cad check` prints a line for each finding, each with its mark: `✓` a pass, `·` a note, `!` a warning and `✗` a
failure. It ends with the tally, such as `178 pass, 98 notes, 1 warning, 3 fail` (a level with none is left out), and a check longer than twenty lines
(an assembly's runs to hundreds) says its warnings and failures again just before the tally, together, so none is lost
among the passes. `cad check <design> --fails` prints only the warnings, the failures and the tally; with `--json` it
gives only those findings, and the `tally` still counts them all.

- An overlap between two parts says where it is: the middle of the space they share and that space's size
  (`centred at [7.5, 6, 5] in a space 5 × 8 × 10 mm`). With `--json`, each pair in the finding's `refs.overlaps` has
  its `box` (`{ lo, hi }`, mm) and `centre`, and the finding's own `at` and `box` are the largest overlap's.
- A surface with holes in it (edges with nothing on their other side) fails `cad check` (`print.closed`): a slicer
  would have to guess where the missing faces go. `@rulecad/printcheck` on its own only warns of it.
- A rule set, a design or a kind of hole one or two letters out of one there is gets a did-you-mean, and so does a
  hole whose `depth` is mistyped. Where numbers in a design's code list a polyhedron's faces, the raw-number finding
  says to keep the faces in a `.json` file the design imports, which is read as data.

### What `--json` answers

A command that answers with findings (`cad check`, `cad set`, `cad add`, `cad new`, `cad move`, `cad remove`,
`cad export`, `cad plates`, `cad plot`, `cad beams --jigs`) gives with `--json` one shape, one that answers with data
and no findings (`cad status`, `cad release`, `cad link`, ...) the same shape without `findings`, and a command that
refuses gives the other, published as JSON Schemas beside the input files' (`schemas/check-output.schema.json`, each
finding `schemas/finding.schema.json`):

```json
{ "format": "rulecad.check/1", "command": "check", "subject": "bathroom/soap-tray", "kind": "object", "findings": [] }
{ "format": "rulecad.check/1", "command": "status", "subject": "bathroom", "kind": "project", "projects": [] }
{ "format": "rulecad.check/1", "command": "check", "error": { "code": "design.missing", "message": "no design at …" } }
```

- `format` names the shape and its version. **The version goes up when a key is taken away or renamed, or what a key
  means changes**; a key added leaves it as it is, so a program reads the keys it knows and passes over the rest.
- `command` is the command that answered; `subject` what it is about, as named on the command line; `kind` what sort of
  thing that is: `object`, `board`, `assembly`, `problem` or `project`. An assembly's own kind (`fit`, `mechanism`,
  `plate`) is `assemblyKind`.
- A check's answer (any whose findings hold a pass, a warning or a failure) has `tally`, how many findings there are at
  each level: `{ pass, info, warn, fail }`.
- Each command adds its own keys beside these: an object's check its `title`, `version`, `orientation` and `parts`,
  an edit its `file`, `written` and `changes`, an export its `file`. The keys a check gave before the format came in
  (`object`, `assembly`, `title`, `version`) stay for this release beside `subject` and `kind`; read those instead.
- Each finding is `{ level, text, code, values, refs, at, box }`: `level` is `pass`, `info`, `warn` or `fail`; `at` is
  always a point in mm (`[x, y, z]`, or `[x, y]` on a flat part) or a named place, and the space a finding covers is
  its `box`, `{ lo, hi }`. `code` names what was checked; [the page of finding codes](../../docs/guides/finding-codes.md)
  says what each means and what to do.
- A refusal's `code` is one of the same list's refusals (`design.missing`, `set.range`, `command.usage`, ...), or
  `cad.refused` for one with no code of its own yet: read its `message`. A value outside its variable's range is
  `set.range` whether `cad set` or `cad check --set` met it.

Other commands' `--json` (`cad values`, `cad rules list`, `cad list`, ...) give their own data, said with each.

Which commands take `--json`, and what each gives (`cad help <command>` says the same of one):

| Command | `--json` gives |
|---|---|
| `check`, `new`, `set`, `add`, `move`, `remove`, `export`, `plates`, `plot` | the answer with its findings, above; an edit's `file` (its path in the workspace), `written`, `dryRun` and `changes` |
| `status` | `projects`: each project's `version` and `objects`, each with its `last` release, the `kind` of release its changes need (`first` before one) and the `reasons`, and the designs it does not list (`unlisted`) |
| `release` (and `--dry-run`) | `releases`: each `tag`, `kind`, `from`, `reasons`, a project's `objects`, and whether it was `tagged` and `pushed`; nothing is said as it goes |
| `diff` | `from`, `to` (null: now), `bump` (the release the changes need, null for none) and `reasons` |
| `history` | an object's `releases` (with what was `printed`) and what is `unreleased`; a project's `releases` and `ledger`; an assembly's `ledger` |
| `printed` | the `entry` written and its `file` |
| `link`, `show` | `title`, `version`, `src`, `release` (false for a design with changes since its release), `short`, `size`, and the links (`view`, `stl`, `3mf`, and `markdown`, the one line `--md` prints) where they are short or `--long` or `--md` asks; else the `file` of `.cache/links` they are kept in |
| `preview` | `files`: the pictures it drew (a problem's preview gives what `cad optimise --json` gives) |
| `measure` | the model's `size`, `min`, `max`, `volume`, its `stretches` and `sections` along the axis, the `lines` asked for, and the `drawing` and draft `rules` it wrote; with `--profile`, the `features` and slot `groups` found and the `files` written |
| `match` | `ok`, the `design`'s and the `reference`'s surface (`p95`, `max`, `mean`, `signed`, `level`), the `worst` places, the worst in each eighth `along` the longest axis, and the `pictures` |
| `compare` | the `files` of the picture |
| `measured` | what moved (`entries`, `moved`); `--table`: the `rows` still unmeasured and the `printer`'s rule set by its own name (`x1c`), in the answer's shape; `--export`, `--strike`: their data |
| `trust` | what the workspace `asks` for, and whether it is `trusted` now |
| `agents` | the files `written` |
| `coupons` | the project `made`, its `objects` and the `measure` page |
| `rules draft` | the `file` written, and `figures`, the count read from a sheet |
| `values`, `why`, `rules`, `rules check`, `rules update`, `rules list`, `rules find`, `variants`, `optimise`, `machine`, `order`, `kit`, `list`, `frame`, `beams`, `wires` | their own data, said with each |

`cad import-kle`, `cad clone`, `cad rules draw`, `cad animate` and `cad help` answer in words only (what they wrote, a
drawing or a page to look at, the help text) and refuse `--json` (`option.not-taken`, the refusal itself as data), so
a program that asks for data never reads words with exit 0.

### Projects and assemblies, by command

Every edit to a project's or an assembly's file has a command that makes it and checks it, so neither file need be
written by hand, and a program (or a graphical front end) can drive the same edits:

```sh
npx cad new bench --title "A bench rig" --material PETG --printer x1c       # projects/bench/project.json
npx cad set bench material=PLA "filaments.legend.slot=2"                    # its own fields
npx cad new bench/rig --assembly --title "The rig"                          # an empty assembly that checks
npx cad new bench/box --assembly --frame box --inside 300,300,350 --profile 2020-misumi-hfs5 --join blind
npx cad set bench/box 'frame.supports={"z1.a":"fixed","z2.a":"fixed","z3.a":"fixed","z4.a":"fixed"}'   # bolted down
npx cad add beam bench/rig --id x1 --profile 2020-misumi-hfs5 --from 0,10,10 --to 300,10,10
npx cad add guide bench/box --kind rail rail=rail-mgn12 carriage=MGN12H on=x3.top from=25 length=250 nut=drop-in
npx cad add load bench/box --mass 5 --at x4.top@50%
npx cad set bench/box "frame.join.screw=M5 button" "frame.inside=[300,300,400]" loads.0.mass=8
npx cad move bench/rig x1 --at 0,10,40                                       # a beam by its ends: both move
npx cad remove bench/rig x1 --with-refs                                      # and the joins that name it
```

| Command | What it writes |
|---|---|
| `cad new <project> [--title] [--description] [--material] [--printer]` | `project.json`, PLA unless told; refused if it is there, or the printer has no rule set |
| `cad set <project> field=value …` | A project's title, description, material, printer or `filaments.<name>.slot`; its objects are kept by `cad new <project>/<object>` |
| `cad new <project>/<assembly> --assembly [--title] [--frame <kind> --inside x,y,z --profile <set> --join … --fitting … --feet … --caps …] [field=value …]` | An assembly, empty or a generated frame, expanded and checked before it is written, with the project's printer in its `uses` (`"uses": ["printer"]`), so a range can read the printer's rules (`--max printer.fit`), whichever printer the project names; its project too, where there is none. A kind other than fit is refused (a mechanism is a fit with joints, a plate is written by `cad plates`) |
| `cad add fit\|joint\|item\|beam\|loop\|pose\|fasten\|join\|guide\|load\|wire <project>/<assembly> --option … [field=value …]` | An entry, any field as `field=value` (`motor.model=nema17` nests); every name it gives checked against the assembly's items, a generated frame's beams included, and an item's object against the project's. A pose takes its name as `--name open` or `id=open`, then its joints' values (`hinge=90`) |
| `cad set <project>/<assembly> <address>=<value> …` | A field. An address is an entry's id and a field (`x1.at`, `hinge.max`), an entry by its place (`joins.3.kind`, `fits.0.min`), or a field of the assembly's own (`title`, `frame.join`, `task.speed`); a key with a dot in it goes in brackets and quotes (`frame.supports["z1.a"]`) |
| `cad move <project>/<assembly> <id> --at x,y,z \| --to <address> [--rotate x,y,z]` | An item to a point or an address (a beam placed by its ends moves both ends, as one), or a guide to another face (`--to x4.top`) or along its own (`--at 40`) |
| `cad remove <project>/<assembly> <id \| list.n \| id.field> [--with-refs]` | An entry or a field; refused while other entries name it, listing them, unless `--with-refs` removes them too |
| `cad remove <project>/<object> <variable>` | A variable of an object; refused while anything reads it (another variable, a variant, the shape's `v.<name>`, an item of the project's assemblies that sets it), listing each |

A value is JSON where it is JSON (`8`, `true`, `[300, 300, 400]`, `{"kind": "bracket"}`), a list in brackets
without quotes (`[1515-openbeam, 2020-misumi-hfs5]`), and otherwise text; quote one with brackets or spaces for the
shell. A text standing where an object is asked for is its kind: `"join": "blind"` is `{ "kind": "blind" }`, so
`"frame.join.screw=M5 button"` keeps the blind.

Each command keeps the file's layout, checks the edit against the schema and against what it could break (a
generated frame must still expand; a join's beams, a fit's parts, a fasten's items, a guide's beam, a joint's parent
and child, a pose's joints, a wire's ends and route (its anchors, path joints and runs along a beam's slot), a loop's
anchors, a load's joint and anchor, a placed or mounted item's address, and an item's object and variant must be there, in the entry
changed and in every other entry that had them before), against what the build reads (each number written as an
expression must name rules of a set in the assembly's `uses` or an item's values, as cad check reads it, and keep
within the field's bounds once worked out; and the build's own first steps, which expand the frame, its joins, panels,
mounts, wire runs and guides, must not refuse it), and refuses a bad one by name with nothing written: `--json` gives the refusal as `{ "format", "command", "error": {
"code", "message", "file", "path", "refs" } }`. `--dry-run` does it all and writes nothing. Done, it prints each change
(`set frame.feet: "levelling" → "foot"`) and the checks; `--json` gives `{ "format", "command", "subject", "kind", "file", "written",
"dryRun", "changes": [{ "op", "path", "before", "after" }], "findings" }`, the findings in the kit's one shape (What
`--json` answers, above). A generated
frame's beams are not in the file, so `cad set` and `cad move` refuse them by name (`edit.generated`): change the
frame's own fields, or write it out with `cad frame <ref> --expand` first.

| Refusal | When |
|---|---|
| `project.exists`, `assembly.exists` | `cad new` of one that is there, or a field given to `cad new <project>` or `--material` or `--printer` given to `cad new <project>/<assembly> --assembly` that differs from the project's own (they are the project's: `cad set <project> material=PETG`, as the refusal names). Fields that match it change nothing and pass, so a step can run twice. Where the project is not there, the assembly makes it with them, each checked as `cad new <project>` checks it |
| `project.printer` | A printer with no rule set |
| `project.material` | A material printed fittings cannot be sized from: anything but PLA, PETG or a rule set in `rules/` giving strength, modulus and density. Every frame command reads the project's material as it builds the joins, guides and panels, so one it cannot read would stop them all |
| `edit.kind` | An assembly kind other than `fit` |
| `frame.refused` | A generated frame the generator refuses (a portal with nothing holding its feet, an end-tap join its profile cannot take) |
| `edit.address`, `edit.ambiguous`, `edit.generated` | An address nothing has, an id two lists share, a generated frame's part |
| `edit.object` | An item's object, variant or assembly the project does not have (`no object "bsae" in boardbox (did you mean "base"?)`) |
| `edit.rule` | A number cad check could not read: a name that is no item and no rule set in `uses` (`"abc"`, or `printer.fit` where `uses` leaves out printer), a rule its set does not have (`printer has no rule "lift"`), or a value outside the field's bounds once worked out (a mass of `0 - printer.layer`). Taking a set out of `uses` that an entry reads is refused the same way |
| `edit.build` | What the build's own first steps refuse, as cad check would: a guide's stretch past its beam's end, a join of a kind there is none of. A step that needs a number only the build knows (an item's value) is left to cad check |
| `var.unknown`, `var.referenced` | `cad remove <project>/<object> <variable>` of a variable that is not there, or one something reads (each listed in `refs`) |
| `edit.part`, `edit.incomplete`, `edit.duplicate` | A name that is not in the assembly, an entry missing what it needs, an id already taken. A name the build makes counts as there only where an entry makes it, by its exact pattern: a repeated item's copies (`key-0`, `key-0-3`), a mounted item's mount (`psu-mount`), a panel's clips, hinges, leaves, handle and catch, a levelling foot's pad, a join's fitting (`y1-x1-bracket`), a wire's clips, a guide's parts (`g1-carriage-1`) and joints (`g1-1`, `door-hinge`). So `rail-3` is no name where `rail` is one beam |
| `edit.referenced` | `cad remove` of what other entries name (each listed in `refs`) |
| `edit.renumber` | `cad remove` of a guide while guides after it have no id of their own: they are named g1, g2 .. by place, so they would be renamed |
| `edit.dangling` | An edit that leaves another entry naming what is no longer there: a beam renamed or removed that a join, a load, a wire or a mount names, a frame changed or removed whose beams a join or a guide uses (each listed in `refs`). A name that was already missing before the edit is left to `cad check` |
| `edit.move` | A move its entry cannot take (a beam placed by its ends sent to an address) |
| `schema` | The edit leaves the file outside its schema |

## The workspace

The workspace is `$CAD_WORKSPACE`, else the nearest folder at or above the current one with a `cad.config.json`,
else the current folder:

```json
{ "printer": "x1c", "engine": "manifold", "viewUrl": "https://…/", "targets": { "show": "targets/show.mjs", "shorten": "gist" } }
```

- `printer`: the rule set prints are checked against (bed, overhang, layer, bridge, support_gap); a project.json's
  `printer` wins. Either is a rule set's plain name (letters, digits, `-` and `_`; see Variables).
- `engine`: optional. The boolean engine for every design's `v.ops` whose object names none: `"manifold"` (a new
  workspace's, with `manifold-3d` installed beside the cad command) or `"jscad"` (the default). See Engines.
- `designTimeout` and `designMemory`: optional. How long a design may run in the sandbox, in seconds (3600, an hour, if
  left out), and how much memory its JavaScript may hold, in megabytes (4096). A design past either is stopped with
  `design.time` or `design.memory` (see Sandbox). `CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY` set them for one run.
  A value above the default is used once you have trusted the workspace (`cad trust`), as `"sandbox": false` is;
  until then the default holds, so a workspace cloned from elsewhere can't take the limits away by itself.
- `targets`: optional. `show` puts a model on display: a module of yours, exporting `show({ title, ttl, mesh, card })`
  (lib/targets.mjs describes it): a second display, a slicer. `shorten` stores a link's data for
  short links (`gist`: a secret Gist, through the `gh` command). Leave one out and `cad show` says so, and links stay
  long. `gist`, spelt exactly so, is the kit's own target; any other name is a module of yours, a path inside the
  workspace, and is asked about once (see Trust).
- Designs are ES modules that import JSCAD themselves, so the workspace needs `"type": "module"` and
  `@jscad/modeling`. Circuit boards need `@rulecad/pcb` as well.
- Previews need Chrome or Chromium: `$CAD_CHROME`, else the usual install paths.
  cad shows that Chrome the page from a small server on this computer for the few seconds a picture takes. The
  server answers only to this computer's own names and addresses, so a web page open in your browser can't read the
  part from it.
- Designs are code: run only designs you trust. Links and rule files are data and never run.

### Finding a rule set

`cad rules list` prints every rule set there is, the workspace's own (in `rules/`) and the kit's, by name, one line each:
its name, its part (motor, profile, slot_nut, or none for a printer or a material), what its file says it is, and how
many rules it has of each kind (`27 rules: 23 spec, 1 community, 3 estimate`); a set of the workspace's own, or its copy
of the kit's, says `(yours, in rules/)`. A word keeps the sets with it in their name, part or description, and
`--part` those of one part: `cad rules list nema --part motor` prints `nema14` and `nema17`. `cad rules find <word>` is
the same with the word required. `--json` gives `[{ name, part, what, rules, kinds, own }]`. A word nothing matches, a
part no set has, or a set named in `cad rules check`, `draw` or `update` that does not exist is answered with the name
it most likely meant and at most nine others close to it (`2020-misumi-hfs5`: did you mean `profile-2020-misumi-hfs5`?),
never the whole list. The table of sets in [@rulecad/rules' README](https://www.npmjs.com/package/@rulecad/rules) is written from the same list.

### Your copies of the kit's rule sets

The first time a design uses one of the kit's rule sets (`x1c`, `m3`, `pla`), cad copies it into `rules/` and from
then on reads only that copy: the workspace keeps every figure its designs were built on, and your measurements are
edits to your copy. A later version of the kit may correct a figure or add rules, and the copy keeps what it had until
you take them. `cad rules check` says when:

| Note | What it says | What to do |
|---|---|---|
| `rules.changed` | The kit has a different figure for a rule, checked after your copy's was, and your copy's is not `measured` | `cad rules update <set>` |
| `rules.new` | The kit's set has rules your copy lacks | `cad rules update <set>`, or copy the ones you want by hand |
| `rules.same` | Your copy is the kit's set word for word: nothing in it is yours | Keep it, or delete it: the next design to use the set copies in the kit's as it is then |

`cad rules update <set>` brings `rules/<set>.json` up to the kit's and prints each change: a figure the kit checked
after your copy's was (`13.8 → 14`), the kit's new rules, and the same figure with more said of it (its range, a newer
source). It keeps every figure of kind `measured`, every figure you checked on or after the kit's date (your own
word), and every rule the kit has none of. `--dry-run` prints what it would change and writes nothing; `--json` gives
it as `{ changed: [{ rule, from, to }], added, refreshed, fields, kept: { measured, newer, own } }`. A figure that
changes can move a printed size: check the designs that use the set afterwards. So that a correction of yours is never
taken for an old figure, record it with `"kind": "measured"` (or today's date in `checked`).

### What `cad rules check` holds a set to

`cad rules check [<set> …]` checks the workspace's rule sets and the kit's, and exits 1 when any set fails, so a
script or CI can rely on it. Every rule says what it is (`rule`), how far to trust it (`kind`: measured, spec,
community, default, derived or estimate), where it comes from (`source`, not blank) and the day it was last checked
(`checked`, a real day, `YYYY-MM-DD`, no later than today); a variant (a maker's part number) says the same of the
figures it changes. Units are among `vocabulary.json`'s. A part's set (`"part": "motor"`) uses the vocabulary's names,
and every set is held to sense: a bearing's bore inside its outside, a motor's square pattern of holes inside its
face, a density in g/cm³ (`rules.sense`: 1260 is kg/m³ written as g/cm³, a thousand times out), a Poisson ratio from
0 to 0.5. A set from `cad rules draft` that is still the draft's warns `rules.draft`, naming the figures left, and
fails while every figure it needs is still a placeholder; a set from `cad measure --rules` warns while its figures
keep their placeholder names. `schemas/rules.schema.json` asks the same of `kind`, `source` and `checked`, so an editor
flags them as you type; `cad check` of a design that uses a set without them warns, and `cad rules check` fails it.

## Links

`cad link <project>/<object>` (and `cad show`) prints three links to the model page (`viewUrl`; a public one by default):
view the model in a browser, or download its STL or 3MF as soon as the link opens. The model travels in the link's
fragment, which never reaches the web host, so the public page can open private designs. A link records exactly
which version it holds (`keyboard/keycap@0.1.0`, or `+changes` if it isn't a release). The page is `@rulecad/viewer`: host your
own copy anywhere and name it in `viewUrl`. When a workspace names a page other than the kit's own, `cad link` says
so in one line (on stderr), so that a workspace from elsewhere can't send your links to another site unseen.

- **Circuit boards:** a board's link also carries its fab zip, the same one `cad export` writes (Gerbers, drill files,
  parts list, placement; plotted by KiCad where the board needs it). The page offers it as **Download for JLCPCB**. A
  board whose zip can't be made here (one that needs KiCad, without it) goes without, and `cad link` says why.
- **Rules:** a link carries the model's values and the rules they use (value, source, kind, date checked) for the
  page's Rules panel; estimates are marked there. A rule set with `"private": true` stays out of links, and
  `--no-rules` leaves the list out altogether. Anyone with a link can read what it carries.
- **Short links** (`--short`, and the default for `--md`, once `"shorten": "gist"` is in `cad.config.json`'s
  `targets`): the link's data goes in a secret GitHub Gist (unlisted, but anyone with the link can open it) and the
  link carries only its ID: `…/#s=<id>`. The page fetches it from GitHub's API. The same model reuses its Gist
  (`.cache/links.json`). `npm create rulecad` asks which you want. Without it, links carry the model, and `cad link`
  says when one is too long for chat or email (over 8,000 characters).
- **Boards** travel light: the board drawn from both sides (the page makes the front and back views from its layers)
  and the schematic, with coordinates rounded to what a screen can show.
- **Parts panel:** the page lists parts by kind (keycap ×9), opening to each copy (key-1-1). Each row shows or hides
  its parts and sets their style (solid, wireframe, x-ray, faint); the view has a mode, an explode slider, and
  switches for supports and references. Click a part in the model to select its copy and see its size.
- **Downloads of any parts:** each row has a tick for whether its parts go in a download (all printed parts at first;
  references never). All, None, Shown and Selected set the ticks in one go. Download STL makes one mesh of the
  ticked parts; Download 3MF makes the same Bambu Studio file as `cad export` (an object per printed thing, its parts on
  their AMS slots, which the link carries). The file is named for what was ticked (`staggered-cap-2-4.3mf`). So one
  link covers a whole assembly: `--md` prints a single "View and download" link.
- **Placed shapes:** assemblies send each distinct shape once with where each copy goes, so a 9-key macropad costs
  one keycap, one switch and a plate. `cad show` and the model page both work this way.

## Variables

```json
"slot_arm": { "value": "mx.slot_arm + printer.hole_comp", "unit": "mm", "rule": "Cross slot arm: spec plus hole compensation",
              "label": "Slot arm", "show": true, "interface": true }
```

- `value`: a number, or arithmetic over numbers and names (`+ - * /`, brackets, `min`, `max`, `round`). Rule sets are
  `<namespace>.<rule>`; the object's own variables are bare names. Parsed, never evaluated as code.
- **The printer:** `"uses": ["printer"]` reads the rule set of the printer the project prints on (`project.json`'s
  `printer`, else `cad.config.json`'s) as `printer.<rule>` (`printer.line`, and `v.printer` in code), so one design
  prints on any printer. A design that names a printer's own set (`"uses": ["x1c"]`, `x1c.line`) reads that one, as
  it always has. The kit has `x1c` (Bambu Lab X1C), `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4) and
  `ender3-v3` (Creality Ender-3 V3); only the X1C's holds figures measured on a print, and the others' are the makers'
  published figures (the build volume, the nozzle) or estimates. `cad rules draft printer <name>` writes a set for
  another printer, every figure the X1C's marked as an estimate to set; the guide
  [Your printer](https://jonibach.github.io/rulecad/docs/your-printer/) takes it from there to measured figures.
- **Other objects' numbers:** `"uses": ["macropad/pcb"]` reads another object as a rule set named after it:
  `pcb.board_w` in an expression, `v.pcb.board_w` in code. It gets the object's variables and, from a board, its
  outline (`board_x`, `board_y`, `board_w`, `board_d`) and, in code, where each of its parts is (`v.pcb.board_parts`),
  a shaped board's outline (`board_outline`) and its mounting holes (`v.pcb.board_holes`, each
  `{ x, y, d }`). So a case follows its board: change the board and the case rebuilds around it. `"macropad/pcb@^0.2.0"`
  also checks the version; `"macropad/pcb@0.2.0"` reads that release. `cad rules` shows each borrowed number with the
  object and version it came from; two objects can't read each other.
- `show`: on the rules card `cad show` hands its target (six at most). `interface`: other parts depend on it (versioning will compare these).
- `tweak: { min, max }`: may be changed with `--set`, within the range. Both ends are plain numbers (an expression
  there is refused by name). Variables without one are fixed by their rule. On an assembly,
  `--set <item>.<variable>=<value>` builds that object item at the value (`cad check`, `preview`, `export`, `show`,
  `link`, `animate`, `cad list`, `wires` and `beams`); a name that is not one of the assembly's object items and that
  object's variables is refused by name, never passed over. The commands that make a build from the file as written
  (`kit`, `plates`, `order`, `frame`, `machine`, `plot`, `measured`) refuse `--set`: write the value with `cad set`.
- Inputs that hold names or text, not numbers (the design reads them; expressions can't), all settable with `--set`
  and `cad set`, which keep the text as typed (`legend=007` stays `007`, never the number 7):
  - `choice: ["dsa", "oem"]`: one of a list.
  - `"type": "text"` (with `max`, characters): free text, e.g. a keycap's `legend`.
  - `"type": "anchor"`: one of 9 places on a face, `tl tc tr / ml mc mr / bl bc br`, for placing a legend.
  - `"type": "layout"` with `choice` and `fields`: a layout file the design builds from (or a built-in like `grid`).
    The design gets `v.layouts[name]`: the file, plus `keys` (each key's centre and properties), `width` and `depth`.
    `fields` names the key properties it reads besides place and width, so a release only counts changes to those:
    the plate reads `["u"]`, so changing a legend in the layout isn't a change to the plate.
- `display`: inputs for the on-screen copy only (`cad show`; `mirror`, its first name, still works), e.g. `{ "smooth": 24, "legend": "" }`: fewer segments, no legends, so a big
  assembly fits a display's face limit. They win over everything; checks, exports and links use the real values.
- `variants`: named sets of inputs, `{ "legend-f": { "profile": "oem", "row": "R3", "legend": "F" } }`, built as
  `keyboard/keycap:legend-f` by any command and in assemblies (`"object": "keycap:legend-f"`). Versions are the design
  over time; variants are alternatives side by side. Adding one is minor; changing or removing one is major.
- `v.shapes`: helpers every design gets: `text({ text, height, stroke })` (JSCAD's single-line font, one scale for all
  text so punctuation stays small, each straight stroke thickened to whole print lines, dots drawn round, and ↑ ↓ ← →
  as arrows), `anchor(face, size, at)` (where something goes on a face, by anchor), and `cut(a, b)` (a subtract that
  only touches a's faces near b; JSCAD's own splits every face along b's planes, which can leave slivers far away).
  Its seats for bought parts, `shaftBore`, `bearingSeat`, `plainBearing` and `pulleyBore`, are reported by `cad check`
  as `v.fixings`'s holes are (`seat.drawn`): what each was drawn to, the fit it rests on and that fit's kind (a press
  fit on a shaft is an estimate until it is measured).
- `v.flexures`: compliant mechanisms (`@rulecad/flexures`): `leaf`, `fixedGuided`, `parallelGuide`, `serpentine`,
  `notchHinge`, `bistable`, `livingHinge` as shapes, each with a `<name>Model(shape, { E })` giving its stiffness and the
  strain at a travel, and `printable({ ...shape, travel, material, model }, printer)` for how it prints. Drawn flat:
  bending along y, width up z, so a flexure bends within its layers. Each snap pin drawn with `v.flexures.snapPin` (or
  `v.fixings.snapPin`) is kept with the build and held by `cad check` to the strain a pin named in a fit is held to
  (`pin.strain`, `fixings.snap_pin_brief` of the project's plastic): one whose halves would bend past it fails, naming
  the barb (`lip`) and the slot that would pass.
- `v.motors`: motors (`@rulecad/motors`): `motorModel`, `mount` and `bore` for the holes a part needs round a motor and its shaft, `performance` for its torque and speed. Each takes a motor's model or its name in the catalogue (`v.motors.mountModel('nema17', { plate })`). In an assembly a motor is an item (see Motors).
- `v.fixings`: screws, nuts and inserts (`@rulecad/fixings`), bound to the project: `hole('M3', { kind: 'pilot', at })`
  for a hole sized by what it is for, `counterbore`, `countersink`, `nutPocket`, `nutTrap`, `squareNutSlot` and
  `insertBoss` for seats, `screw`, `nut`, `washer` and `insert` as light reference solids, `thread` for one cut to
  print, and `engagement`, `seating` and `lengthFor` for first sums. Each reads the workspace's own thread set
  (`rules/m3.json`) before the kit's, the project's printer and (for what a thread is in) its material, so a design
  types no diameter and passes none. `cad check` lists what each call drew and the rule it rests on (`hole.drawn`,
  `counterbore.drawn`, ...). In an object that is not printed (`"role": "reference"` or `"board"`: a bought circuit
  board, drilled by its maker), a hole is drawn to its rule's figure as it stands, with no hole compensation. A design
  may also import `@rulecad/fixings` itself: then it reads the kit's sets only.
- `v.frames`: beams and profiles (`@rulecad/frames`): `profileModel` for a profile's figures, slots and faces
  (`v.frames.profileModel('2020-misumi-hfs5').slots['slot-6-misumi'].opening`, to draw a tab that drops into a slot),
  `slotModel`, `beamModel`, `beam` and `outline`. A profile measured into this workspace's `rules/` (`cad measure
  --profile`) is read before the kit's, with its outline. In an assembly a beam is an item (see Beams).
- `v.gears`: gears (`@rulecad/gears`): `spur`, `rack` and `internal` as shapes, from a module and teeth, each with its
  model (`gearModel`, `rackModel`, `internalModel`, given the `width` to carry it) and `printable(model, printer)`.
  Every library that has one takes `printable(model, printer)` and gives findings. Drawn flat: the axis up z,
  the first tooth on +x, the face on the bed. Two gears in an assembly mesh with a joint's `mesh` (see Joints).
- A rule set can also carry `"footprints"` (pad data from @rulecad/pcb's `fromKicad`, with its source), which a
  board's code reads as `v.parts.footprints.usb_c`.
- `cad clone` writes a rule set with a `"circuit"`: a published board's parts, pads, nets, planes and outline, read
  from its `.kicad_pcb` (a file, or a GitHub link: pinned to the commit, with the repository's licence). A board's code
  reads it as `v.sea_picro.circuit` and builds from it with @rulecad/pcb's `clone`. Its rules (`width`, `height`,
  `thickness`, `layers`) are `kind: derived`, with the source and its licence. A reciprocal licence (CERN-OHL-S,
  share-alike) carries over to boards made from it: keep such a rule set apart from your others. It reads up to 64 MB
  for the board and for each 3D model of its parts, from a file or downloaded: a larger board is refused, and a larger
  model is left out with a note that names it by its path in the board's folder or repository (`note: no 3D model for
  hw/lib/usb.wrl: its .wrl file is more than the 64 MB cad clone reads`). A model of more than 2 million triangles is
  left out the same way. Only a file is read: a board that is a folder, a device or a pipe is refused, and a model
  that is one is left out with a note. A character in a model's name that doesn't print (a bell, an escape code) is
  written in its note as its code, `\u{7}`.
- An object or rule set named with a hyphen (`mx-switch`) is read with an underscore in expressions (`mx_switch.housing_top`),
  since a hyphen there is a minus.
- Rule-set, project, object, layout, problem and assembly names are plain: letters, digits, `-` and `_`, starting
  with a letter or digit (`x1c`, `m1_6`, `profile-2020-bosch`). Each becomes part of a file's name (`rules/x1c.json`,
  `projects/keyboard/`), so a name with a space, a dot, a slash or a backslash is refused, with the file and field it
  was read from (`projects/p/project.json: the "printer" field "../x" is not a plain name`): a workspace's own files
  cannot make the tool read or write anywhere but where it means to. In `"uses"`, another object is
  `<project>/<object>`, optionally with `:<variant>` and `@<version>`, never a path to a file.
- Rules carry `kind`: spec (the maker's or a standard's own document), default (slicer), community (a widely used
  figure from anyone else, such as a shop's listing or a wiki), estimate (a reasoned guess nobody has measured yet),
  derived (worked out from other figures, such as a board's size read from its design file) or measured (your own test
  print, which beats the rest), plus `source` and `checked`; the rules README says what each means. `cad check` warns
  (`rules.estimate`) when an object or an assembly rests on an estimate: a rule it reads, or a seat drawn to an
  estimated fit (a press-fit `shaftBore`), naming each one to measure.

## Versions

Every object has its own semver version, kept as a git tag (`keyboard/keycap@1.2.0`), so any release can be rebuilt
(`cad export keyboard/keycap@1.0.0`). `cad release` compares the design with its last release and suggests the bump:

- **major**: an earlier print may no longer fit. An `interface` variable changed or went away, including through a
  rule it's built from (a new `x1c.hole_comp` widens the slot, so the keycap's slot changes: major). An interface
  variable's tweak range that lost values (3 to 6 became 4 to 5) is major too: a part made at 3 may not fit.
- **minor**: something added that doesn't break fits: a new interface variable, a new tweakable option, an interface
  tweak range that only gained values, a rule set added to `uses`.
- **patch**: everything else: other variables and their tweak ranges, the shape's code, rules that don't reach the
  interface, a rule set dropped from `uses`, and any other file the design reads (below).

A release records everything its design is built from, so that it can be rebuilt exactly and any later change to
one of those files asks for a new release. Its commit holds, and its tag names:

- the object's `.js` and `.json`, the rule sets in its `"uses"` and the layout files it can pick;
- the files of its project that its code imports (the starter template's `lid.js` imports `./box.js`);
- where it draws with `v.fixings` or `v.frames`, the workspace's own rule sets those read (thread, material and
  profile sets, the printer's, and measured outlines in `rules/outlines/`), and the project's material and printer;
- the files of the objects it reads through `"uses"` (each one's own files, and what it reads), unless it names a
  release of theirs (`"home/box@1.0.0"`), which is rebuilt from its own tag.

A release is rebuilt in `.versions/<project>/<object>@<version>/`, its files at the paths they have in the workspace,
with the rule sets, imports and other objects of its tag, never today's. `cad status` and `cad diff` compare each of
those files with the workspace's: a helper edited, a rule set measured again (`rules/m3.json`) or one added that its
fixings now read is a change to the part (`rules/m3.json changed`, `now reads rules/m3.json`), and a changed object
it reads counts through the numbers it takes from it. A release made before releases recorded this is rebuilt with
the files its code imports by a path (`./box.js`), and its rule sets as its tag holds them.

A release is refused while `cad check` fails: it runs the same checks (`@rulecad/cad/check`) and names each that
fails. A lower `--bump` than the changes need is refused (`--force` overrides). Releases are logged in the project's
`CHANGELOG.md`. A project release (`cad release keyboard`) records the version of each object, and its bump is the
biggest of theirs: it writes `version` and `release` (each object's version) into the project's `project.json`, and
`cad set <project>` goes on working after it. A release is a git commit and tag, so the workspace must be in a git
repository (it may be a folder of a larger one) with a name and email address set (`git config user.name`, `git config
user.email`); `cad release` says what to run if either is missing. If git refuses the commit or the tag (a hook that
fails), the version and changelog are put back as they were, and the release can simply be run again. `cad printed` logs what you printed and how it came out in `prints.jsonl`; `cad history` shows
releases and prints together.

```sh
npx cad status                                     # versions, what has changed since, and designs not listed
npx cad release keyboard/keycap -m "Looser slot" --dry-run    # see the suggested bump
npx cad release keyboard/keycap -m "Looser slot" --push
npx cad release keyboard --all -m "Legends" --push   # every changed object, then the project
npx cad printed keyboard/keycap --result failed --note "slot too tight" --material PETG
npx cad history keyboard/keycap
npx cad diff keyboard/keycap 1.0.0 1.1.0
```

### Measurements: `cad measured`

A figure measured on a test print goes back where the estimate was: `cad measured <project>/<assembly>
printer.hole_comp=0.15` writes it into the workspace's copy of the rule set (for `printer.`, the set of the printer
the project prints on) as `measured`, with the date and `--source`,
runs the assembly's checks before and after, and says what moved: each prediction with its figure before and after,
and each other finding whose words changed (the lid's hole measures 3.5 mm, now 3.55 mm). A finding is paired with
itself by its code and what it is about (the fasten, the fit's two parts, the join, the beam), so a fasten whose
screws come out in another order is still matched. A check's prediction is measured the same way (`c1.drop=0.4`,
`task.accuracy=0.8`). Each figure goes into the project's ledger, `projects/<project>/ledger.jsonl`, against what was
predicted; `cad history <project>/<assembly>` shows it.

A slip of the pen is refused before anything is written: an empty figure (`printer.fit=`), a figure of the other sign
from the one it replaces, and one under half or over twice it (a tenth to ten times, for an estimate, which is a
guess the measurement is there to correct). A 0 goes in as typed for a figure a coupon in the kit measures, since
the coupons step either side of the kit's figure and some start at 0 (the fixings coupon's nut slots). A figure that
really is that far out goes in with `--force`. A figure
the coupon bounds by what a fit of its kind can be is held to that instead, and a drop or a sag is checked as it is
read.

A row written by mistake comes out of the ledger with `--strike <date> <name>` (`<name>=<figure>` where the ledger
has that name twice that day). The ledger and the rule set are separate files, so it says what the rule set still
holds: set that back yourself (`git checkout rules/x1c.json`, or `cad measured` with the right figure).

**Coupons.** The kit's test prints come into your workspace with `cad coupons`: it adds `projects/coupons`, with the
fixings coupon (pilots, insert holes, nut pockets and slots, printed threads), the holds coupon (snap pin sockets,
pins pressed and slipping, magnet pockets) and the slot coupon (tongues, carriers and printed slots for aluminium
beams), each with its figure beside every feature, and a `MEASURE.md` that says how to read each row and the command
that writes it back. A workspace that has the project already keeps it as it is. A coupon's figure needs no assembly:
`cad measured printer.pilot_m3=2.9` writes it the same way, into the set of the printer `cad.config.json` names,, keeps its row in the workspace's own ledger, `ledger.jsonl`
(`cad history` alone shows it, `--strike` takes a row out), and has no checks to run either side; give an assembly
first to see what it moves there. The source written names the coupon's `MEASURE.md` in your workspace
(`projects/coupons/MEASURE.md`).

**Sending figures to the kit.** `cad measured --export` prints every figure measured in this workspace that the kit
does not hold yet (or holds as anything but a measurement checked that day or since) as a unified diff of the kit's
rule sets, `packages/rules/<set>.json`, the rest of each file as the kit has it: `npx cad measured --export >
measured.diff`, then send it with the printer and plastic to the kit's issues, or apply it to a copy of the repository
for a pull request. A set the kit has no file for (the joins set, a part of your own) is listed apart, on stderr, to
send as it is. `--json` gives the same as data.

`--table` lists what the assembly still assumes: every rule it reads that is an estimate, a community figure or a
default, with its figure, the coupon in the kit that measures it (marked where this assembly is that coupon), and how
to settle it; the figures a coupon in it measures that the rule set has no figure for yet; and each prediction its
checks make. `--json` gives the same rows as data, and `--out MEASURE.md` keeps the table in that file.

```sh
npx cad measured home/lidded-box --table                 # what to measure
npx cad measured home/lidded-box printer.hole_comp=0.15 --source "fit bar, row 1"
npx cad measured home/lidded-box printer.fit=0.5 --force # more than twice the 0.2 it replaces, and right
npx cad measured home/lidded-box --strike 2026-12-01 printer.fit
npx cad coupons                                          # the coupons, in projects/coupons, with MEASURE.md
npx cad measured printer.pilot_m3=2.9                    # a coupon's figure, with no assembly
npx cad measured --export > measured.diff                # what you measured, to send to the kit
```

## Parts

`main()` can return named parts instead of one shape, described in the .json:

```json
"parts": { "cap": { "label": "Keycap" }, "pillar": { "role": "support", "label": "Breakaway pillar" } }
```

A `support` part is printed and then removed (a breakaway pillar, a brim tab). Checks, exports and links use every
part; previews and the model page draw supports faint, so what they hold up shows through; `cad show` leaves them
out. `--part cap` works on one part; `cad preview --explode` moves the parts apart.

- `"filament": "legend"`: the part prints in another filament, from `project.json`'s `filaments` (`{ "base": { "slot":
  1 }, "legend": { "slot": 2 } }`, AMS slots). A keycap's inlaid legend is the piece cut from the cap's top, so the two
  fill each other exactly.
- `"display": false`: fine detail the on-screen copy leaves out (or `"mirror": false`). `"optional": true`: main() may leave the part out (a blank key).
- Print files (`cad export`) are written in Bambu Studio's own project layout (copied from a project it saved, and
  checked by loading ours back with its command line): one object per printed thing (a keycap), its parts' meshes in
  `3D/Objects/`, each part's name and AMS slot in `Metadata/model_settings.config`, all on plate 1. So the file opens
  grouped, with legends already on their filament, and nothing to split. Each object stands on the bed (its lowest
  point at z = 0) with its middle at the bed's centre, wherever the design was drawn from (the printer's `bed` rule,
  256 mm without one). A plate's objects (`cad plates`, the jigs) keep the places they are laid out in, the whole
  centred; objects that overlap as drawn go side by side in rows 5 mm apart, and a set that can't fit one bed is
  refused. The design's material (its `"material"`, else the project's) is named in the model's metadata and as the
  filament type of each slot, so the slicer can show it; that type is the only project setting the file carries, so
  your printer, process and other filament settings are left alone. Other slicers open the 3MF too, as plain objects
  made of parts. `cad export --stl` writes
  an STL instead (`exports/<project>/<name>@<version>.stl`): every part as one mesh, where the design draws it, in
  one filament (the slicer places it on its bed).
- The print check treats parts that print together as one print: an underside resting on another part (a legend on its
  cap) isn't an overhang, and each part must be a closed solid on its own.

## Models from elsewhere

To fit something someone else made (a maker's connector, a part from a model site), measure their model rather than
guessing, then check your design against it.

`cad measure <model.stl|model.3mf>` (and `cad match`) reads a model from anywhere as data, up to 2,000,000 triangles,
a 3MF's zip up to 512 MB unpacked, its objects placed up to 100,000 times and held up to 16 levels deep inside each
other: a file past a limit, a corner that is not three numbers, a 3MF triangle naming a corner its object hasn't got,
a 3MF object that holds itself, or a damaged zip (a size or place in it that points past the file's end) is refused,
naming the file and what is wrong (`part.3mf: a damaged zip file: entry 2 (3D/3dmodel.model) runs past the end of the
file`). So is a file of more than 2 GB, a text STL or a 3MF's model file of more than 511 MB of text (the most Node
holds), and a folder given for a file. It finds the stretches along the model's longest axis (or `--along y`) where its
cross-section stays the same, numbers the distinct sections (a section seen again gets the same letter), and describes
each one: its extent and its height bands, the heights over which it has the same pieces across, split again at steps.
It draws every distinct section in `.preview/measure/`. `--line 0.6,2.5` reports where a line along the axis is inside
the model (where notches start and stop); `--at 10,50` adds sections there. `--rules <name> --source <where>` writes the numbers
as a draft rule set, every value `kind: estimate` with the `--source` and `--licence` it came from (`--rules` without
a `--source`, the page you took the model from or its maker, is refused): rename the placeholder names
(`stretch3_from`, `sectionB_w`) for what they are before a design uses them, and change a figure's kind once you have
checked it. Until then `cad rules check` warns `rules.draft`, naming each placeholder left. Sections are compared by
shape, within 0.05 mm, so a curve faceted differently along its length is still one section.

`cad match <project>/<object> <model>` lays the model over the design (trying every quarter turn whose size fits, then
shifting it onto the design's surface; `--place "rz90 t1,2,3"` pins it) and samples both surfaces: how far the design is
from the model, and the model from the design, signed (outside: extra material; inside: missing material, or a
clearance you meant). It passes when everything is within `--tol` (the printer's sliding fit by default), warns when
only the worst 5% is past it, and fails otherwise, listing the worst places. The pictures show the model over the
design, and sections through the worst places with the model dashed. Deliberate differences (a clearance on sliding
faces) show up as an even offset: set `--tol` above them.

A model's licence limits what you make from it, not what you learn: measurements are facts, but a non-commercial or
share-alike model's shape shouldn't be copied into a design under another licence. `measure` warns about those.

**A beam's profile from its maker's model.** `cad measure <beam.stl|beam.3mf|section.dxf> --profile <name>` reads an
aluminium extrusion's section and writes it as a profile rule set, for a beam the kit has no set for:

```sh
npx cad measure hfs5-2020.stl --profile profile-2020-mine --source https://example.com/hfs5-2020 --licence "the maker's terms"
```

| It does | How |
|---|---|
| Takes the section | From a model: across its longest axis (or `--along y`), in the middle of the longest stretch that keeps one cross-section. From a DXF: its LINE, LWPOLYLINE (with bulges), ARC and CIRCLE entities, joined into closed loops; inches, centimetres and metres are turned into mm. A SPLINE, an ELLIPSE or a block is refused by name: export the section as lines and arcs |
| Finds each slot | On every face: the opening at its narrowest, the lip's thickness at its tip, the width under the lips, the depth, the floor's width and the flanks' angle, and a V mouth (`track_width`, `track_angle`) where there is one. An opening with no room under lips is told as a groove, or as the channel of a C section |
| Finds the bores | Round holes at the middles of the cells are the profile's bores; other round holes and hollows are listed, and stay in the outline |
| Names the slot family | The known family (the kit's, or your workspace's) whose opening, lip, width and depth are all within `--tol` (0.1 mm) of what was found; where none is, a new family is drafted as `rules/slot-<opening>-<name>.json` |
| Writes | `rules/<name>.json`, a draft profile with every figure `derived` and carrying the source and licence; `rules/outlines/<name>.json`, the section itself; `.preview/measure/<name>-profile.svg` (and `.png`), the section with each slot and bore marked and listed, to check against the bar in hand |

Then `cad rules check <name>` and `cad rules draw <name>`, which use the measured outline in place of a drawn one, and
add what a model cannot say: the maker, the alloy, a material set for its mass, the thread its bore taps to. The
outline is the model's shape, so it goes into your own workspace and nowhere else: the kit publishes no maker's
outline, and under a non-commercial, no-derivatives or share-alike licence the command says to keep it there.

**A beam's profile from its spec sheet.** `cad rules draft profile <name>` writes `rules/<name>.json` with every field
a profile can have, each with a starting value, `"kind": "estimate"`, a rule saying what the field is and a source
that starts `DRAFT`
(`cad rules draft slot <name>` and `slot_nut <name>` do the same for a slot family and a slot nut). Fill each field the
sheet gives (its value, `"kind": "spec"`, the sheet and page as `source`, the date as `checked`) and delete the rest.
`cad rules check <name>` then holds it to the vocabulary, draws the section from its dimensions and its slot
family's, and warns where the sheet's area, second moments or mass per metre differ from the drawn outline's by more
than 5% (`profile.section.*`: check the typed figure first; if it is right the drawing lacks a shape, such as corner
hollows, and the frame checks use the sheet's figures anyway); while any field's source is still the draft's it warns
`rules.draft`, naming each, and while every field the part needs is still the draft's it fails (exit 1).
`cad rules draw <name>` writes `.preview/rules/<name>.svg` (`--out` to choose), the section to scale with each slot and bore dimensioned, to hold against
the sheet's drawing. [The frames guide](https://jonibach.github.io/rulecad/docs/building-frames/) walks one from a
sheet to a checked box.

## Assemblies

`projects/<project>/assemblies/<name>.json` places objects together. Positions are expressions over rules and the
other items' variables, so a keycap can sit exactly where its slot meets the switch stem:

```json
{ "title": "Keycap on an MX switch", "kind": "fit", "uses": ["mx", "printer"],
  "requires": { "keycap": "^0.2.0" },
  "items": [ { "id": "switch", "object": "mx-switch" },
             { "id": "cap", "object": "keycap", "at": [0, 0, "switch.housing_top - cap.lift"] } ],
  "fits": [ { "a": "cap.cap", "b": "switch.stem", "min": "-printer.hole_comp", "max": "printer.fit", "note": "Slot over the stem" } ] }
```

- **fit** assemblies check how parts go together: no overlaps, and the closest gap for each `fit` within its range,
  from `min` to `max` in millimetres; a gap outside it fails (within 1 µm of a bound passes). A negative `min` is a
  press fit: the two may run into each other no deeper than that, measured as a depth (the volume they share over the
  area where they meet), so a knob 1 mm into a block fails a fit whose `min` is -0.05. A negative `max` asks for at
  least that depth, for a press fit that must grip. Round a pin pressed into its hole the depth reads a little deeper
  than the interference (0.33 mm for 0.3 mm round a 3 mm pin). A `min` below -1 is
  refused as deeper than any press fit, and a `min` above its `max` is refused (`fit.range`), on a fit of any kind
  (a gap, an `engage`, a `seat`, a `shaft`). Where two parts may overlap by any amount (a rod through a part, an end
  cap's pegs in a beam, a reference part drawn into another), say so with `"overlap": "allowed"` in place of the
  `min`. Supports are left out: they're snipped off first.
  Overlaps are measured by Manifold where it is installed and can read both parts; else by JSCAD, whose unions can
  leave seams open (a flat face of no thickness across a bore). Such a face measures nothing, by itself or beside a
  real overlap, which fails by its own volume. An overlap under 0.5 mm³ that only JSCAD measured is a warning that
  says how to measure it with Manifold, not a failure (in the overlap check and in a fit it puts out of range), and
  `--sweep` through one warns that the parts "may hit".
  Where JSCAD finds faces that close into no solid and are no flat film, the overlap still fails, its volume given as
  "about", with the same advice.
  Objects with `"role": "reference"` (the MX switch) model things you don't print: drawn faint, never exported.
- **Hosts:** the core (resolve, build, check) reads and writes through a host (`lib/host.mjs`): Node's file system
  for the CLI, or `memoryHost(files)`, a workspace in memory (reading the tool's own packages from disk), for tests
  and, later, a browser. `useHost(h)` switches. The model-link building (`lib/links.mjs`) and the joints' data for the
  page (`motionData`) are in the library too, so other programs make the same links without the CLI:
  `import { memoryHost, useHost } from '@rulecad/cad/host'`, and likewise `/design`, `/assembly`, `/links`, `/edit`,
  `/explain`, `/schema`, `/errors`, `/optimise`, `/rules`, `/workspace`, `/versions`, `/layout`, `/preview`, `/targets`, `/threemf`,
  `/check`, `/status`, `/releases`. The edits (`@rulecad/cad/edit`: `setVariables`, `newObject`, `addToAssembly` and
  the rest) read and write through the host too, so they run on a workspace in memory; on Node's file system a design
  file is still never written through a link.
- **Status, releases and links as a library:** what `cad status`, `cad diff`, `cad release`, `cad history` and
  `cad link` work out is returned as data by functions the command prints, so a program gets it without running the
  command:
  - `@rulecad/cad/status`: `status(project?)` gives `{ workspace, projects: [{ project, version, objects: [{ name,
    last, kind, reasons }], unlisted }] }` (`kind`: `first` for an object never released, `null` when it is up to
    date, else the release its changes need; `unlisted`: the designs in the project's `objects/` that its
    `project.json` does not name, which `cad status` prints on a line of their own, `not listed in project.json`);
    `unlisted(project, listed)` gives those alone; `since(d)` gives one object's `{ last, kind, reasons }`; `diff(d,
    from, to?)` compares two releases, or one with the object now; `projects()` lists the workspace's projects.
  - `@rulecad/cad/releases`: `release(ref, { message, bump, force, dryRun, push, trailer, all }, { onPlan, onTagged })`
    releases an object or a project (a git commit and a tag each) and gives `{ releases: [{ tag, kind, from, reasons,
    objects?, tagged, pushed }] }`; `onPlan` and `onTagged` are told of each release as it goes. `history(ref)` gives
    an object's releases (with the prints logged of each) and what is unreleased, or a project's releases.
  - `@rulecad/cad/links`: `link(ref, { set, noRules, target })` builds an object and gives its links (`{ view, stl,
    3mf, src, size, title, version }`); `objectLink(d, b, set, options)` and `assemblyLink(s, options)` do the same
    for what is built already, `shortLink(l)` makes a link short through the workspace's shorten target, and
    `linkTarget({ md, long, short })` says whether `cad link` would.

  A workspace in memory keeps no git, so there each object is unreleased.

  <!-- no-run: it reads a cad workspace that holds an object home/box, so it runs in one, not in a folder of its own -->
  ```js
  import { status } from '@rulecad/cad/status';
  import { link } from '@rulecad/cad/links';
  const { projects } = await status();
  const { view } = await link('home/box');
  ```
- **Checks as a library:** what `cad check` finds is put together in one place, `@rulecad/cad/check`, which the
  command uses for an object, a board and an assembly, and which `cad release` uses to decide whether a release may
  go ahead (it is refused on any finding that fails). A program gets the same findings without running the command:
  `checkObject(d, b, { set })`, given an object as `locate` finds it and `build` builds it (`@rulecad/cad/design`),
  and `checkAssembly(s, { pose, sweep })`, given an assembly as `buildAssembly` builds it (`@rulecad/cad/assembly`),
  each give `{ about, findings }`, what `cad check --json` prints (`about` is the rest of what it prints: the
  object or assembly, its title and version; the command adds `format`, `command`, `subject` and `kind`, and gives an
  assembly's `kind` as `assemblyKind`, and a finding's box-shaped `at` as `box`: What `--json` answers). They print nothing; an object's analyses write their reports next to
  the previews, as `cad check` does.

  <!-- no-run: it reads a cad workspace that holds an object home/box, so it runs in one, not in a folder of its own -->
  ```js
  import { locate, build } from '@rulecad/cad/design';
  import { checkObject } from '@rulecad/cad/check';
  const d = locate('home/box');
  const { about, findings } = await checkObject(d, await build(d, {}));
  ```

  Each of these subpaths ships its types (a `.d.mts` beside each module), so an editor shows what a function takes
  and gives, and a TypeScript program is checked against them. A finding is the kit's one `Finding` type:

  ```ts
  import { buildAssembly } from '@rulecad/cad/assembly';
  import { checkAssembly } from '@rulecad/cad/check';
  import type { Finding } from '@rulecad/cad/check';

  const s = await buildAssembly('home/hinge');
  const { findings } = await checkAssembly(s, { sweep: true });
  const faults: Finding[] = findings.filter((f) => f.level === 'warn' || f.level === 'fail');
  console.log(faults.map((f) => `${f.code ?? ''} ${f.text}`).join('\n'));
  ```
- **Engines:** designs get `v.ops` (union, subtract, intersect): Manifold's (faster, watertight; `npm install
  manifold-3d`) with `"engine": "manifold"` in the object's JSON, `CAD_ENGINE=manifold` for one run, or `"engine":
  "manifold"` in cad.config.json for the workspace (a new workspace has it, and manifold-3d in its package.json);
  JSCAD's otherwise. Where the workspace asks for Manifold and manifold-3d isn't installed, designs are built with
  JSCAD and cad says so once; an object that asks for it by name is refused until it is installed. An object's
  `"engine": "jscad"` keeps it on JSCAD in a Manifold workspace (`CAD_ENGINE` still sets every design for one run).
- **Sandbox:** a design (a board design's too) runs in a separate Node process under Node's permission model, with
  none of your environment (no tokens), and an import hook on top to keep it to making shapes. What it can do there
  depends on the Node it runs on:

  | A design … | Node 22.13 to 22.14 | Node 22.15 to 24 | From Node 25 | What holds it |
  |---|---|---|---|---|
  | writes or deletes files | never | never | never | Node's permission model (no `--allow-fs-write`) |
  | starts programs or loads addons | never | never | never | the permission model (no `--allow-child-process` or `--allow-addons`) |
  | starts threads | never | never | never | the permission model (`--allow-worker` only where the hook needs one), and the runner, which shuts Node's modules to the design |
  | reads files | only its project's files and the packages below, by importing them | the same | the same | the import hook (the WASM the packages load is loaded before the design runs, so no option or global a design changes can lead it to another file), and below it the permission model, which holds a design that finds a way round the hook (through an allowed package's own CommonJS code, say) to the same folders: of the workspace only the design's own project (the folder its `objects` folder is in: a design file anywhere but `projects/<project>/objects/<name>.js`, directly in `projects/<name>/` say, is refused before it runs, with `design.place`), its `package.json` and the design's own cache folders (never another project; and since the permission model follows a link wherever it leads, a link anywhere in the project, its `node_modules` too, that leads to another project or out of the workspace stops the design before it runs, as does a design file, its `objects` folder or the project folder itself that is a link to anything outside the project (copy the design into its project instead), and a cache folder that holds a link is not read), and the tool, the `node_modules` folders above them and the packages designs use |
  | imports | the packages below and its project's files: never Node's own modules, never a CommonJS file (`.cjs`, or `require` and `module.exports`), and never the assembly and plate files cad writes itself (a `.json` file directly in the project's `assemblies/` folder, or a path through one) | the same | the same | the import hook, and the runner, which shuts Node's own modules to the CommonJS loader before the design loads; those that reach the network, other programs or workers (`net`, `http`, `dns`, `child_process`, `worker_threads`, `vm` and the rest) load for no one at all, the tool's own code included |
  | sends over the network | no way the tests know of | the same | never | from Node 25 the permission model (no `--allow-net`); before it, rulecad's runner alone (`fetch` and its kin are gone, none of Node's modules that reach the network loads, whoever asks, and the design's standard streams are plain ones with no socket behind them) |

  The packages a design may import are <!-- ALLOWED -->`@jscad/modeling`, `@rulecad/shapes`, `@rulecad/flexures`,
  `@rulecad/gears`, `@rulecad/motors`, `@rulecad/frames`, `@rulecad/fixings`<!-- /ALLOWED --> (the hook's own list,
  `ALLOWED` in `lib/sandbox-hooks.mjs`), and no `node:` modules by `import` or `require()`. A design and its project's
  files are ES modules (`import` and `export`): a CommonJS file of the project is refused before it runs, with
  `designs can't load …: it is a CommonJS file`, as one could reach Node's own modules past the hook. Before Node 25
  what keeps a design off the network is rulecad's own runner, in the design's own process, not Node: cad says so once
  a run, `designs are kept off the network on Node 24 by rulecad alone, not by Node itself: use Node 25 or above for
  designs you did not write`. Run only designs you trust, as with any code; from Node 25 Node itself holds the
  writing, programs and network rows. (`test/sandbox-docs.test.mjs`, `test/sandbox-loader.test.mjs` and
  `test/sandbox.test.mjs` try the writing, reading, importing, programs and network rows, and the ways round them, on
  the Node they run on; the other rows rest on the Node flags they name.)
  It reads by real paths: a `node_modules` link spelled through another link, as macOS spells its temporary folders
  through `/tmp` and `/var`, is refused by name (make the link with the real path). A link inside the workspace that
  leads out of it (a design's file, a folder of its project or a rule set in `rules/` that is a link to a file
  elsewhere, which a workspace cloned from someone else can hold) is refused before the design runs, and whenever
  rulecad reads one of the workspace's own files, with `workspace.outside` and the link's name, so no file of yours
  elsewhere is read into a build or a model link; a kept result in `.cache/` that is such a link is not read but made
  afresh, and a link anywhere in `.versions/` (where a released version is unpacked to build it) stops the command,
  named, with nothing written or removed through it. What cad makes for you (the prints, kits, sheets and step files
  in `exports/`, the pictures, drawings and reports in `.preview/`) is written, replaced and removed only inside the
  workspace, the same way: a link on the way (either folder, a project's folder in one, a kit's folder, one of the
  files) stops the command with `output.link`, naming it, with nothing written or removed through it (remove the link,
  and cad makes a folder of the workspace's own in its place); a picture that Chrome or the board engine draws is made
  in a temporary folder outside the workspace and only then put in place. The designs cad makes or adds to among your
  own (a new object, project or assembly, an assembly's plates, an imported layout, a cloned board's rule set and
  models, a measured rule set and outline, a figure written by `cad measured`, the coupons project), and AGENTS.md, are
  held to the same: a link on the way, or a file with a second name elsewhere (a hard link), stops the command with
  `design.link`, naming it, before anything is written. To share a file between workspaces, copy it into each, or put it in a package and install that (the
  workspace's own `node_modules` is the packages', and may link anywhere). A target named in cad.config.json is held
  to the same, by its real path. An import of a package must lead inside that package: a file of it is named by its
  path there (`@jscad/modeling/src/primitives/index.js`), never with `..`, `.`, `node_modules`, a backslash, `%` or
  `~`, and the file it finds must be the package's own, as rulecad finds it, or one in the project, so no path or link
  climbs out of it to another file. A file of such a package may in turn import only what that package depends on (its
  own tests' tools are refused).
  It gets its values as data and returns its parts; what it prints
  (`console.log`) comes out on stderr. What comes back is checked before it is used, since the design could have
  written it itself: a reply that is not one rulecad makes stops the build with a `design.sandbox` message, and the
  only files written from a reply are the cache's slow stages, each in the design's own folder of `.cache/stages/`,
  which no other design reads, nor a later version of this one (the folder is named by the design's code as cad reads
  it: its file, the files it imports and any `node_modules` folder in its project, so stages a design handed back are read only while those read the same, and
  a design that imports a file by a path built as it runs keeps none), under a name of the form the cache makes, and at most 40 of them, 256 MB in all, a
  build (a design that makes more is built all the same, the rest made again next time; a reply that hands back more
  is refused). Each design's folder holds at most 512 MB, and `.cache/stages/` 2 GB in all: past a folder's limit its own
  oldest files go, past the whole cache's the oldest of any design's, so many designs, or one built again and again, can't fill the disk either
  (a stage that goes is worked out again next time). A design may run for an hour (3600 s) and its JavaScript may hold 4096 MB, its process 512 MB
  more in all (Node itself, typed arrays, WebAssembly memory, output not yet sent): past any limit its process is
  stopped and the build fails with `design.time` or `design.memory`, naming the design, so a design that loops for
  ever or fills memory without end can't hang the command or take the machine down with it. If the command
  itself is stopped from outside (its terminal closed, its job cancelled), a small guard process it starts ends the
  design's process with it, so no design is left running. A command that comes to its own end, pass or fail, first
  waits until the design's process and the guard have gone: nothing of it is left in the workspace's folder, which a
  script can move or remove the moment the command returns (Windows refuses while a process still sits in a folder).
  What a design sends back
  is kept only up to its memory limit, and what it prints only its last megabyte, so it can't fill the tool's own
  process either. A slow design that needs more raises them in cad.config.json (`"designTimeout"` in seconds,
  `"designMemory"` in megabytes; above the defaults, once the workspace is trusted with `cad trust`) or with
  `CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY`, which win. A workspace that trusts its designs sets
  `"sandbox": false` in cad.config.json (or `CAD_TRUST=1`); its designs then run in the tool's own process, without
  either limit. Board designs (`"engine": "pcb"` in the object's JSON) run in the sandbox too, with the board
  engine: the sandbox may then also read `@rulecad/pcb` and the packages it loads, the design reaches the engine only
  as `v.pcb`, and it hands back its board's Circuit JSON, which is checked like the rest of a reply before the tool
  makes the board's solid and files from it; the solid and the board's checks are made within the design's time
  and memory limits. The routes the autorouter finds come back the same way and are written
  to the design's own folder of `.cache/routes/`, read back by that board alone, each under a name of the form the
  route cache makes (a route cache you share between workspaces with `RULECAD_ROUTE_CACHE` is read, never written,
  from the sandbox; these folders hold at most 128 MB each, 512 MB in all). A board build takes a little longer for
  it (a second process starts and loads the engine).
- **Trust, asked once:** what a workspace asks to run outside the sandbox isn't done until you run `cad trust` in it:
  `"sandbox": false` or a target that is a module of its own (in cad.config.json). Only the kit's own targets, by their
  exact names (today only `gist`), run without asking: every other target name, with or without a slash or an
  extension, is the workspace's own code, and one outside the workspace's folder is never run. `cad trust` records the
  folder and what it asked for, in words such as "designs run outside the sandbox", in your own list
  (`~/.config/rulecad/trusted.json`, or `$CAD_TRUSTED`), so a workspace cloned from elsewhere can't turn the sandbox
  off or run its own code on its first command; one that later asks for more is asked again. A trusted workspace runs
  only its own designs in the tool's process: one from another folder (a path to it, or a link out) is refused. A
  workspace held in memory (`memoryHost`, for tests and later a browser or an editor's server) runs its designs in the
  same sandbox, through the host's `runDesign` (a copy of the design's project in a temporary folder, removed after),
  and in the tool's own process only when `build` is called with `{ trusted: true }`. (`test/sandbox.test.mjs`,
  `test/target-trust.test.mjs`, `test/board-trust.test.mjs` and `test/sandbox-limits.test.mjs` try each of these.)
- **Programs cad starts:** cad itself starts a few of your computer's programs: git (for versions: `status`, `link`,
  `show`, `history`, `diff`, `compare` and `release`, and `check` or `build` of a release such as `home/tray@1.2.3`),
  `gh` (short links through a GitHub Gist) and the file browser (`open`, `explorer` or `xdg-open`, for `--open`). It
  finds each in the folders on your PATH and starts it by the full path it found, never through a shell: never from the
  workspace's own folder (where Windows looks first for a program named without its folder), never from a folder of
  PATH inside the workspace (npm puts the workspace's `node_modules/.bin` there), and never from a PATH entry that is
  not a full path, such as `.`. On Windows only a `.com` or `.exe` is taken. If one is not found, cad says which, and
  that it should be installed or its folder added to PATH. A workspace that comes with its `.git` folder (in an
  archive, or copied) brings git's settings and hooks with it, and those can name programs for git to run. The git
  commands cad runs to read a workspace (its releases, what has changed since) run none of them: each is started with
  git's file system monitor off, its hooks looked for where there are none, no pager, nothing written back to git's
  index, and every filter and diff program git's settings name switched off. A release is different: `cad release`
  commits, tags and pushes as `git commit`, `git tag` and `git push` do by hand, so the repository's own hooks (such as
  pre-commit), filters, signing and push settings run, as they do for your own commits. So before you release in a
  workspace that came from someone else with its `.git` folder, look at its settings (`git config --list
  --show-origin`) and its `.git/hooks` folder, or start its git afresh (move `.git` aside, then `git init`).
  (`test/workspace-programs.test.mjs` tries each of these.)
- **Mistakes are named:** a design that reads a variable that isn't there (`v.widht`) stops with the name it
  probably meant, not a shape drawn from `undefined`; errors in a design carry its file and line.
- **Units:** `cad check` warns where an expression mixes units (millimetres added to degrees, a sine of a length) or
  comes to another unit than its variable says (mm × mm with unit mm). Counts (keys, u, rows) are plain numbers.
  Every length is in millimetres: a variable in another length unit (`in`, `inch`, `cm`, `m`) fails the check, which
  says the value in mm to write instead, and a unit one letter off a known one (`mmm`) warns.
- **Files are read against their schemas first:** an assembly or problem that does not match its schema
  (`packages/cad/schemas/`: a number out of its range, a list given as one entry, a value of the wrong kind, a key it
  needs left out) is refused with its file and field before anything is built from it, and an assembly with two
  items, joints or wires of one id is refused naming both (`assembly.ids`). A key the schema does not list (a
  misspelling) fails `cad check` beside its other findings.
- **Progress:** a check that runs longer than two seconds says what it is doing on one line of the terminal (building
  each item, the overlaps part by part, each fit, the joints, the finite-element checks of loads and motors, the gait's
  poses), cleared before the findings. Output sent to a file or a pipe, and `--json`, get no line; `--progress` shows
  it anywhere, from the start, for any command that builds an assembly. The first check of an assembly in a workspace
  says first that it builds every part and takes minutes, and that later checks are kept. A program passes `progress`
  to `buildAssembly`, `sweep` and `checkAssembly` and gets `{ stage, … }` events (`lib/progress.mjs` says each).
- **Near an anchor:** a fit can name an item's faces near one of its anchors, `"a": "case@pivot"` (with `"within": 6`,
  mm; 10 by default): the pocket round a pivot rather than the whole case. A fit's finding says where its closest gap
  is (`at` in `--json`) and which anchor that's nearest (`… 0.4 mm from link@mount`).
- **plate** assemblies lay objects out on the bed: they're checked as one print and `export` writes one 3MF with an
  object per part. Supports are kept.
- **Turning:** `"rotate": [0, 180, 0]` turns an item (degrees about x, y, z, in that order) about its own origin
  before `at` moves it: a pod on a side mount, or a lid modelled face down as it prints.
- **Components:** an item can be a whole assembly (`"assembly": "keycap-on-switch"`). Its parts, fits and `requires`
  come along, named per copy (`key-1-1.cap.cap`), and its overlaps are still checked inside each copy.
- **Repeats:** `"repeat": { "x": { "count": "plate.cols", "step": "plate.pitch" }, "y": { … } }` places a grid of
  copies, `key-0-0` to `key-2-2`, starting from `at`. Counts and steps are expressions, so the plate decides the grid.
- **Layouts:** `"repeat": { "layout": "staggered-55-arrows", "step": "plate.pitch", "per": { "cap.units": "u",
  "cap.row": "row", "cap.legend": "legend" }, "each": { "cap.profile": "oem" } }` places a copy at each key of a layout
  file (`key-0-0` is the back row's first key). `per` sets a component's inputs from each key's own properties (a key
  without one keeps the default), and `each` sets the same value on every copy, so the layout says what each key is:
  its width, its sculpted row, its legend. (Older forms, `width`, `rows` and `plate/<layout>`, still build.) In a layout,
  `"defaults": { "legend": "@label" }` gives every key its label as its legend; a key's own properties override it.
  A keycap takes a second legend too (`legend2`, at `legend2_anchor`), such as the shifted character above the plain one;
  the two must stay a stroke apart.
- A fit with `*` applies to every copy: `{ "a": "plate", "b": "key-*.switch.bottom", … }`. With `*` on both sides,
  each copy is checked against every other copy near it: `{ "a": "key-*.cap", "b": "key-*.cap", "min": 0.5 }`. Repeated fits are reported
  together: the worst case, and how many of the copies are in range.
- **Screws** join parts with a `fasten` (the next section), which knows the screw: it follows each one through the
  holes as drawn, chooses its length, and puts it on the shopping list. A gap fit can't see holes: a board that rests on
  its bosses passes even when the bosses are in the wrong place. The older **holes fit** follows a board's mounting
  holes into what they screw into, without the screw: `{ "holes": "pcb.board", "into": "case.body", "depth":
  "m2.insert_length" }`, each path clear for `depth` mm and solid within `ring` mm of it (default: the hole's diameter)
  half way down, `"direction": "up"` for screws from below. Where a holes fit and a fit that `fastens` join the same two
  items, `cad check` says the fasten that would stand for both, with the entry to paste (`fasten.suggest`, a note), and
  `cad add fasten <project>/<assembly> --from-fits` puts it in their place (below). A `fasten` with `"holes": "pcb.board"` holds a
  board's holes to its thread's clearance hole as the fab drills it, with nothing added for a printer (EXAMPLES,
  chapter 6).
- `requires` pins versions (`^` same major, at least this version, 0.x included, since a minor release never breaks a
  fit here; `~` same minor); an item can use a release: `"object": "keycap@0.2.1"`, or a variant: `"keycap:oem-r3"`.
- The check names any `estimate` rule an assembly relies on, through its positions or its objects, so guesses get
  measured.
- `check`, `preview` (`--explode` lifts each kind of object above the last: plate, switches, keycaps), `show`, `link` and, for plates, `export` all take
  `<project>/<assembly>`.

### Screwed joints: `fasten`

A joint held by screws is one relation, and it knows the screw:

```json
"fasten": [
  { "screw": "M3 cap", "through": ["bracket"], "into": "base", "at": ["bracket.h1", "bracket.h2"] },
  { "screw": "M3x16 cap", "through": ["cover", "frame"], "into": "frame-back", "holes": "cover.body", "nut": true, "washer": true }
]
```

`screw` names the thread and head as `@rulecad/fixings` reads them (`M3 cap`, `M4 button`, `M3x12 countersunk`,
`6-32 UNC cap`). `through` lists the parts the screw passes, in order from under its head, and `into` is the part it
ends in. The screws' places are given one of two ways: `at`, an anchor on each screw's axis (a point on the hole's
centre line, the anchor's axis along the screw), or `holes`, a part whose own round holes are the places (for a
circuit board, its mounting holes). `nut` (`true`, `hex`, `square` or `lock`) says a nut holds the screw where the
last part does not; `washer` puts a plain washer under the head; `length` gives the length where the name has none;
`torque` gives the tightening torque in N m. A screw across a yoke or a split clamp ends in the part under its head:
name that part first in `through` and again as `into` (`"through": ["fork", "block"], "into": "fork", "nut": true`),
and place each screw with `at`, an anchor whose axis points from the head into the part. Along the axis, the part's
first stretch of material is the side under the head, and the rest is the far side. Add one with `cad add fasten <project>/<assembly> --screw "M3 cap"
--through bracket --into base --at bracket.h1,bracket.h2`.

Nothing about the holes is declared. Each part is read as drawn: along the screw's axis the mesh is sliced, and the
outline round the axis gives the hole's centre, its diameter (across its corners, as it was drawn) and where it
starts and stops. From that the check says:

| Finding | What it checks |
|---|---|
| `fasten.holes` | One axis runs from under the head through every part: a hole 0.05 mm or more off it fails, with the distance |
| `fasten.stack` | The parts lie face to face along the screw: walked from under the head, the far face of each is within 0.05 mm of the near face of the next. A gap fails, naming both parts and the gap, as the screw would be lengthened across air and clamp nothing (a part placed wrong). Where a fit between the two gives a range that holds the gap, the gap is meant, and it warns, naming the fit. A spacer that fills a gap is a part in `through`; a beam whose own material fills the gap (its slot's lips, clamped between a rail and a strip of nuts under them) is no gap |
| `fasten.slot` | Into a beam's slot: each screw over a slot's centre line within its hole's play, square to the face and along the beam, its nut's whole length in the slot: a nut that runs past an end of the beam fails, naming the end (see Fastening into a slot, under Beams) |
| `fasten.clearance` | Each part passed through has a clearance hole for the thread as drawn on this printer, between the close and the loose figure; it says what the hole measures and what it should be |
| `fasten.end` | The far end is a pilot, a hole to tap, a thread drawn to print, an insert's hole or a nut's seat of this thread (a pocket on the far face, or a slot across the screw partway along it, as `v.fixings.nutTrap` cuts), or a clearance hole with `nut`; into a motor, one of its own threaded mounting holes. For a bought screw in a pilot, a hole to tap or a thread drawn to print, it names the hole its thread's strength is worked on: a pilot or a hole to tap as printed, the size drawn less the printer's `hole_comp` (an estimate on the X1C) and never less than the thread's basic minor diameter, or as drawn in a part that is not printed; a printed thread by its drawn tips. A wider hole leaves a shallower tooth, so `fasten.seat`, `fasten.torque` and `fasten.load` find the thread strips sooner. A printed thread whose tips are as wide as the screw or wider (drawn for a larger screw) fails: its teeth hold nothing. So does one whose tips are narrower than this screw's own thread is drawn, less `FASTEN.size` (drawn for a smaller screw): the screw would cut the plastic away to go in. Each names the thread its tips look drawn for |
| `fasten.length` | The length chosen where none is given: the shortest sold length that fits the stack as measured (into a motor, the longest that stops short of the end of its thread). A given length is checked for reaching the far end, bottoming out in a blind hole (1 mm is kept at the tip) and standing more than a diameter proud |
| `fasten.wall` | The plastic round the far hole, side by side halfway along its first full-size stretch (where the thread is, not a bore it runs on into), where the screw forms its thread in a printed part or holds in an insert: the thinnest side is held to the thread set's `insert_wall` for an insert, and for a pilot, a tapped or a printed thread to the wall a boss `fixings.boss_diameter` across (twice the screw's diameter, a screw maker's guide) leaves round the hole as drawn. A thinner side warns, naming the side (`+y`) and the wall |
| `fasten.engagement` | The thread engaged at the far end against the rule for what it is in: the thread's `pilot_depth` or the engagement rule for the project's material, an insert's length, a nut's height; into a motor, its own thread's depth, and at least one diameter (`engagement.steel`, as `motor.mount` holds it). A short one names the length or the depth that would do |
| `fasten.material` | A part with a `material` of its own that the screw check cannot read: no material of the kit's (`pla`, `petg`, …, `al6061`, `s275`, `ss304`), no class (`plastic`, `aluminium`, `steel`), none of their other names (`mild steel`, `6061-T6`, `stainless`) and no rule set of the workspace's, by its whole name or by any word in it (`aluminium 6061` reads as `al6061`). It warns, once for the part in each fasten entry, that the part's thread and seat are judged as plastic (a reference's are not judged), and says which names it knows. Words that read as two classes are not guessed between |
| `fasten.seat` | The head (or its washer) has a flat seat as wide as itself and square to the screw, read under the head from the part; a countersunk head has a countersink of its angle. It says the force and torque the seat takes on the project's material and the most to tighten to: half that (`fixings.load_margin`, since the clamp a torque gives scatters by a quarter to a third) within a screw tightened fully, on a joint with a load or without, and for a screw in a thread in plastic the less torque that clamps with half what the thread is estimated to strip at. With `torque` it holds the clamp that torque gives against what the seat takes, or a beam slot's lips under the head, as `fasten.torque` holds a thread in plastic: it passes at half what the seat takes or less, warns past half (naming the most to tighten to, and a washer that would bring it under half), and fails past all of it, naming the washer that would bring it within |
| `fasten.torque` | A `torque` given, held against what it would break. A printed bolt: the clamp it is turned to (T = K d F with steel's nut factor, an estimate for a printed thread) against what the bolt breaks at, about twice over (`fixings.load_margin`); a turn that would break it fails, naming the most to turn it to. A steel screw into a thread made in the part itself (a pilot, a tapped or a printed thread), with a load on the joint or without: its clamp against what the thread is estimated to strip at; past half that it warns and past the whole of it it fails, naming the most to tighten to |
| `fasten.access` | A key or driver reaches the head along its axis, in the build pose: a cylinder as wide as the key across its corners, as long as its long arm (both from the `hexkey` set, ISO 2936; a hexagon head's socket adds `hexkey.socket_wall`, an estimate), clear of every other part. A part over the head that goes on after the screw passes, with the step it goes on at: `cad order` puts it after. One that must be there first (it comes earlier in the order, it is one of the joined parts, or it is no step at all) fails by name with how far over the head it is; where a ball-end key tilted up to `hexkey.ball_end_tilt` (25°) clears it, it warns instead. While `assembly.order` fails, a part over the head that the screw does not join is information: when it goes on is not known until the order is found |
| `fasten.load` | With `loads` or a motor's torque on the joint: what it holds up (the parts left with no other way to the first item, their masses, the loads hung on them, under the assembly's `gravity`, and the torque of a motor among them), shared between the screws as a group (`screwGroup` of `@rulecad/fixings`: shear by distance from the centroid, pull by a plane through it). The screw that takes the most is held against its proof load, the thread it is in against stripping, and the clamp against slipping, at the preload of the one torque all the joint's screws are tightened to (`screwLoad`); where several hold the same margin to the hundredth it says they take the most alike; the margin is how many times the load it holds (for the thread, how many times the preload and the pull together), and under 2 it warns. With no `torque`, it says the torque that leaves the thread twice the preload and the pull, within half what the seat takes, so never more than half what the thread is estimated to strip at, and `cad order` tightens to that. It names the estimates it rests on (the nut factor, a plastic's shear strength, the friction). Where `fasten.end` fails for any of the joint's screws, nothing known holds them, so the load is not worked out: it says so, as a note, and passes nothing |

Every finding has `at` (under the head) and `between` (head to tip), so the viewer points at the screw. The screws,
nuts, washers and inserts are placed as reference parts from `@rulecad/fixings`: faint in previews, lifted along
their own axes by `--explode`, checked for overlap with everything but what they are threaded into, moving with the
part they sit in through every pose, and carried in links. `cad list` counts them and `cad order` names them on the
step. A `fasten` holds its parts as a fit with `"fastens": true` does and lines their holes up as a holes fit does;
both older forms still work, and an assembly with no `fasten` checks as before.

**From the older forms.** A holes fit and a fit with `"fastens": true` between the same two items said apart what one
`fasten` says, and neither knew the screw. `cad check` names the pair in a note (`fasten.suggest`) with the entry to
paste: `{ "screw": "M2 cap", "through": ["pcb.board"], "into": "case.body", "holes": "pcb.board" }`. The screw is
read from the fit's `fastener` (`M2x6`), else from a thread set the holes fit's `depth` names (`m2.insert_length`),
else from the board's holes as drawn: the largest metric thread narrower than the narrowest hole. `cad add fasten
<project>/<assembly> --from-fits` writes it in their place: the holes fit goes, the fit that fastens keeps its gap
range (`min`, `max`) and its `"overlap": "allowed"` with `fastens`, `fastener` and `count` taken off, or goes too where
it had neither. `--screw "M2x8 countersunk"` gives another screw. Screws driven from below (`"direction": "up"`) are
left for you to write.

`cad list` counts every fixing (`fasten.count`): each screw, nut, washer and insert a `fasten` placed (a component's
too), a motor's mounting screws where a fit that `fastens` holds it (as many as its holes, at the length its mount
works out for the plate as drawn, taken to a length sold), and a fit that names its `fastener` by hand (pins, a clip:
anything that is not a screw, since a screw is a `fasten`'s, which knows its length). They are
summed by name, which is the thread, length and head (`12 × M3x8 cap`), each with its mass (an estimate from its
outline, from `@rulecad/fixings`) and the line's, and rounded up to whole packs of `packs.pack` (10, an estimate:
set your own in `rules/packs.json`) with the spares said. `--json` gives each line as `{ fastener, qty, kind,
thread, length, head, grams, mass, packs, buy, spare, from }`, the totals add `fixingsGrams` to the machine's mass,
and the build page's list shows the same.

### Pins, magnets and printed bolts

Two parts held with no steel screw are a fit with `"fastens": true` whose `fastener` names what holds them, in a form
the schema defines, so it is found, checked and counted as a screw is. Each is sized by `@rulecad/fixings`, which
draws its hole or pocket from the printer's rules:

```json
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "pin": "snap pin 4x6", "count": 2, "pull": 5 } }
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "pin": "dowel 3x12", "count": 2, "fit": "press", "load": 30 } }
{ "a": "lid", "b": "box", "fastens": true, "fastener": { "magnet": "disc magnet 8x3", "count": 2, "load": 10 } }
```

- **Pins** (`fit.pin`): a snap pin, a steel dowel, a length of filament or a printed pin. `cad check` finds round holes
  in part a, standing or lying on their side as teardrops (the roof is left out of the round), whose axis goes on into part b, holds each to the hole fixings draws for that pin (a snap pin's socket, a
  plain pin's press or slip hole), and measures the parts along the axis: a pin too long or too short for its parts
  fails by name, and so do fewer holes than `count`. `load` (across the joint) and `pull` (along the pins) are held
  to about twice the margin.
- **Magnets** (`fit.magnet`): round pockets in either part, each matched to a press, glued or ribbed pocket for that
  magnet; a pocket too shallow, a floor too thin to print or the wrong size fails by name. `load` is held against
  their pull, across `gap` where something lies between.
- **Printed bolts** are a fasten's: `"screw": "M8x20 hex printed"`. Below the printer's smallest thread it is refused
  by name (M5 at 0.2 mm layers names M6); its load is held to the plastic's strength by how it prints, and no wrench
  torque is said, since a printed thread is done up by hand. Its length is any whole millimetre that fits, into a
  slot nut too, where a bought screw is held to the lengths sold. A `torque` given for it is a turn by hand, held to
  what the bolt breaks at (`fasten.torque`), and `cad order` says it as a turn to that torque and no further.

`cad list` lists pins (printed, cut or bought) and magnets (bought) with their grams, and printed bolts among the
printed parts; `cad order` names each on its step. A fastener given as text (`"fastener": "push pin"`) is listed as
written, unchecked. The fits these rest on (`printer.pin_press`, `pin_slip`, `magnet_press`, `magnet_glue`,
`magnet_crush`, and a plastic's `strength_z`) are estimates until the holds coupon measures them (the X1C's `snap_clearance`
is measured, on the launcher's fit test plate, and the coupon measures it again for your printer):
`cad coupons` adds it to your workspace with its `MEASURE.md` (rows 40 to 47), and `cad measured
printer.pin_press=<figure>` writes the result back, refusing a figure no fit of its kind can be.

### Joints and poses

Things that move (a lid, a hinged screen, a drawer, a ball head) are one assembly with joints, not one assembly per
position. An object names its **anchors** in its .json, as expressions over its own variables: a point, with an axis.

```json
"anchors": { "pivot": { "at": ["width / 2", 0, "height"], "axis": [1, 0, 0] } }
```

A **joint** ties an anchor on its child item to one on its parent item. At value 0 the two anchors lie together, and
the joint's value moves the child from there. A joint's child has no `at` or `rotate`: the joint places it.

```json
"joints": [
  { "id": "lid", "type": "revolute", "parent": "case.pivot", "child": "lid.pivot", "min": -180, "max": 0, "label": "Lid" },
  { "id": "lid_r", "type": "revolute", "parent": "case.pivot_r", "child": "stay.pivot", "follow": "lid" }
],
"poses": { "shut": { "lid": 0 }, "open": { "lid": -110 } }
```

| Type | Values | For |
|---|---|---|
| `fixed` | none | a part bolted on in a set place |
| `revolute` | angle | hinges, pivots |
| `prismatic` | distance | straight rails, drawers |
| `cylindrical` | `[angle, distance]` | a pin that turns and slides in a slot |
| `ball` | `[x, y, z]` angles | ball joints; `"cone": 30` limits how far the child's axis may tip |
| `path` | distance | curved rails: `"path": [[x, y, z], …]`, a polyline in the parent anchor's frame, the child's axis along it |

Angles are in degrees about the anchor's z axis (its `axis`); distances are in mm along it. A `ball` turns about x,
then y, then z, as `rotate` does.

- **Anchors:** `<item>.<anchor>`, or `<item>.<component item>.<anchor>` inside a component. An anchor can also be
  written in place, in the assembly's names: `{ "item": "case", "at": ["case.width", 0, 0], "axis": [0, 1, 0] }`.
  Without an `item` it is in the world. `ref` sets which way the anchor's x axis points (what angle 0 means), or
  `rotate` turns the anchor as `rotate` turns an item.
- **Limits:** `min`, `max` and `value` (the default) are numbers or expressions, one per value (`[…]` for two or
  three). An angle with no limits goes from -180 to 180. A distance needs both limits, except on a path, which runs
  from 0 to its length.
- **Followers:** `"follow": "lid"` gives a joint another joint's values, times `ratio` (default 1), plus `offset`. Use
  it for the second hinge of a pair, or for gears.
- **Gears:** `"mesh": { "with": "drive", "module": "pinion.module", "teeth": ["pinion.teeth", "wheel.teeth"] }` on a
  revolute makes its gear follow the gear on the joint `with` names, at the ratio of their teeth and in phase: a tooth
  of one sits in a gap of the other at every angle. On a prismatic it is a rack under a pinion (mm a turn); `"ring":
  true` makes it a ring gear round its pinion. `shift` ([the driver's, this one's]), `pressureAngle` and `backlash` are
  as `@rulecad/gears` takes them. Each gear is drawn as `v.gears` draws it (axis up its z, first tooth on +x; a rack
  along its x, teeth up +y) and its joint is anchored at its centre, along its axis. The check gives the ratio, the
  contact ratio where the axes are and the centre distance (`mesh.centre`: closer than the gears need eats their backlash, and past it they jam; further adds backlash), the room under the tips (`mesh.tipClearance`, which shifted pairs lose),
  each placed between the two axes, and measures the pair from its drawn teeth (`mesh.backlash`, `mesh.interference`,
  kept in `.cache/gears/`); `--sweep` turns the train and looks for teeth that touch. The centre distance is said
  across the axes, so the check also finds each gear's teeth in its drawn parts (the points on its tip circle, a rack's
  on its tip line) and says how much of the two faces meet along the driver's axis (`mesh.face`, "faces overlap X of
  Y mm", Y the narrower face): 80 % or more passes, 50 to 80 % warns, under 50 % fails, as a gear anchored at the
  wrong height or on the wrong step of a compound gear would. This overlap rule covers spur, internal and rack meshes;
  worms and bevels are placed by their own checks. Both gears' axes sit on
  one part, or on parts held still; planets on a carrier are a `planetary`.
- **Worms and bevels:** `"worm": true` (or `{ "diameter", "hand", "flanks", "overhang" }`) in a mesh makes the
  driving joint a worm and this one its wheel, `teeth` [starts, the wheel's], the axes crossed at right angles; the
  check says the ratio, whether it locks, and the centre distance. A worm is drawn to print standing, the flank of its
  thread that faces down laid back, so the check also says which flank drives and its contact ratio (`worm.flanks`):
  give the mesh the `"flanks"` (`"standard"` for the full thread) and `"overhang"` the object gives `v.gears.worm`,
  where it gives any. `"bevel": true` makes the two bevel gears, their axes meeting at the
  shaft angle; the cones must share their apex (`mesh.bevel`). Both follow in phase, so `--sweep` turns them clean.
- **Planetary gearboxes:** `"planetary": [{ "sun": "sun", "carrier": "carrier", "ring": "ring", "planets": ["p0", "p1",
  "p2"], "drive": "carrier", "module": 1, "teeth": ["sun.teeth", "p0.teeth", "ring.teeth"] }]` names the items. One of
  the sun, carrier and ring is held (no joint, or a fixed one); the one `drive` names turns on its revolute, and the
  third, and each planet on its revolute on the carrier, follow it, in phase. The check says the ratio, each planet's
  centre distance and contact ratio, and fails a planet that can't mesh with the sun and the ring where it is
  (`planetary.phase`: planets go every 360° / n, and (S + R) / n is whole). `planetary()` in `@rulecad/gears` finds
  teeth for a ratio.
- **What holds each part:** in an assembly that moves, every part but the first turns or slides on a joint, or is
  fastened to the first: by a `fasten` where screws do it, or by a fit with `"fastens": true` where pins, a press or a
  clip do (named in the fit's note): `{ "a": "ring", "b": "case", "fastens": true, "note": "Two push pins" }`. A part only placed somewhere is
  said (`assembly.loose`): a ring gear resting on its case would turn with its planets. A fit that fastens does not
  move a part: one fastened only to a part a joint moves (a table to a carriage), but placed where it stands, stays
  there in every pose and its mass is not carried, so it is said by name (`assembly.fastened`). Place it on the moving
  part by an anchor or an address (`"at": "g1-carriage-1.top"`).
- **Onto a shaft:** `{ "a": "arm", "b": "crank", "engage": "arm.thick" }` checks that a part slid onto a shaft, a pin or a
  peg goes that far onto it along the joint between them (`fit.engage`), not just against its end: an arm resting on
  a shaft's end touches it face to face, as a seated one does, and nothing overlaps either way, so only this tells
  them apart. It looks within `radius` (10 mm) of the joint's axis.
- **Loops:** each item has one joint to its parent. Where parts join in a ring (two links between the same two
  parts), let joints place every part, then name the meeting that closes the ring in `loops`. The check measures it
  in every pose: `"loops": [{ "a": "link_l.top", "b": "mount_l.axis", "label": "Left pivot lines up" }]`. Its anchors
  must meet within 0.01 mm (or `tolerance`), with their axes lined up.
- **Poses:** `"poses"` names sets of values. `"pose"` names the one that previews, links and the display show (by
  default, the first). `cad check` checks every pose. What is the same in every pose is reported once; the rest is
  reported under the pose's name. `--pose open` checks, previews, shows or links one pose. A fit that only makes
  sense in some poses names them: `"poses": ["folded"]`.
- **Sweeps:** `cad check <project>/<assembly> --sweep` moves each joint that doesn't follow another through its
  range (`--steps 24`, from the pose, the other joints held still). It names where parts collide or a loop comes
  apart: "sweep lid, -180 to 0° in 24 steps: -180 to -165°: lid.body hits hinge.pin". `--sweep lid` sweeps one joint.
- **Links:** an assembly's link carries its joints. The page shows a slider for each joint, a button for each pose,
  and a quick look for parts pushed into each other when you let a slider go. The quick look can miss parts that cross
  without a corner going in, so `--sweep` is the real check.

### Motors

An item can be a motor instead of a printed object: `{ "id": "drive", "motor": { "model": "nema17", "drives": "elbow" }, "at": […], "rotate": […] }`. It comes from `@rulecad/motors`, is bought and not printed (a reference, in the assembly but never on a plate), and its anchors (`shaft`, `tip`, `face`, `horn`, `hole1` …) work in joints like any other. `set` changes a figure (`{ "holding_torque": { "value": 0.5, "kind": "measured", "source": "…" } }`), `speed` is the motor's speed (rpm), `margin` how many times over the torque must be (2 by default), `duty` the share of the time it runs. Each is a number or an expression in the assembly's names, and each is held to its range when the assembly is read: `speed`, `margin`, `current` and `deflection` above 0, `duty` above 0 and up to 1, a lead screw's `lead` and `diameter` and a belt's `teeth` and `pitch` above 0. One out of range is refused by its file and field (a figure as written fails the `schema` check), rather than worked into a nonsense finding.

- `"drives"`: the joint it turns, a revolute. The viewer's slider moves in a stepper's steps; a servo brings its range. Whatever follows that joint through a `mesh` or a `planetary` moves with it. `motor.axis` fails if its shaft isn't on the joint's axis.
- What a motor lifts is counted for you: the weight of every part it moves, as drawn (the printed parts by their volume and the project's material, the bought parts, a motor among them, by the mass their rules give), under gravity, which is down (`-z`) unless `"gravity": [0, -1, 0]` says otherwise (a direction: all three naught is refused), and the task's `payload` at its tool. `"loads"` at the top of the assembly add what is not drawn: `{ "mass": 0.2, "at": "forearm.tip" }` (kg, a mass carried at an anchor, whose torque at each joint comes from where the pose puts it), `{ "joint": "elbow", "torque": 0.5 }` (N m) or `{ "joint": "slide", "force": 12 }` (N), each torque or force added the way that makes it worse. Declare only what the drawing leaves out (the payload, a cable's drag): a mass declared for a part that is drawn is counted twice. A mass declared at the task's tool is taken to be its payload, so the two are counted once. The check runs the motor through its range and reports the worst, and each motor finding says what it counted (`counted: the parts' own 605 g, 10 g of payload, gravity down`, and `values.counted`).
- A compound planetary is a `planetary` with `"output": { "ring", "planet", "teeth" }`: a second ring on the planets' second step, following them in phase.
- The working figures these checks rest on where no rule set gives one (the torque margin of 2, a belt's 0.95, a lead
  screw's friction and flank, the mount's margin, a servo's 0.7 A, 0.7 of the motors' acceleration for a task's plan)
  are in three tables, each figure with its rule, kind, source and date, as `FASTEN` is for the fasten checks:
  `MOTOR_CHECK` (lib/motors.mjs), `LOAD_CHECK` (lib/loads.mjs) and `POWER_CHECK` (lib/power.mjs). A finding that rests
  on one names it in its refs (`--json`: `"figures": ["MOTOR_CHECK.margin"]`); give the drive its own figure (its
  `margin`, its leadscrew's `friction`, a servo's `duty`) to replace it.
- `motor.torque`: what reaches the joint through the gears, against the load: a fail under 1 times, a warning under the margin. It says what its figures rest on. Its `values.available` and `values.needed` are in the joint's own unit, `values.unit`: N m about a revolute, N along a slide (a lead screw's or a belt's force); `values.shaft` is the torque at the motor's shaft.
- `motor.accel`: how fast the motor can speed up what it moves, from the same weight: the inertia of the parts and the payload reflected to the motor's shaft through the gears (divided by the ratio squared and the train's efficiency), plus the rotor's, against the torque left once the weight and the declared torques and forces are held. A revolute's is in °/s²; a slide's in mm/s², its mass through the lead's mm per radian (m (lead / 2π)², the usual motion-sizing figure), with gravity along the travel. It fails when the load leaves no torque at all (the joint stalls). Where one motor turns joints in series (a shoulder and, through the same train, the elbow on it), a mass beyond both is counted by how fast it moves round both, so a forearm swings round the shoulder as well as the elbow; a planet's orbit round its sun counts the same way. A motor whose rule set gives no `rotor_inertia` is a warning that names the motor and the figure: the acceleration is given as a ceiling (`values.atMost`, with `values.alpha` null), as the rotor would only add to what it turns, and not at all where the load is under 1 g cm² at the shaft, as the rotor may then be most of it. A task's `task.time` reads it, and is left out while a motor's rotor is unknown: it plans the task's moves at 0.7 of the worst acceleration the motors give at the tool (`values.accel`; the task's own `accel` where it gives one), and `cad machine` writes that same figure into the machine description, worked out there too, so it does not depend on a check having run. `cad machine` refuses an assembly whose motors stall, naming the joints. `motor.speed`: how fast it moves and how long its range takes. Stages pass on `stageEfficiency` of the power (0.95 a mesh, an estimate).
- A stepper's torque at speed is worked out at its driver's supply: the volts of the assembly's bought supply item (`supply-12v`, `supply-24v`), or 24 V where it has none. A stepper's torque is flat to its corner speed, 60 V / (2 L I × full steps a turn), and falls as one over the speed past it, so a 17HS4401 at 300 rpm gives 0.269 N m at full current on 12 V against 0.283 on 24 V. `motor.torque` says the volts and the rpm it read (`values.supply`, `values.rpm`).
- `"have": true` on a motor or bought item marks it as in hand: `cad list` lists it under `Bought, in hand`, apart from what is to buy (and leaves it out of the bought cost), the kit's `buy.csv` gives it the kind `in hand`, and its build page a table of its own. A printed item is refused.
- `motor.holds`: with the power on (holding torque, or stall torque) and off (detent torque, a built-in gearbox's friction, a worm that locks, gears under 50% efficient, or `"brake": "a ratchet and pawl"` on the joint). Dropping with the power off is a warning: it may be what you want.
- `motor.mount`: the part a motor is fastened to (a `fasten` into the motor, or a fit that `fastens`), read as drawn: how thick it is at the screw holes against the screws' size, the screws' engagement in the motor's tapped holes (the screws as bought: their length past the plate, held to the motor's `mount_hole_depth`, at least one diameter, `engagement.steel`, or it fails; a motor item's `"screw"` may name a whole screw, `"M3x8 cap"`, to check that one), and the screws' bearing on the plastic under the motor's full torque. Its screws are counted in `cad list` and `cad order` (at the length sold that stays in the motor's thread, with the tool that turns them: a hex key in a cap screw, a socket or spanner on a hexagon head, `"M3x8 hex"`). Then the whole part bent, by FE on the part as drawn (cubes, two across the plate at the screws): the motor's weight at its centre, along `gravity` in the pose it's checked in, and its full torque (the larger of its working and holding torque), both carried into the plate where the screws clamp it. The part is held at the joint that carries it, if one does; else where it meets the printed parts it's fastened to that sit below it; failing both, on its lowest face. It reports how far the shaft's tip moves (against the driven joint's seat, where that is on the same part, since the two move together), against the printer's `fit` clearance (or the motor's `"deflection"` in mm), and the peak stress against the material's `strength`; under 2 times either fails, and says what fixes it: the plate thickness that would do (bending goes with its cube), ribs, or how much stiffer a material would have to be. Cells this coarse read a plate 10 to 20% stiff, and the stress is read at the plate's surface (`@rulecad/fea`'s surface stress), about 5% low on two cells across; it's an estimate, said as one. Kept in `.cache/mount`.
- `fea.slow` (a note, at info): the FE of a motor's mount, a joint's printed clips (`joint.moment`) or a link (`link.deflection`) took the slow way. `@rulecad/fea` pads a grid with an odd count of cells along a side so that it solves in seconds, but a grid whose sides halve only once or twice (50 cells halves to 25) still ends in a large grid solved directly. The note names the part, the grid the solver stopped at, and what sets the cells: the joint support's `"cell"` for clips, `"linkCell"` for a link.
- `motor.heat`: the motor's case against the softening point of the material the project prints in. Too hot says the current to set the driver to; the motor item's `current` set to it is read (the maker's rise at rated current, scaled by the current squared, as the heat is), so the check then passes.
- A `"shaft": true` fit (or `"press"`) between a motor and what it drives reads the bore from the part as drawn: that it's on the shaft (`shaft.seat`), that its flat is there (`shaft.flat`; the shaft turns to meet it, so where the flat faces doesn't matter), how much of the flat it grips (`shaft.grip`), and, pressed on, the hoop stress in the hub (`shaft.hoop`). `"slide"` holds the bore to a slide fit as printed (`shaft.slide`): the drawn gap less half the printer's `hole_comp` must leave the shaft clear, as a part printed in place needs, since it can't be pressed on.
- `cad preview --check` of an assembly with a motor writes `<assembly>-check.png`: the same six views, with a label at each joint the motor's torque passes through (what reaches it, and at the loaded joint the margin and whether it holds unpowered). The rest view never carries them.
- `cad preview` of an assembly with a motor draws each one at work beside the picture, as SVG: `<assembly>-<motor>-curve.svg`, its torque against speed at the output with the load and the working speed marked, and `<assembly>-<motor>-train.svg`, the torque from its shaft through each stage to the joint with the load, against what the load needs there, and whether it holds with the power on and off. The numbers are the check's.

### Beams

A frame is beams and the joins between them, every beam a profile from a rule set and every join declared, so its
drilling, screws and stiffness follow. [The frames guide](https://jonibach.github.io/rulecad/docs/building-frames/)
walks one from a spec sheet to a checked box; this section is the reference. In commands:

| Command | What it does |
|---|---|
| `cad rules draft profile <name>`, `cad rules check <name>`, `cad rules draw <name>` | A profile from its spec sheet, checked and drawn (Models from elsewhere, above) |
| `cad measure <beam.stl> --profile <name>` (or a DXF) | A profile from the maker's model or a DXF of its section |
| `cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0` | A beam placed by its ends |
| `cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120` | Two beams joined (Joins, below) |
| `cad new <project>/<assembly> --assembly --frame box --inside 300,300,350 --profile 2020-misumi-hfs5` | A generated frame, expanded and checked as it is made (A frame from a size, below) |
| `cad set`, `cad move`, `cad remove` | A frame's fields, a beam moved by its ends, a beam taken out (refused, naming them, while joins use it) (Projects and assemblies, by command, above) |
| `cad frame <project>/<assembly>` | A generated frame's beams and joins (`--expand` writes them out; `--size` chooses the lightest profiles) |
| `cad check <project>/<assembly>` | The joins, screws and nuts, then the frame solved: `frame.deflection`, `frame.stress`, `frame.buckling`, `frame.rack`, `frame.tip`, `frame.frequency`, `frame.square`, `frame.heat`, `beam.printable`; `--sweep` slides each guide through its travel |
| `cad list`, `cad beams` (`--jigs`), `cad order`, `cad plates`, `cad kit` | The cut list and what to buy, a sheet per beam and the jigs, the build from bars to a square frame, the printed parts on plates, and all of it in one folder (Building it, below) |
| `cad measured <project>/<assembly> frame.square.<bay>=<mm>` | A squared bay's diagonal difference, measured; the joint rig's and the beam coupon's figures the same way |

Guides (rails, V-wheels, rods, a printed slider, a lead screw) put motion on a beam: Guides, below.

An item can be a beam, a length of an aluminium extrusion, a tube or a bar from `@rulecad/frames`:

```json
{ "id": "x1", "beam": { "profile": "2020-misumi-hfs5", "length": 300 }, "from": [0, 0, 0], "to": [300, 0, 0], "roll": 0 }
```

- `"profile"` names the profile (`2020-misumi-hfs5`, `profile-4040-item-8`, or a set in this workspace's `rules/`).
  `"length"` is mm from end `a` to end `b`, a number or an expression (`"x1.length"`). Placed by its ends, the length
  may be left out: it is the distance from `from` to `to`, and a length that disagrees with them is refused with both.
  `"material"` names a material set in place of the profile's alloy. `"printed": true` makes it a printed part
  (`@rulecad/frames` printed beams): drawn solid, weighed on `cad list` by the plastic its walls and infill lay, laid
  on a plate as it prints by `cad plates`, off the cut list. `"printed": { "pose": "standing", "walls": 4, "infill":
  0.6, "end": "nut" }` says how it prints; a tapped end becomes a heat-set insert (or a captive nut). The printable
  profiles (`2020-printed` and its sizes) print lying down; another profile prints standing up, and its findings say
  so where it cannot lie down. Standing up, a metal profile's tapped end takes its screw in its bore's place (an
  insert, or with `"end": "nut"` a captive nut: MISUMI's 2020 takes an M3 nut), and a printed beam in its place is
  drawn with its ends' fixings cut in, so a screw into its end is followed into them. A foot under it names that
  thread (`"fitting": { "kind": "foot", "profile": "2020-misumi-hfs5", "thread": "M3" }`); a screw of another thread
  into a printed end fails `fasten.end` and names the thread to use. EXAMPLES chapter 17 prints a whole case so.
- Placed by its ends, end `a` is at `from` and end `b` at `to`; at roll 0 its top faces up (+z), or +y when it stands
  upright, and `"roll"` turns it about its own axis, in degrees. Or place it with `at` and `rotate` as any item, in its
  own frame: end `a` at the origin, the beam up +z, its top +y. The face names and a picture are in the
  `@rulecad/frames` README ("Face names in an assembly").
- A beam is bought: drawn faint, never on a plate, on `cad list` by profile and length (`2 × profile-2020-misumi-hfs5
  x 300 mm  a beam  150 g each`, weighed by the maker's mass per metre where the sheet gives one), and in the overlap
  check by its envelope, a plain box less any V tracks along it. `cad check` says each beam's mass beside the sheet's, and warns of a length
  longer than the profile is sold in. Its numbers are values: `x1.length`, `x1.width`, `x1.height`, `x1.mass`.
- `"ops"` lists the operations on it, each placed by an address on the beam and dimensioned from end `a`: `cut`,
  `mitre`, `tap`, `access`, `drill`, `counterbore`, `pocket`, `notch` and `deburr`. `{ "op": "tap", "at": "a", "thread":
  "M5" }` taps end a's bore; `{ "op": "access", "at": "top@-10", "thread": "M5" }` drills a hole for an M5 screw's key 10
  mm from end b; `{ "op": "mitre", "at": "b", "angle": 45, "about": "top" }` mitres end b, the length then measured on
  the long side. Numbers may be expressions. Each is cut into the beam's solid (a mitre into its envelope too), and
  `cad check` reports its findings as `beam.op` (a hole into a slot's lips or across a tapped thread, a tap deeper than
  the bore, a hole too near an end) and thread engagement in the alloy. What each takes is in the `@rulecad/frames`
  README ("Operations").
- `cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0 [--roll 90]` adds one.

Every beam has addresses, taken wherever an anchor is: an item's `at`, a joint's `parent` or `child`, a `loop`, a
fit's `a` or `b`, a fit's `access`, and a load's `at`.

| Address | Where |
|---|---|
| `x1.a`, `x1.b` | The middle of each end, its z out of the end |
| `x1.a.1`, `x1.b.2` | A bore in an end |
| `x1.top`, `x1.top.2` | A face's first and second place (a slot, or the face where it is closed), at the middle of the beam |
| `x1.top@120`, `x1.top@-20`, `x1.top@50%` | 120 mm from end `a`, 20 mm from end `b`, half way along |
| `x1.top.2@120` | The second slot of a face that has more than one |

A face's anchor has its z out of the face and its x along the beam toward `b`. An item placed at an address
(`{ "id": "plate", "object": "plate", "at": "x1.top@50%" }`) puts its own origin there, its z out of the face and its
x along the beam, turned by its `rotate` in that frame; it moves with the beam. A distance past either end is refused
with the beam's length: `"top@320" is past the end of profile-2020-misumi-hfs5 x 300: it is 300 mm long`. In a fit, an
address stands for the faces near it, as `item@anchor` does (`"within"`, 10 mm by default).

**Joins.** `"joins"` says how beams are held to each other. Each names an end of one beam (`a`), a place on another
(`b`: a face with a distance where a's end meets it, or an end for a splice, a mitre or a corner) and its kind:

```json
"joins": [{ "kind": "blind", "a": "y1.a", "b": "x1.back@120" }]
```

- A join puts its operations on both beams before they are built, so they are on the cut list and the sheets: a
  `blind` join taps the end of `a` (`tap M5 x 18.5 at a`) and drills an access hole across `b` from the opposite
  face (`access Ø5.3 at front.1@120`), sized for the key of the join's own head (an M5 button head's 3 mm key), and
  an `end-tap` join drills a clearance hole right across `b` instead. A beam's own operation at the same place, written
  either way (`front@120` or `front.1@120`), is the same hole, not a second one.
- Its screws join `"fasten"`, so they are followed, checked and counted as any fasten's are (`1 × M5x12 button` on
  `cad list`). A blind join's button head sits inside b's slot under its lips; an end-tap's cap head sits on the lips
  of the slot across b. `fasten.seat` holds the head to the slot (wider than the opening, and inside the slot, no
  wider than the cavity and no taller than the room under the lips), `fasten.end` takes the thread tapped in a's end
  bore, and `fasten.access` follows the key through the access hole. `"screw"` names another screw (`"M5x12 button"`).
- A `mitre` join (`"b": "y1.a"`, an end) cuts both ends at the angle that halves the corner, about the face the corner
  lies in, each beam's length on the outside of the corner, worked out from where the two beams are (both placed by
  their ends). Its corner key or plate comes later.
- Printed fittings are sized from the project's plastic (`material` in project.json): `pla` and `petg` by name.
  Another plastic is read from its own rule set (`rules/abs.json`), which must give `strength`, `modulus` and
  `density`; where there is none, the build is refused by name.
- A `bracket`, `gusset` or `splice` join with `"fitting": "printed"` adds its printed fitting from `@rulecad/frames`
  (its README, Printed fittings) as an item of its own (`y1-x1-bracket`), placed from where the two beams are (both
  placed by their ends), and a `fasten` for each leg or arm into its beam's slot, with the slot nut the fitting was
  drawn for. So the screws are chosen, checked and counted like any fasten's (`2 × M5x12 cap` and their slot nuts),
  the fitting's grams are on `cad list` under Printed, and `join.stiffness` takes the fitting's own bending stiffness
  by finite elements in place of the estimate (its twist stays an estimate). `cad check` says the fitting's own
  findings of it: `fitting.margin` at its named load, `fitting.screw` (the length sold it was thickened for),
  `fitting.stiffness`, `fitting.mass` and the rest (@rulecad/frames' README lists them).
  - A bracket goes on the side of a with more of b, its base leg on b's face and its upright on a's face that looks
    along b; refused by name where its leg would run past b's end there.
  - A gusset lies on a face of each beam that looks the same way, in one plane: an L at a corner, a T where b runs
    on both sides of a; refused where its arm has no room. Which face follows from the beams' directions; `"face"`
    names the other one of b's two faces square to a (the L turned over), so it can miss a third beam at the corner.
    `"shape"` (`"L"` or `"T"`) asks for one: an L where a T would fit (a generated gantry's top side beams, where a
    T's bar would stand in the moving beam's path), and a T is refused by name where b lacks room on one side or the
    plate is turned over.
  - A splice plate lies across two ends on a face they share.
  - `"brace": true` braces a bracket; `"load"` (N) is the design load it is sized to about twice the margin at
    (default 100); `"nut"` chooses the slot nuts' kind.
- An item may also be a printed fitting by itself: `{ "id": "br", "fitting": { "kind": "bracket", "profile":
  "2020-misumi-hfs5" }, "at": "x1.top@130", "rotate": [90, 0, 0] }`. It is a printed part, joined and cut by Manifold
  where the workspace has it; its anchors `b1`, `a1` (and `b2`, ... on a plate) lie on its screws' axes for a fasten's
  `at`. The overlap check measures its body without its tongues, which stand in the slots.
- The printed parts for panels, doors, beams' ends and services are fitting items too (@rulecad/frames' README,
  Panels and doors, Ends and feet, Services): `"kind"` is `panel-clip`, `panel-corner`, `slot-cover`, `panel-edge`, `gasket-strip`,
  `hinge`, `handle`, `latch`, `magnet-catch`, `end-cap`, `foot`, `levelling-foot`, `castor-plate`,
  `stacking-foot`, `nut-carrier` (a printed block that slides in a slot holding a hex nut or a heat-set insert: `"face"`,
  `"thread"`, `"holds"`, `"load"`; the nut it holds goes on the list) or `rail-jig` (`"rail": "rail-mgn12"`), with the model's own options (`"sheet": 3`, `"length": 200`). A hinge is two items, `"part":
  "frame"` and `"part": "door"`, and a levelling foot's pad is `"part": "pad"`. An end part goes at the end's address
  (`"at": "x1.a"`); its anchor `b1` is its screw's, and its `ops` say the tap the end needs. In a mechanism, hold it
  as anything else is held: a foot by a `fasten` of its screw into the beam (`{ "screw": "M5 cap", "through": ["foot1"],
  "into": "p1", "at": ["foot1.b1"] }`, the beam's end tapped as its `ops` say), and an end cap by a fit that fastens,
  its pegs standing in the beam (`"overlap": "allowed"`). The overlap check measures an end cap without its pegs, which
  stand in the beam, and an in-slot panel edge or a slot cover by what stands above the face alone: the rest lies in the
  slot by design.
  A panel item (below) holds its sheet with clips; a panel corner or an in-slot edge is placed by hand as an item.
- A `bracket`, `gusset`, `splice`, `hidden` or `anchor` join with a bought fitting's set by name (`"fitting":
  "fitting-motedis-bracket-20-b6"`, @rulecad/frames' README, Bought fittings) adds that fitting as an item placed
  where the printed one would go: a reference drawn from its set, listed under Bought with its price. Its screws join
  `"fasten"` into the set's nuts (`2 × M4x8 cap`, `2 × slot-nut-6-motedis-m4-hammer`), so the fasten checks hold them
  as any fasten's; an inner connector's grub screws are part of it, and an anchor connector adds the hole its guide
  needs, drilled across a (on the cut list). `join.stiffness` takes the set's own figures and says what they rest on
  (an estimate in the set, until the joint rig measures it). A set made for another profile size or slot family
  fails `fitting.fit` and places nothing; a set of the wrong kind for the join is refused by name. `"fitting":
  "bought"` alone names the sets there are.
- The other kinds (`cube`, `pivot`, `printed`, and a mitre's key) are checked where they meet and carry their
  stiffness; their fittings come in later releases, and each says so (`join.fitting`).
- A frame's bought fitting is an item too: `{ "id": "cap", "bought": "fitting-motedis-end-cap-20-b6", "at": "x1.b" }`
  (an end cap, a levelling foot, a hinge). At a beam's address it caps the end for `join.end`, and `fitting.fit`
  checks it against that beam's profile: a foot whose stem is not the end bore's thread fails.
- `cad list` prints each bought line's price where its set gives one, and a cost line: the bought items' total (and
  the sets with no price), and the printed parts' plastic at the material's price a kilogram (`pla` and `petg` carry
  one). Fixings and bars are not priced. Swap `"fitting": "printed"` for a bought set and list again to compare.
- `cad check` adds `join.geometry` (the end meets the face square and flush, where `b` says, on the slot's centre line
  where the kind needs a slot: a beam 2 mm off the face fails with `a gap of 2 mm`, and one 5 mm along names the
  address it does meet at), `join.end` (every beam end is joined or capped: an item placed at the end, such as a foot,
  caps it), and `join.stiffness` (the spring each join puts at a's end when the frame is solved, from
  `@rulecad/frames`' `JOIN_STIFFNESS`: every figure an estimate until the joint rig measures it, and the finding says
  which, measured with its date or an estimate).
- `join.drop` predicts the drop of a beam held by one join and nothing else, with a `mass` load on it (on the beam or
  on an item at one of its addresses). A beam that something else also holds gets none: another join, a support or a
  foot on it, or a fasten, a fit or a joint between it (or an item it carries) and a part it does not carry. Where the
  frame is solved on supports it is given (`"frame": { "supports" }`, or its feet), the drop is the frame's own: the
  load alone, with the join's spring, the same figure `frame.deflection` gives for that load alone, and the drop with
  the join held rigid, so the beam the join hangs from bends and turns in it too. Every other join whose spring comes
  from the same rule (another blind join, say) moves with it in that solve, as a figure written back moves them all. Where it is not (no supports said),
  the beam the join hangs from is taken as held along its length, as the joint rig's base beam is clamped to the
  bench, and only where it lies along the bench (its whole length at the assembly's lowest): the drop is then the
  beam's own bending, F L³ / 3 E I, and the join turning on its spring k, F L² / k, and the finding says it takes the
  base beam as held. On any other frame with no supports said the drop is not predicted, and the finding says to give
  them. It is a prediction `cad measured` takes as `<beam>.drop=<mm>`: it finds the join's spring that gives the drop
  read from the same model, solving the frame again at each step of a bisection over the spring (at most 80 solves),
  or from the rig's closed form, k = F L² / (drop less F L³ / 3 E I), and writes it as measured to the rule the spring
  came from. That is the kind's figure in the workspace's `rules/joins.json` (part `joins`, made from
  `@rulecad/frames`' estimates the first time: `blind_bending`, `end_tap_twist` and the rest, for a 20 mm profile), a
  printed fitting's share of its own stiffness by finite elements (`bracket_printed_share`), or a bought fitting's
  `bending_stiffness`. Its sentence becomes what was measured, and where (the joint rig, or the frame by name), and the
  drop goes in its source. A drop no more than the beam gives with the join rigid is refused, as is one more than the
  join could give a million times softer, and a refusal of any value writes nothing, not even the joins set's first
  copy. A spring is the same in every frame: measure it on the joint rig where you can, as a frame's own drop rests on
  everything else the frame's solve assumes too. The joint rig in `examples/bench/projects/benchmarks` (MEASURE.md,
  rows 34 to 37) is built for it, and also measures a slot nut's hold along its slot, written to the nut's own set as
  `hold_along`.
- `cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120 [--screw "M5 button"] [--fitting printed]`
  adds one.

**The frame solved.** `cad check` solves an assembly that has joins (or a `"frame"`) as a frame of beam elements
(`@rulecad/fea/frame`) and reports these findings:

- `frame.solve` says what the model holds: the beams, the nodes (each beam is cut where a join, a mounted item, a
  load, a named point or a support meets it), where it is held, the poses solved, and each join's spring with what
  it rests on. A join puts the end of `a` on a node at `b`'s axis through a rigid link (the end stands half `b`'s
  width off that axis) and its spring (`join.stiffness`) at that end. It is held where `"frame": { "supports": {
  "z1.a": "pinned", "z2.a": "fixed" } }` says (an empty `"supports": {}` is refused by name: it names nowhere the
  frame is held); else at the beam ends a foot, levelling foot, castor plate or
  stacking foot (printed or bought) is fitted to (one placed by a point, not an address, at the beam end nearest it
  within 50 mm, `frame.reach`); else at its lowest beam ends. Feet and lowest ends are pinned: held
  from moving and free to turn, as a foot stands on a floor. Where lowest ends pinned would leave the frame free to
  move (two posts and a rail leaning over out of their plane, a beam on the floor rolling with a post on it), a beam
  lying with both ends lowest rests on its face (held from twisting about its length) and a beam standing on its
  lowest end stands on its end face (fixed). That guess is a support nobody gave, which holds the frame where pinned
  feet would leave it free (the portal tipping over out of its plane, below), so `frame.solve` warns: it names the
  freedoms pinned feet would leave (`refs.free`) and the ends held in their place (`refs.guessed`), says that every
  sag, rack, buckling and frequency figure rests on them, and asks for feet or `"frame": { "supports" }`.
  `frame.rack`, `frame.buckling` and `frame.frequency` each say they rest on the guess (`refs.guessed`). Lowest ends
  guessed and left pinned (a frame they hold) are a guess too: `frame.solve` warns that nothing says where the frame
  stands, names the ends (`refs.guessed`) and asks for feet or supports. Beams no support holds through joins are left out by
  name, and so is what is mounted only on them, as not weighed (`refs.off`). A beam that rides a moving joint (a
  gantry's cross beam on its carriages) is a load on the frame, named as riding (`refs.riding`), not part of it;
  lying across two parallel beams at one level (a gantry's beam on its two side beams), its weight is shared between
  them by the lever rule, though its joint is on one, and `refs.riding` gives each share. Where part of the frame can
  move with nothing resisting it (a frame in one plane on pinned feet sways out of that plane; a beam pinned at both
  ends spins on its own axis) and its loads do not move it that way, it is held there for the sag and the stresses,
  and `frame.solve` says how it moves there (`refs.how`: "the frame tips over along y" where its top moves across
  and its feet stay, "x1 spins on its own axis" where a beam only turns) with the freedoms that show it
  (`refs.held`); `frame.rack` then warns that a push that way finds it
  free. The modes and buckling count it free: `frame.frequency` gives a lowest mode of 0 Hz and warns, and where
  the frame's squeezed beams lean it that way (a portal on pinned feet), `frame.buckling` fails it as tipping over
  before anything buckles, at a factor of 0 (`refs.tipped`).
  Loads that would move it that way leave the frame unsolved, with the freedoms named.
- The loads: each beam's own weight (its sheet's mass per metre), each item mounted on a beam (its mass at its
  centre, as a force and a moment at the node where its chain of mounts meets the beam; a riding beam's sheet weight
  at its middle the same way) and each `mass` in `"loads"`.
  A mass on a moving joint mounted on a beam, such as a carriage on a guide, is solved at each end of its travel
  and at its quarters between (`frame.sweep`, 4 steps), at every named pose and as drawn; the worst is named. A
  carriage's worst place for the sag at a point off a span's middle lies between the point and the middle, which
  the ends alone miss. Two or more such joints are also swept together (`frame.together`, 32 poses at most):
  every combination of their places where that fits, else of their ends and middles, else all at one share of
  their travel at once, so a carriage at the middle of a beam that itself stands at the middle of its travel is
  found. `frame.solve` says which way they were combined (`refs.together`).
  Each `"loads"` entry on a joint (a force on a slide, a torque on a hinge) and a belt guide's push at its
  carriage's acceleration is carried through the joint, held by its motor, into the beam the joint's chain is
  mounted on: a slide's force along its axis through the joint's place, as a force and its moment at that node, a
  hinge's torque as a moment. Nothing says which way such a load acts, so each pose is solved with them one way and
  then the other (`as drawn, joint loads +`, `... joint loads -`), and `frame.solve` names them (`refs.onJoints`).
  A belt's share of its carriage's own weight along the travel is that weight, already on the frame, and is not
  counted again.
  A motor that drives a joint mounted on the frame, the motor itself mounted on a still beam, adds two more:
  - Stalled against a hard stop at each end of the travel, it pushes (or turns) with its holding torque through
    its gearing: a lead screw's 2 pi T efficiency over its lead, a belt's 2 T over its pulley's pitch diameter. The
    stop at the joint's place and the motor's mount take that push equal and opposite, along the joint's line, so
    only the frame between them is loaded (cases `<joint> at <end>, <motor> stalled against its stop`,
    `refs.stalls`). A NEMA 17's 0.59 N m through an 8 mm lead screw at 57% pushes 266 N.
  - Turning a hinge, the torque it turns the arm with (its most at its working speed, through its gearing) is held
    at its own mount, one way and then the other, as a joint load there.
  A motor that rides on what it drives, or is on no beam, is named as not weighed on the frame.
- `frame.deflection`: the sag at each load's point, at each place in `"frame": { "points": ["x2.top@50%"] }` and
  along every guide's travel, with the joins' springs and with the joins rigid, and the load's own share. The first
  rests on the joins' springs, estimates until the joint rig measures them, and the finding says so (`refs.restsOn`:
  `estimate` while any join's spring is one, even where the springs change no figure; `measured` when every join's
  is; `beams` with no joins); the rigid figure is the least the sag can be. The limit is a rail's own parallelism
  under a guide, else `"frame": { "limit": 0.2 }`, else the task's accuracy, else the beam's span over 360. Over it fails.
  Every beam is held to its own span over 360 too (or `frame.limit` where given; never the task's accuracy), by its
  worst sag anywhere along its length (each element's stations, not only its ends and joins), loaded or not: each beam
  over it fails, and where none is, the beam nearest its limit is said as the one pass. That sag is the beam's own
  bending, measured from the line through where it is held (its supports, and its joins to beams that reach a support
  without passing through it), so a short beam hanging from the middle of a long rail is not failed for the rail's
  sag; a beam held at one end only keeps its tip's whole drop, whatever hangs from it. A 3 m rail of MISUMI 2020 held at its ends sags about 9.96 mm on its own weight (Roark, table 8.1:
  5 w L⁴ / 384 E I), against 8.33 mm, and fails.
  A sag is given in mm to three places, or to three figures under 0.1 mm (0.00123 mm, 0.000352 mm). Where a beam of
  the frame is drawn printed, each sag is given after creep too: the frame solved again with the joins' springs, each
  printed beam bending as if at half its modulus (`PRINTED_DEFAULTS.creep_modulus`, an estimate), under every case but
  a motor stalled against its stop. The worse of the two is held to the limit, and the finding says so, 'after creep
  (estimate)' (`values.creep`, `refs.creep`). A printed 2020 cantilever 150 mm long with 4 kg at its middle sags 0.273 mm
  at first, within its 0.417 mm, and about 0.546 mm after creep: it fails.
- `frame.stress`: the largest stress in each beam (axial and bending, from the section moduli) against its alloy's
  strength, and the bending moment at each join against what its printed fitting takes (its design load at its
  screw's distance from the corner, times its margin by finite elements). Under 2 times warns, under 1 fails. A join
  with no strength in the kit (blind, end-tap, a bought fitting) has its largest moment said.
- `frame.buckling`: each beam in compression against Euler's load with both ends pinned, and the whole frame's first
  buckling factor with the joins' springs (each beam cut in four). The first rests on the beam's ends being held from
  moving sideways (a braced bay, fixed feet); a post of a frame free to sway on pinned feet buckles sooner, and the
  second, the whole frame's factor, is the figure that takes that in (`frame.euler`).
- `frame.rack`: each way across the frame (named by the world axis it is nearest), a side push at its top, shared
  among the top corners of its bays, and the sway it causes, with the joins' springs and rigid, as a stiffness in
  N/mm. The push is `"frame": { "rack": { "load": 100 } }` in N, else 20 N (`frame.push`, an estimate: a hand
  steadying it). The limit is `"rack": { "limit" }` in mm, else the task's accuracy, else the height over 400. Then
  each change is solved, in the best open bay that way alone and in every open bay that way: gussets at the bay's
  corners (the gusset join's bending added to each corner join's spring in the bay's plane), one diagonal brace (a
  bar of the bay's lightest beam's section, pinned at both corners), and a 3 mm acrylic panel. Each gives its
  stiffness and how many times the open frame's it is. Over the limit it warns, naming the cheapest change that
  brings it under, in the order gussets, brace, panel, one bay before every bay (`frame.order`), and names it in
  `refs.advise` (null where the frame stands within its limit). Where bracing every
  bay that way makes it ten times stiffer or more, the text calls the open stiffness low: the open bays hold the
  push by their joins' bending alone. A bay is four beams round a rectangle in one plane, each neighbouring pair
  joined to each other or both joined to one beam at one place (the top of a corner-post box, whose rails join the
  posts); its corners are the nodes where their axes cross.
- `frame.tip`: whether a frame standing free tips over. A foot stands on a floor, which pushes it up and never pulls it
  down, but the solve holds each foot both ways, so no sag or sway says a frame would fall. This check takes what the
  feet give the frame summed, forces and moments (a fixed foot's moment is the floor pulling one side of it down too),
  which is its weight and what it carries whatever the joins' springs, and takes moments about each edge of the
  outline round its feet seen from above, each foot at its beam end's axis (a pad standing wider only holds it more).
  Under its weight alone, in any pose or case, a load that turns it over an edge fails, naming the feet it lifts and
  how much more its loads turn it than its weight holds it, in N·mm (`values.beyond`).
  Then each way `frame.rack` pushes it, both senses, the least push at the top that tips it: under `frame.rack`'s
  push (`"rack": { "load" }`, else `frame.push`, 20 N) it fails, naming the feet it tips over (`refs.on`), the feet
  that lift (`refs.lifts`), the push's turn and the weight's hold in N·mm (`values.overturning`,
  `values.restoring`), the push's height above the feet (`values.arm`) and the push that tips it (`values.tips`);
  else it passes with the same figures. A 2020 box 200 x 200 x 940 weighs 24.8 N and tips at
  24.8 x 90 / 930 = 2.4 N. `frame.rack` gives that push beside its sway (`values.tips`). A frame held where
  `"frame": { "supports" }` says is taken as bolted or clamped down, both ways, and is not checked: `frame.tip` says
  so (info); give it feet to have it checked standing free. Feet in one line (a portal) tip over the ends of the
  line; across it only their pads would hold it, which the model does not have, and `frame.tip` says so (info).
- Each foot under the frame (printed or bought) is judged at the load the frame puts on it: the largest downward
  reaction at the support it stands on, over the load cases, each alone and with `frame.rack`'s push at the top each
  way and both senses (the push `frame.tip` tips it with), with the joins' springs or rigid, the larger. Its
  `fitting.margin` names the support, the case and the push that governs (`refs.support`, `refs.case`, `refs.push`)
  and its built `load` and `margin` follow it. A foot placed by a point stands on the support nearest it within 50 mm
  (`refs.matched`, how far off); farther, it holds nothing up and says so, judged at the default load. A printed foot
  is judged by its own model; a bought levelling foot against its rule set's `allowable_load` (`fail` over it), and
  where the set gives none it warns that the foot is not judged. Where the push tips the frame over, the solve still
  holds the lifting feet down, so the figure on the others is the least they carry as it falls. Frame sizing does not
  weigh the feet: its `frame.size` text says so.
- A panel (not a door) on a bay of the frame is a shear web in the model: one diagonal bar across the bay, free to bend
  at both corners (a ball at one, pinned at the other, so it carries no twist and nothing in it spins free when the
  modes split it into pieces), as stiff along it as the sheet in shear in series with its clips' grip. The clips' grip
  (`frame.clip`, 200 N/mm a clip) is an estimate, and `frame.solve` says so; the panel's weight goes to its bay's
  four corners. A panel whose beams make no bay is no web, and its weight is spread along those of its beams in the
  frame, an equal share on each (`refs.laid`).
- `frame.frequency`: the lowest three modes in each pose, the worst named, with each beam's own mass and every
  carried item's and load's mass at the node it is carried at (its rotary inertia about that node is left out), with
  the joins' springs and rigid. Against what the machine excites: each stepper's full-step rate at its working speed
  (a mode within 20% of it, `frame.band`, rings while the motor runs at that speed: a warning), and the task's moves
  (a move ramping to the task's speed at its accel, else at the acceleration its motors are planned at (`task.time`), else 500 mm/s², shakes the frame at about one over the ramp's
  time; the lowest mode under twice that warns, under it fails). A warning says how many times the stiffness would
  lift the mode clear, or as many times less mass. With no stepper and no task it is information. This is
  `assembly.frequency`'s question asked of the frame: that finding estimates a machine's arm from its tool's
  stiffness, this one solves the frame it stands on.
- A printed beam in the frame (`"printed"` on its beam item, in the plastic its `"material"` names) is solved with the
  figures printing gives it, and its stress is held to its plastic's strength for its pose: along its layers lying
  down, across them standing up (PETG HF: 34 and 23 MPa). `beam.creep` holds its stress, which a frame carries for
  months, to 0.15 of that strength (`PRINTED_DEFAULTS.creep` of `@rulecad/frames`, an estimate).
- `beam.printable`, given `"frame": { "printed": "petg" }` (or `{ "material", "walls", "infill", "pose" }`): each beam
  is tried printed in that plastic, as the kit's printable profile of its size (`profile-2020-printed` for a 20 mm
  square beam; another section stays as it is, by name), lying down (spliced where it is longer than the bed, its
  strength then half the whole beam's, `PRINTED_DEFAULTS.splice_share`) and standing up where it fits the printer's
  height. The frame is solved again with that beam printed and every other as it is, and the beam is held to six
  margins, each 1 where it just holds: every sag the frame checks (each load's point, each named point, each guide)
  and the beam along its length, against the same limits as `frame.deflection`; its stress against its strength with
  twice the margin; the whole frame's buckling with it printed, solved as `frame.buckling`'s second finding is (each
  beam cut in four, in the case that squeezes it most) with twice the margin, or within 2% of the frame as drawn where
  that already buckles under twice its load (Euler's load for the beam alone with both ends pinned is given in words
  only: a post fixed at its foot and free at its top buckles at a quarter of it, and the whole frame's solve takes that
  in; where that solve is not found, the beam is taken free to sway at one end, at that quarter); its stress against
  the creep limit; every sag again with the
  beam's modulus at half (`PRINTED_DEFAULTS.creep_modulus`, an estimate), its sag as it creeps; and where the task's
  moves shake the frame, its lowest mode at twice their rate. The least is the beam's margin. Where the frame as drawn
  already misses a sag (`frame.deflection` fails there in the beams' own material), that is no fault of printing: there
  the printed beam is held to the drawn frame's own sag and 2% more, so it misses only where printing it makes that
  sag worse, and the frame's finding names each such point (`refs.missed`), saying where `frame.deflection` fails too
  and where it does not look: it checks the load points, named points and guides, not each beam along its length. A
  beam that holds says so (pass), with its pose and grams; one that does not says it needs its own material and the
  margin it misses by, `1 / margin`, and on what (info: a design choice, not a fault). A beam drawn printed is tried as
  it is drawn, in its own plastic, and stays printed: one that misses says so, and that a deeper section, a shorter
  span or a metal beam would hold. A 2020 post 400 mm tall fixed at its foot with 30 kg on its top, tried in PLA,
  buckles at about 315 N against its 295 N, 0.53 of the twice wanted: it misses. It also names the joins that would need changing: a
  blind, end-tap or anchor join screws into the beam's end, where a printed beam has an insert, and a join on a face
  other than the top lands where a printed beam is closed; a bracket or a gusset on its top slot takes either. Then
  the beams that hold alone are printed together and solved once more, any that miss together put back the worst
  first, and one finding lists those that can be printed (`refs.printable`) and those that stay (`refs.metal`). Every
  figure rests on the printed section's walls and infill, its plastic's figures and the creep shares (estimates until
  the beam coupon is measured) and on the joins' springs as they are, which were made for metal beams; the findings
  say so (`refs.restsOn: 'estimate'`). A 250 mm 2020 case of twelve beams with 2 kg on a top beam can be printed in
  PETG whole (its least margin 1.35, its top beam's sag as it creeps); a 400 mm 2020 gantry beam fixed at both ends
  with 2 kg at its middle and 0.1 mm allowed misses by 9.8 times ("beam.printable: every beam of a case-sized frame").
- `beam.coupon`: a printed beam held only by two of `"frame": { "supports" }` (no join on it) with a mass on it is the
  beam coupon. Its sag under each mass, F L³ / 48 E I between two bars, and the mass it breaks at (where its stress
  reaches its strength) are predictions `cad measured` takes as `<beam>.sag=<mm>` and `<beam>.break=<kg>`. The sag
  gives the modulus a printed beam bends at (the solve is linear in it: the modulus taken times the sag predicted
  over the sag measured), the break its strength (its own weight's stress plus the stress a kilogram causes times the
  mass), each written as measured to the workspace's copy of the plastic's set: `beam_modulus` and `beam_strength`
  for one printed lying down, `beam_modulus_z` and `beam_strength_z` standing up. A printed beam then takes them
  before the plastic's own figures, and its creep limit follows the strength. `"resting"` in `frame.supports` holds a
  beam from moving and from twisting about its own length, free to bend, as a beam lying across a round bar is. The
  bench's `beam-test` assembly (MEASURE.md, rows 38 and 39) is the coupon.
- `cad beams` also writes `exports/<project>/<assembly>.frame-sag.svg`, the check view: the frame as drawn in grey
  and the shape it takes in red, from the front and from the side, scaled and saying by how much; and
  `<assembly>.frame-mode.svg`, the lowest mode animated, the frame swinging through the mode's shape and back, its
  largest movement drawn as a tenth of the frame's size, in the two views that hold that movement (it starts at one
  extreme, so a viewer that shows no animation shows the mode at its largest). Both are pictures of the solve, never part of the model.

| Figure | Formula | Source |
|---|---|---|
| Sag limit with nothing tighter | span / 360 | International Building Code, Table 1604.3, floor members under live load (as reproduced in 780 CMR 1604.3) |
| Beam stress | \|N\| / A + \|My\| / Wy + \|Mz\| / Wz | Beam theory; the section moduli from the profile's rule set |
| A beam in compression | P = π² E I / L² (both ends pinned) | Euler's column; Roark's Formulas for Stress and Strain, 7th ed., table 15.1, case 1a |
| A post fixed at its foot, free at its top (beam.printable, where the frame's buckling is not found) | P = π² E I / (2 L)², a quarter of the pinned load | Roark's Formulas for Stress and Strain, 7th ed., table 15.1, case 1b; else the whole frame's buckling factor |
| A printed fitting's moment | design load × its distance from the corner × its margin | The fitting's own finite-element margin at its design load, scaled linearly |
| The solve | Timoshenko beam elements, end springs condensed out | `@rulecad/fea/frame` (its README lists its sources) |
| Sway limit with nothing tighter | height / 400 | ASCE/SEI 7-22, Commentary to Appendix C, CC.2.2: drift limits in common use are 1/600 to 1/400 of the height |
| Racking stiffness | push / mean sway of the top corners | Definition; each change solved in the model, not estimated |
| A panel's bar along its diagonal d (bay a by h, sheet t) | G t d² / (a h), in series with d² n k_c / (4 (a + h)²) for n clips of k_c each | Shear of a plate, γ = τ / G; the clips by their strain energy under a shear flow F / a round the edges |
| A sheet's G | E / 2(1 + ν): acrylic 3300 MPa, ν 0.37 | Evonik PLEXIGLAS GS technical information (polycarbonate and aluminium: typical figures, marked community) |
| A move's frequency | 1 / t, t = speed / accel | A working figure (`frame.ramp`); the lowest mode wanted at twice it |
| A stepper's full-step rate | rpm / 60 × 360 / step angle | The motor's step angle and its working speed (`workingSpeed`) |
| A beam fixed at both ends, mass M at its middle (the check of the modal solve) | f = (1/2π) √(192 E I / (L³ (M + 0.375 m))) | Blevins, Formulas for Natural Frequency and Mode Shape (1979), table 8-8 |
| A beam fixed at both ends, load P at its middle (the check of a guide's sag in the error budget) | P L³ / (192 E I) | Roark's Formulas for Stress and Strain, table 8.1, case 1d |
| A bay's diagonal difference to accept (frame.square) | Σ t × span / d over the beams that set the opening, plus Σ s × span / d over its joins; root-sum-square beside it | The derivative of d = √(w² + h²) with a side, ∂d/∂w = w / d; stacked as an arm's error budget stacks its joints |
| A join's play s (frame.square) | 0.1 to 0.3 mm by kind; end-tap 0.25 mm | `JOIN_PLAY` in `@rulecad/frames`, estimates; end-tap is half ISO 273's medium clearance for M5 (5.5 mm) |
| A beam's twist at the tool | twist per metre × length × π / 180 × the tool's distance from the beam's axis | The profile's `twist_per_metre` (MISUMI's JIS special grade figure for its 2020 HFS5) |
| A frame's growth (frame.heat) | α L ΔT, α each beam's material's `expansion` | The material's set: Hydro's EN AW-6063, 6060 and 6005A sheets (23.5, 23.4, 23.3e-6 /K), item's (23.6), EN 1993-1-1 for S275 (12), the figures quoted from ASM's pages for 6061, 7075, 304 and Ti-6Al-4V (community); the plastics' are estimates (no maker's sheet gives one: PLA 68, PETG 60, ABS and ASA 90, TPU 150, PAHT-CF 23e-6 /K). Where a set gives none, 23.4e-6 /K, 6063's (FRAME_HEAT.expansion, community) |
| A printed beam's creep limit | 0.15 × its strength for its pose | Waseem et al. (2020), Polymers 12, 2962: printed PLA held at 0.3 of its strength broke in 1.2 to 2.3 hours; half that share an estimate |
| A printed beam's sag as it creeps | the frame solved with its modulus × 0.5 | An estimate (`PRINTED_DEFAULTS.creep_modulus`), until a sustained load on the beam coupon measures it |
| The beam coupon's sag, between two bars L apart | F L³ / (48 E I) | Roark's Formulas for Stress and Strain, table 8.1, case 1e (simply supported, load at the middle) |
| The beam coupon's modulus and strength | E × sag predicted / sag measured; stress of its own weight + stress per kg × kg at break | The solve is linear in E and in the load |
| A printed fitting's or beam's softening | the plastic's heat deflection temperature, ISO 75 at 0.45 MPa, warned within 10 °C | The plastic's set (`pla.softening` 57 °C, `petg.softening` 69 °C, Bambu's data sheets; `abs.softening` 100 °C, Polymaker's PolyLite ABS sheet); the 10 °C an estimate |

A worked check: a 2020 shelf frame, legs 400 mm, a 600 mm front beam joined blind to the legs 390 mm up, 5 kg at its
middle, sags 0.215 mm by hand with the joins rigid (a beam whose ends turn with the corners the legs and the side
beams' twist hold) and 0.310 mm with the blind joins' estimated 1.5 N·m/mrad springs; the solve gives the same to three
figures (`packages/cad/test/frame-checks.test.mjs`, "frame checks: a shelf frame").

Two more: a 2020 gantry beam, 600 mm, fixed at both ends, with 2.01 kg carried at its middle, rings first at 74.2 Hz;
the formula above gives 74.2 Hz (192 E I / L³ = 461.5 N/mm, M + 0.375 m = 2.1225 kg). An open 2020 cube, 420 mm
square and 400 mm tall, two rings of four beams joined blind to its legs, racks at about 63 N/mm under a push at its
top; one diagonal brace makes it about 2.6 times stiffer (the bay across from it still racks, and the rings twist),
a brace in both bays that way about 240 times ("frame checks: an open cube racks").

**Fastening into a slot.** A `fasten` whose `into` is a slot on a beam ends in a slot nut under the slot's lips:

```json
"fasten": [{ "screw": "M4 button", "through": ["plate"], "into": "x1.top", "holes": "plate.body", "nut": "drop-in" }]
```

- `into` is a face with a slot (`x1.top`), one slot of a face with several (`x1.top.2`), or a place on it
  (`x1.top@120`, which places the fasten's screws as a group: the middle of their spread along the slot is held to it,
  within the play their holes give, so two screws at 110 and 130 mm pass `x1.top@120`). The nut is the one made for that slot's nut family and the thread
  (`nutFor` of `@rulecad/frames`): `"nut"` chooses its kind (`slide-in`, `drop-in`, `roll-in`, `hammer`, `square`,
  `t-bolt`), and left out, the strongest made for the slot. It is placed under the lips as a reference part and
  counted by its rule set's name on `cad list` (`2 × slot-nut-6-misumi-m4-drop-in`).
- `fasten.slot`: each screw lies over a slot's centre line, within the play its hole in the part gives it (half the
  hole less the thread), square to the face, along the beam. A plate drawn for slots 30 mm apart on a face whose slots
  are 20 mm apart fails with the distance, `5 mm off the centre line of x1's top.1 slot`.
- `fasten.length` chooses the shortest sold screw that puts a hexagon nut's height of thread in the slot nut
  (`<thread>.nut_height`, ISO 4032) and stops `FASTEN.floor` (0.3 mm, a working figure) short of the slot's floor.
  The stack is the part, a washer, and the slot's lip. With 3 mm of plate on a 2020 slot an M4 screw has 1.3 mm to
  land in, so `M4x8` fits it and nothing sold fits a 4 mm plate; the finding names the lengths either side.
- `frame.nut`: a slide-in or square nut goes in only from an open end of its slot (every fasten's, a guide's too, in
  every pose). A slot is closed by a join that
  butts on its end, and the stretch a nut is in by a blind join's head in that slot too. Every closure on a way counts,
  not only the nearest: a head between the nuts and an end closed further along closes that way as much as the end,
  and the finding names each, with an item placed at that end (`foot1 off until then`). Where joins close both ways,
  the check fails and names the nut of that thread that goes in through the opening (`give "nut": "drop-in"`).
  Each nut takes its length of the slot, half either side of its screw (the nut set's `length`): two nuts whose
  lengths overlap, or a nut that runs under the head of a blind join in that slot (the head taken at its width), fail by name with how far, and a nut
  that runs past the beam's end fails as `fasten.slot`.
- `frame.preload`: nuts with a way in that a join closes and no way that stays open (the other end capped by an item
  placed there, such as a foot) go in before that join is made. The finding names the beam, the slot, the end, the
  nuts and the join, and `cad order` and the build page list them as the step before the one that makes it
  (`5. Load 2 × slot-nut-6-misumi-m4-slide-in into y1's top slot through its end a, for plate2, before the blind join
  of y1.a to p1.top@170 closes it`).
- `frame.square`: each bay of the frame (four beams round a rectangle in one plane, each neighbouring pair joined to each
  other or both joined to one beam there, as the top and bottom rings of a corner-post box meet through its posts: one
  finder, `baysOf` in `@rulecad/frames/check`, for this, the frame's solve, `frame.rack`, `cad order` and the build page), with its two diagonals,
  inside corner to inside corner, and the difference between them to accept, stacked from its parts as an arm's
  error budget stacks its joints (`squareness` in `@rulecad/frames`). Each beam of the bay whose end butts another
  beam of the bay, or the post its corner meets through, sets the opening along it by its cut length: cut t long or short, it moves one diagonal against the
  other by t × span / d (span the opening along that beam, d the diagonal). Each join of the bay's beams lets the end
  of `a` sit off by its play s along `b` (`JOIN_PLAY`, an estimate for every kind): s × span / d, span the opening
  along `b` (a join to a post slips along the post, out of a ring's plane, so it adds nothing to the ring's). The difference to accept is their sum, the worst case, with their root-sum-square beside it, and the
  finding lists each term. The cut tolerance is the assembly's `"frame": { "cut": { "tolerance": 1 } }` where given
  (this workshop's saw, also taken by the cut list), else the profile's `cut_tolerance`, else 0.5 mm. A 260 × 200 mm
  opening of MISUMI 2020 (d = 328.02 mm) with its two rails butting the posts and four blind joins: 2 × 0.5 × 260 / d
  + 4 × 0.1 × 200 / d = 1.04 mm, 0.57 mm root-sum-square; at ±1 mm it widens by 2 × 0.5 × 260 / d = 0.79 mm, to 1.83.
  Each bay is a prediction: once squared and tightened, measure both diagonals and give their difference to
  `cad measured <project>/<assembly> frame.square.<beams>=<mm>` (the name is in the finding, `frame.square.p1-p2-x1-x3`).
  The ledger keeps it against the prediction, and the finding then says the difference measured: within what the
  cuts and joins allow passes, more warns that the bay leans. The build page's bays carry the same figures.
- `frame.heat`, where the assembly gives `"frame": { "heat": { "air": 45, "built": 20, "heaters": [{ "name": "bed",
  "at": [150, 150, 60], "temperature": 60, "reach": 40 }] } }`: the frame grows from the air it was built in (`built`,
  20 °C where left out) to the air it runs in by its material's expansion, ΔL = α L ΔT, for each beam and for the
  span of its beams each way, the span at the largest of its beams' figures (α from the alloy's or plastic's set,
  `expansion`, which every set of the kit's metals and plastics gives; else 23.4e-6 /K for 6063, a community figure).
  A frame of one material grows alike every way, so it stays square; one of several says how far its beams grow apart
  over the longest. Each printed fitting, and each printed beam, is held to its plastic's
  `softening` (the heat deflection temperature its set gives, ISO 75 at 0.45 MPa) at the air's temperature, or a
  heater's where its drawn parts come within the heater's `reach` of its middle: over it fails, within 10 °C of it
  warns (`FRAME_HEAT.margin`, an estimate), and the rest pass in one finding naming the nearest. Bad input is refused by
  name (`frame.heat.heaters 1: reach is how far ...`).
- A blind or end-tap join's head on a slot's lips: `fasten.seat` gives what the lips take, the head's circle less the
  strip of the opening across it (A = π D² / 4 - 2 (c √(R² - c²) + R² asin(c / R)), R half the head, c half the opening), at the beam alloy's strength, and the torque for that force (T = K d F, the nut
  factor an estimate), or the screw tightened fully where that is less. An M5 button head on a MISUMI 6 mm slot:
  17.9 mm² of al6n01-t5 at 205 MPa takes 3677 N, 3.68 N m, and it is tightened to half that, 1.83 N m at most
  (`fixings.load_margin`: a torque's clamp scatters by a quarter to a third). The lips' bending is not counted: an
  estimate, until the joint rig (issue 264) measures one.

### A frame from a size

A frame can be asked for by what it must hold, at the top of an assembly, in place of its beams:

```json
"frame": { "kind": "box", "inside": [300, 300, 350], "profile": "2020-misumi-hfs5", "join": "blind", "feet": "levelling" }
```

Before anything else is worked out, it expands into beam items placed by their ends, joins between them, a fitting
on every end no join covers, and any panels and braces asked for: everything after (the joins' operations and
screws, the cut list, the frame checks, the build page) sees a hand-drawn frame. `cad check` says what it made
(`frame.generated`: the kind, the inside and outside, the beams by length, the joins and the ends).

- `"kind"`: `box` (four upright beams `z1` to `z4` and a ring of four at the bottom and at the top), `portal` (two
  legs and a beam across their tops, in the x-z plane; it lies in one plane, so on its feet alone it tips over out of
  it, and it is refused by name until `"supports"` says its feet are held down, as
  `"supports": { "z1.a": "fixed", "z2.a": "fixed" }` for a portal bolted to a bench or a wall), `table` (four legs and a ring at the top), `gantry` (a box
  without its two top beams across, and a beam `g` lying across the two top side beams, sliding along them on the
  joint `gantry`, with the poses `gantry-front` and `gantry-back`) or `shelf` (a box with `"shelves"` rings between,
  default 1, spacing its height into equal clear bays). Beams across x are `x1`, `x2` .., along y `y1` .., by ring
  from the bottom. The frame's outside starts at the origin.
- `"inside"` is the clear volume it encloses, `[width, depth, height]` in mm; `"outside"` is the volume the whole
  frame must fit in, its feet and end caps with it, so its beams come out smaller by what those add (refused on castor
  plates, whose castor is not drawn). Give one, as numbers. A portal takes `[width, height]`. `cad frame` says the
  whole frame's size, its feet and caps fitted, beside the beams'. A table's height is the clear height under its ring, a gantry's
  under its side beams.
- `"profile"`: one square profile for every beam (2020, 3030, 4040 ..). A profile of two cells (2040) is refused:
  its beams would face differently by how they lie.
- `"join"` sets the corners, as a kind or `{ "kind", "fitting", "screw", "nut", "estimate" }`. With a join against a face (`blind`,
  `end-tap`, `bracket`, `gusset`, `hidden`, `anchor`) the upright beams run through, top to bottom, and every other
  beam butts against their faces, so it is shorter than the outside span it closes by the profile's width at each
  end. With `cube` every beam butts into a corner node and is as long as the inside it bounds. A box round 300 x 300
  x 350 in 2020 has uprights of 390 mm and eight beams of 300 mm (with no feet: printed feet raise the bottom ring,
  below); in 3030, uprights of 410 mm and the same 300 mm.
  Where an end has several bores, a blind or end-tap join screws into the threaded one in the middle. A printed
  fitting (`"fitting": "printed"` on `bracket` or `gusset`) sits on nuts that go in through the slot's opening: every
  butting beam is shut at both ends by its joins, so a nut that slides in from an end could not reach its place. It
  takes the first of `drop-in`, `roll-in`, `hammer` and `t-bolt` the kit has for the profile's slot (drop-in on
  MISUMI's 2020, roll-in on item's 4040); `"nut"` names one of them, and `slide-in` is refused. A printed gusset lies
  on the face of its upright that looks out of the frame (its join's `"face"`), so it never lands where the corner's
  third beam butts. A join the kit cannot build is refused by name, saying what is missing: `cube` (its three-way
  corner comes with a later release), and `bracket`, `gusset`, `hidden` or `anchor` with no fitting (a printed one,
  or a bought set by name). `"estimate": true` (`cad new ... --estimate`) makes it all the same, each join warning
  `join.fitting` that no fitting is drawn, as a hand-drawn join does. A join that holds by slots is refused on a
  profile with none (a tube, a bar, an angle), and a blind or end-tap join on an inside too narrow for the taps at
  both ends of its butting beams (37 mm in 2020).
- A gantry's outside height is its inside plus three widths: the two rings and `g`, which lies on the top side beams
  between the uprights' tops, its top level with theirs.
- `"feet"`: `foot`, `levelling` or `stacking` (printed), a bought foot's set by name, or a printed castor plate,
  `{ "kind": "castor", "holes": [100, 40], "thread": "M6" }` (the castor's bolt holes' spacing and bolts from its
  maker's drawing, and `"top"`, its top plate's thickness, 3 mm where left out, an estimate), under the upright beams'
  lower ends; `"castor"` alone is refused, naming holes and thread. A castor plate's four bolts, with their nuts and
  the washers their seat on the plastic needs, go on `cad list`, and its `fitting.seat` finding gives the torque to
  tighten them to. A printed foot, levelling foot, castor plate or stacking foot is screwed into its upright's end: the end is
  tapped as the foot's model says (an M5 tap 18.5 mm deep in 2020) and a `fasten` holds it (an M5x16 cap screw), so
  the tap is on the sheet, the screw on the list and its step in the build. Where the join drills the uprights
  (`blind`, `end-tap`, `hidden`, `anchor`: an access or clearance hole at the bottom ring's centre line), the bottom
  ring rises up the uprights by the tap's depth, so those holes stand clear of the tapped end: the box above has
  uprights of 350 + 2 x 20 + 18.5 = 408.5 mm, its inside still 300 x 300 x 350. A levelling foot's pad is printed
  beside its body (`cad plates`, `cad list`) and screwed in by hand. `"caps"`: the other open ends take printed end caps (`true`, the default), a bought end cap's
  set by name, or nothing (`false`, and `join.end` names them).
- `"braces"`: the upright sides (`front`, `back`, `left`, `right`) whose corners are stiffened against racking: each
  corner of that side keeps the join asked for and gains a printed corner bracket beside it, on drop-in nuts, so
  bracing a side only stiffens it (where the join is a printed bracket already, that bracket is drawn braced; a
  bracket join that is bought, or not chosen yet, is refused with braces). `"panels"`: `{ "sheet", "thickness", "sides" }`,
  one sheet over each side named (every side with a bay by default), on drop-in nuts.
- Refused by name, before anything is built: no size or both, a size that leaves no room for the beams, a profile
  that is not square, a join no generator arranges (mitre, splice, pivot, a printed node), a blind join on a profile
  with no bore in its ends, a blind or end-tap screw that does not pass between the slot's lips (M12 in the 10 mm
  slots of MISUMI's and Bosch's 4040), an end-tap join whose clearance hole across the post is wider than the slot's
  opening (below), or a blind join's head that does not fit under them (Bosch's 2020: an M6 button
  head 3.3 mm high under 3 mm lips), a printed fitting or a brace on a slot the kit has no nut for that goes in
  through its opening (item's 3030, MISUMI's and Bosch's 4040), feet with cube corners on a box, a side with no bay,
  and an item of the assembly's own with a name the frame gives.
- `"frame"`'s other keys (`supports`, `limit`, `rack` ..) still say how it is solved.

`cad frame <project>/<assembly>` prints what it expands into; `--expand` writes the expansion into the assembly (its
`"frame"` keeps only how it is solved), to edit by hand from there; `--json` gives either as data. `@rulecad/frames`
has the generators on their own: `box`, `portal`, `table`, `gantry`, `shelf` and `frameModel(kind, o)`.

What a generated box checks to, joined three ways in MISUMI's, Bosch's and item's 2020, 3030 and 4040 (each taken
or refused as above): `blind` checks clean wherever it is taken. `end-tap` takes each ring's beams along y one width
above its beams across x, so no two screws cross inside an upright. Its screw passes a clearance hole drilled across
the upright (ISO 273's medium series for the end thread), through the slot on both sides, and where that hole is wider
than the slot's opening it would break the lips (`beam.op` warns twice a join). So the generator takes end-tap only
where the hole fits: MISUMI's 2020 (M5, 5.5 mm in a 6 mm opening) and OpenBuilds' 2020 (5.5 mm in 6.25 mm), both
clean. It refuses it by name, with both figures and what to use instead, in item's 2020 (5.5 in 5), Bosch's 2020 (M6,
6.6 in 6), item's 3030 (6.6 in 6.2), MISUMI's and Bosch's 3030 and item's 4040 (M8, 9 in 8), and MISUMI's and
Bosch's 4040 (M12, 13.5 in 10); no smaller thread cuts in those end bores. `bracket` with a printed fitting checks clean or warns only `frame.rack`, the frame's sway.
Bosch's 2020 and 4040 L sections also warn `beam.mass`: their drawn outlines leave out hollows the sheet's mass counts, and the frame
is weighed by the sheet's figure.

### The lightest profiles

`"frame": { "size": { ... } }` chooses, for each group of beams that must match, the lightest profile from a list
that meets the frame's own limits, by `@rulecad/fea/frame`'s `sizing` on the frame the checks solve (every pose, the
joins' springs, the loads and mounted items):

```json
"frame": { "kind": "table", "inside": [800, 500, 700], "profile": "2020-misumi-hfs5", "join": "blind",
  "size": { "profiles": ["1010-makerbeam", "1515-openbeam", "2020-misumi-hfs5", "2040-misumi-hfs5", "3030-misumi-hfs6", "4040-misumi-hfs8"] } },
"loads": [{ "mass": 30, "at": "x1.top@50%" }, { "mass": 30, "at": "x2.top@50%" }, { "mass": 10, "at": "y1.top@50%" }, { "mass": 10, "at": "y2.top@50%" }]
```

- `"profiles"`: the sets to choose from (default `FRAME_SIZING.profiles`: MISUMI's HFS5, HFS6 and HFS8 series from
  2020 to 4080). A profile that is not square is tried lying as drawn and turned a quarter about its length ("2040
  turned": standing on edge). The workspace's own sets are read before the kit's.
- `"groups"`: `{ "rails": ["x1", "x2", "y1", "y2"] }`, beams that take one profile together. The rest group by
  themselves: beams of one profile lying the same way whose lengths agree within 0.5 mm (`FRAME_SIZING.match`), so a
  table's four legs are one group and each pair of rails another.
- Joins that fit: a design is only solved where every join of a grouped beam still goes together with the profiles
  chosen. A blind join needs a bore in a's end and a slot in b's face whose opening passes the bore's screw and holds
  its button head under the lips, the head no wider than the slot is under them, and a straight hex key that reaches
  the head through the access hole across b (OpenBeam's slot floor, slanting down to a narrow groove, stops a 2 mm
  key short of an M3 head in its own slot); an end-tap join a bore in a's end,
  and a cap head wider than the opening of a slot on b's far face; a bought fitting must fit both profiles (its set's
  `fitting.fit`). A printed fitting is drawn for the profiles it joins; a pair of profiles it cannot be drawn for is a
  join that does not go together. A group whose next lighter profile breaks a
  join says so as what set it ("set by a join": with 1515-openbeam, an M5 screw from a 2040's bore does not pass
  OpenBeam's 3.2 mm slot opening).
- Racking: where the assembly gives `"frame": { "rack" }` or `"limits": { "rack": mm }`, each way across the side
  push `frame.rack` uses, alone and with no weight, is a case of its own, and the sway at each top node is held to
  the limit `frame.rack` uses (or `limits.rack`). A way nothing holds the frame (one plane on pinned feet) is said and
  left out: a brace or fixed feet hold it, not a profile. A frame that racks on its joins' bending may meet the limit
  with no profile in the list: the sizing then gives the nearest and says racking is what it misses.
- Join springs follow the profile: each profile tried is solved on the springs its own joins would have, worked out
  as `cad check` works them out for a frame drawn in it. A blind or end-tap join's estimate grows as the cube of its
  beam's width over 20 mm (a 4040's is eight times a 2020's); a bought fitting keeps its set's own figures; a printed
  fitting is drawn again for the new profiles and its stiffness found by finite elements. Each is worked out once a
  pair of profiles. So a frame whose sag rests on its joins (a cantilever, an open frame) is not sized down onto a
  heavier profile's stiffer joins, nor refused a heavier profile on a lighter one's softer joins.
- `"limits"`: in place of the checks' own. Left out, each is the check's: the sag at each load, named point and guide
  as `frame.deflection` holds it (a guide's rail parallelism, `frame.limit`, the task's accuracy, else the span over
  360; a load that moves with a joint anywhere along its beam), and every beam's own sag along its length (its bending, from where it is held) against
  its span over 360, each beam's stress with the joins' springs and with
  them rigid against its alloy's strength `frame.margin` (2) times over, the frame's first buckling factor and each
  grouped beam's Euler load (K 1) the same, and the lowest mode at twice the task's moves where it has a task.
  `"deflection"` (mm, at every load, point and guide), `"stress"` and `"buckling"` (margins), `"frequency"` (Hz) and
  `"rack"` (the sway allowed at the top, mm) replace them.
- `"by"`: `mass`. No profile set in the kit gives a price per metre yet, so `cost` is refused by name.

`cad check` gives `frame.size`: each group's profile, its mass, the limit that set it and how many times inside that
limit it stands. The stress limit cannot reach a member with no strength or no section modulus: each join's rigid
link, each panel, a beam whose alloy gives no strength. Those it passed over are said once, as
`frame.size.unchecked` (info): `the stress limit does not reach 12 join links (no strength and no section modulus):
their stress is not checked by the sizing` (`frame.stress` holds each join's moment against its fitting's strength, where the kit gives one);
`--size` prints the same under its limits, and `--json` lists them as `unchecked`. `cad frame <project>/<assembly>
--size` prints the table:

```
sized: 3.348 kg of grouped beams (drawn 2.74 kg), 14 designs solved (every design ranked by mass)
group | profile | kg | set by | margin
z1, z2, z3, z4 | 2020-misumi-hfs5 | 1.44 | a join: with 1515-openbeam, blind join of x1.a to z1.back@710 does not go together (an M5 screw (2040-misumi-hfs5's bore) does not pass 1515-openbeam's 3.2 mm slot opening) | 7.29x
x1, x2 | 2040-misumi-hfs5 turned (drawn 2020-misumi-hfs5) | 1.408 | deflection: with 2020-misumi-hfs5, the sag at x1@400 breaks its limit 1.96 times over | 2.56x
y1, y2 | 2020-misumi-hfs5 | 0.5 | a join: with 1515-openbeam, blind join of y1.a to z1.top@710 does not go together (an M3 button head, 5.7 mm across, pulls through 2020-misumi-hfs5's 6 mm slot opening) | 3.33x
```

"Set by" is the limit the group's next lighter profile breaks, the other groups as chosen: what stops it being any
lighter, or the join it would not make. A group already at the lightest in the list says so. With `"limits": {
"deflection": 6 }` the long rails drop to 2020 and the grouped beams to 2.74 kg. Without the joins held to fit, the
legs and short rails came out 1515 OpenBeam, whose M3 ends and 3.2 mm slots take neither the 2040 rails' M5 screws
nor a 2020 leg's slot.

`--write` writes the profiles into the assembly: each grouped beam's profile, a quarter `roll` where it was turned,
and its printed end fittings drawn for it. A generated frame is written out expanded, as `--expand` does, since a
generator takes one profile; its rings keep their outer faces (a table's top stays level with its legs' tops). A
beam's end that butts against a face moves with that face as the other beam changes size, and a blind or end-tap
join at an end that now has two bores (a 2040) becomes a join a bore. A drawn beam whose new depth would stand past
the end of the beam it meets (a rail flush with its legs' tops, now a 2060) moves along that beam by as much, so its
face there stays where it was, if the move fits at its other end too; where it does not, nothing is written and the
refusal names the join and the beam. Otherwise beams keep their lines. A printed foot on a beam's end takes the new
profile's end bore: its tap and its fasten's screw are worked out again from the foot for that profile (a 1515's M3,
not the 2020's M5 it was drawn with). Where every beam already has the profile chosen for it, nothing is written, and a
generated frame stays generated. Before it writes, `--write` checks the design it would write as `cad check` does (with
`--dry-run` too), and writes nothing that would fail: it names the failing checks, the first of them in full, so fix
what they name or leave the profile that breaks them out of the list. The sizing holds each join to its slot (the
screw through the opening, the head under the lips, and a blind join's hex key able to reach the head through its
access hole); the check holds every screw, nut, length and seat.

What it rests on: the joins' springs are estimates until the joint rig measures them, each worked out for the
profiles tried; the sizing solves the drawn layout, with each beam's line where it is drawn, so a figure on the
written frame differs a little (the table in HFS5, its 2040 rails lowered 10 mm to keep its top level, sags 0.87 mm
at a long rail's middle as sized and 0.83 mm as written). With 512 designs or fewer every one is ranked by mass and the first that meets the limits is the
lightest; with more, the search goes by steps and lands near the lightest. Racking (`frame.rack`) is not a sizing
limit: it is a bay's to brace, not a beam's to thicken.

| What | Formula | Source |
|---|---|---|
| A design's mass | the sum over grouped beams of length × the profile's mass per metre | The profile's set (the maker's sheet) |
| Sag limit (default) | span / 360 | `FRAME_CHECK.sag`: IBC Table 1604.3 |
| Stress | `margin × (abs(N)/A + abs(My)/Wy + abs(Mz)/Wz) ≤ strength`, worst of springs and rigid | `@rulecad/fea/frame`; Roark's, chapter 8 |
| Euler load of a grouped beam | `π² E I / (K L)² ≥ margin × N`, I the lesser second moment, K 1 | Roark's, table 15.1, case 1a |
| Frequency floor (with a task) | `2 × speed / accel` Hz | `frame.frequency`: a move ramping in t seconds shakes the frame at about 1/t |
| What set a group | the limit with the largest use, over 1, when the group takes its next lighter profile | This package |

### Building it

Once an assembly is checked, these say how to make it. They all read the assembly itself, so they can't disagree with it.

- `cad list <project>/<assembly>`: what to buy (bought parts, fixings, wire, the cut list) and what to print, each
  printed part's grams and an estimate of its minutes from its volume and the printer's `print_flow`: the printer the
  project names (`project.json`'s `printer`, else `cad.config.json`'s), as `cad check` reads it. The total says whose
  flow it used, and says so where it assumed one (a printer whose rule set gives no `print_flow`: 12 mm³/s) or the
  material's density (a material with no rule set: PLA's 1.25 g/cm³). `--json` gives the same as `totals.printer`,
  `totals.flow`, `flowAssumed` and `densityAssumed`.

- `cad order <project>/<assembly>`: the order it goes together in, each step with the part and what fastens it. A `fasten` names its screws on the step where its parts are both there, with the key that turns them and how tight: its `torque`, or half what the seat under the head takes, held for a screw in a thread in plastic to half what the thread is estimated to strip at (`2. bracket goes on: bracket fastened to base (2 × M3x10 cap) with a 2.5 mm hex key, to 0.12 N m at most (half what the seat takes)`); `--json` gives each as `{ fit, fastener, count, key, tighten: { torque, given } }` (with `thread: true` where the thread sets the torque, `load: true` where the joint's load does), and the build page shows the same. What is not a screw (pins, a clip) is named on a fit that fastens: `"fastener": "push pin", "count": 2` puts it on the shopping list and the step. `--preview` writes a picture of each step to `.preview/`: what's there, and the new part held off along the way it goes on. The order is found by taking the assembly apart, so a part goes in after what it's fastened into, a bearing before its shaft, and a nut trapped by a wall before the neighbour that traps it. A part goes on along a straight line that clears everything already there; which line comes from the part as drawn.
- `cad order` on a **frame** (an assembly with `joins`) gives its build from bars to a square frame, in numbered steps:
  1. **Cut** the beams: each mark's count and length, the bars to buy and the cuts on each (the cut list).
  2. **Drill and tap** each mark as its cut-and-drill sheet shows (each mark's work and its sheet's file).
  3. **Sides built flat**: each bay that shares no beam with a side already chosen is built on the bench, beam by beam,
     each beam's joins with their screws, key and torque, left snug (`Snug for now: tightened to its torque at step 8,
     once square`), then squared by its diagonals and its joins tightened. Of
     two bays that share a post, the first found is a side and the other is squared once the frame is joined. A bay
     whose beams meet only through a post (the top and bottom rings of a corner-post box) is never a side, and is
     squared with the rest once every join is made, so the box is square in plan as well as on its upright faces.
  4. **Nuts to load, heads slid in**: every blind join's head and every slot nut needs a way into its slot at the
     step that puts it there: an end of the slot that nothing has closed yet (a join on that end, or an item placed
     there) and nothing already in the slot between it and that end (a head, a nut). A beam going on slides along the
     slots its heads go into, all one way, from whichever end leaves each head its way. A slide-in nut that a join
     would close in is loaded on a step of its own just before the first join made of those on its way
     (`frame.preload`), where that leaves every head its way; else at the first later step where it has a way
     (`7. Load 2 × slot-nut-6-misumi-m4-slide-in into p1's back slot through its end b, for bracket, before cap1 goes
     on`), else earlier. A head with no way as its beam goes on (its slot closed at both ends by then, or running
     across the way the beam goes on) is slid into its slot on its own beforehand, and its join made with it in place
     (`Slide an M5x12 button screw into x3's back slot head first, through its end a, to 130 mm, for the blind join of
     m.a to x3.back@130, ...`). Where no step gives one a way, the build is refused with the slot and what is in the
     way.
  5. **Joins**: the beams in no side go on one at a time in the assembly's order, each joined to what is there. A
     side goes on as one only where it can: the heads of its blind joins to the frame slide along slots that all run
     one way, each with a way in from the end that leads. Where it can't, its beams go on one at a time on the frame
     instead, and the build says why (`The bay of p3, p4, x2 and x4 is built on the frame, not flat: the heads of its
     joins to the frame go into slots that run different ways (...)`).
  6. **Square the frame**: the diagonals of each bay no side squared, then the joins tightened.
  7. **Mount** the rest in the assembly's order, with their fastenings; copies of one thing in a row are one step. A
     part that a beam would stand over the screws of goes on before that beam, once the beams it fastens to are
     there, even in the middle of a side's build.

  Every screw is reached in this order: what stands over a screw (`fasten.access`, or a fit's `access`) goes on
  after the step that drives it. Where a side built flat would break that, the side is built on the frame instead;
  where no build does, it is refused with the screw and what stands over it. It ends with the tightening of each
  kind of join (`blind (16 joins, M5x12 button with a 3 mm hex key): 1.83 N m`). A slide-in nut in a stretch of slot
  that joins close at both ends (`frame.nut`) is shut in by whichever of the two joins is made second, in any order:
  the build is refused, naming the slot, the nuts, the two joins, and the nut that goes in through the opening
  (`frame/box: x1's top slot: 2 slide-in nuts (...) for plate would be shut in between the blind join of x1.a to
  p1.back@30 and the blind join of x1.b to p2.front@30: ...: give "nut": "drop-in"`), and `cad order` exits 1.
  `--json` adds `frame`: `{ steps: [{ n, kind, text, lines, items, joins, shown, now, dir }], sides, notFlat, bays,
  torques, stuck }`, kind one of `cut`, `drill`, `side`, `join`, `load`, `square`, `mount`; `shown` is what is in
  view at that step (the side on the bench, or the frame so far) and `now` what goes on in it. `--preview` draws each
  step that shows something, numbered as the build is. The build page shows the same as "Building the frame", its
  one sequence of steps (each a button that shows that step in the viewer), with the torques and the diagonals as
  tables.
- `assembly.order` is `cad check`'s finding on it, with the count of `cad order`'s steps (a frame's build from bars to
  square where the assembly has joins, failing where that build is refused; `fasten.access` names the same steps, and
  none of a build that is refused): a part no order can reach fails by name, and a part sealed inside another too. A fit can say where a screw is driven from with `"access": "<item>.<anchor>"`, the anchor's z pointing out along the screw: whatever stands on that line goes on after the screw, and if it has to go on first the screw can't be reached at all. Works on an assembly's own items; a component (an assembly used as an item) goes on as one step.
- `cad plates <project>/<assembly>`: every printed part laid out on beds, in its print orientation (as it's drawn), grouped by material and filament so each plate is one plastic and one colour change (a printed beam in its own `"material"`, PETG in a PLA project, goes on a plate named `<assembly>-petg-<filament>-<n>`; `packed.material` in its file), spaced by the first layer's rule (the printer's `print_gap` plus twice its `foot`, up to whole lines; `--gap` for your own). They're written as `kind: "plate"` assemblies called `<assembly>-<filament>-<n>` and checked as prints; `cad export` makes each one's 3MF. Each plate remembers what's on it by its build's hash (`"packed"` in its file): a changed part re-packs only its plate, so the other plates keep their files untouched, and a part too big for the bed is said by name (`plate.bed`). A frame's printed fittings (a join's bracket, a guide's holders and plate, a foot or an end cap) go on as their item's `fitting` with `"pose": "print"`, laid as each prints, and a levelling foot's pad beside its body. A frame's jigs (`cad beams --jigs`, below) are written beside them on plates of their own, in the project's plastic (`--no-jigs` leaves them).
- `cad kit <project>/<assembly>`: one folder to build it from without opening the model, `exports/<project>/<assembly>-kit/`, to hand to someone else: `README.md` (what the checks say, what to buy, what to print with each plate's material, grams and minutes, the jigs and what each is for, the cut list with the cuts on each bar, each mark's drilling and tapping, and the build step by step with its screws, keys, torques and the diagonals to measure), `buy.csv` (the bars, bought parts and fixings in packs), `print/` (each plate's 3MF and the jigs'), `sheets/beam-<mark>.svg` (each mark's sheet, to scale) and, with `--pictures`, `pictures/` (the whole and each step, which needs Chrome). It is written whole each time, and only for an assembly that `cad check` passes with nothing failing: one that fails is refused by name (`kit.check`, with the failures), and so is one with nothing to build from. `--json` lists the files. A frame's step that names a sheet names it by its file in the folder. Laying out the plates reads the printer's rule set (`x1c`), and on a fresh workspace that copies it into `rules/`, as any command that uses a tool's rule set does: the workspace keeps every rule its designs depend on. `cad kit` says which sets it copied (`copied` in `--json`).
- `cad list <project>/<assembly>` lists the beams' **cut list** after the bought parts: each mark (beams that are the same, one profile, length and set of operations, share a mark, A, B, C), its count, grams each and work, then each profile's lengths to cut, the bars to buy in the lengths it is sold in, and the cuts on each bar in order with its offcut. Every cut takes the saw's 3 mm kerf and each bar's first end is trimmed 10 mm (`CUT_DEFAULTS` in `@rulecad/frames`, each with its source); the packing is first-fit decreasing. `cad check` adds the cut list's findings (`frame.cut`): a beam longer than any length sold fails, two lengths nearer than the cut tolerance can hold apart warn, and beams of one mark are reminded to be cut against one stop. Each beam's mark is in its label in the preview (`x1: mark A, profile-2020-misumi-hfs5 x 300 mm`) and in the link, where the parts list groups the beams by it (`mark A: profile-2020-misumi-hfs5 x 300 mm`, x8). The link carries each mark's cut-and-drill sheet as a view of a **Beams** tab, and a beam picked in the model offers its own (`Sheet A ›`).
- `cad frame <project>/<assembly>`: a generated frame (`"frame": { "kind" }`, "A frame from a size" above): its inside and outside, its beams by length, its joins and its ends. `--expand` writes them into the assembly to edit by hand; `--json` gives the same as data.
- `cad beams <project>/<assembly>`: a cut-and-drill sheet for each mark, written to `exports/<project>/<assembly>.beam-<mark>.svg`, in mm so it prints to scale at 100%: the section at end a with each face named and the taps marked, a view of each face with work on it (that face up, end a on the left), every operation dimensioned from end a to 0.1 mm, and the operations in order, each tap with its thread and depth. The build page lists the sheets with the cut list.
- `cad beams <project>/<assembly> --jigs`: the jigs its beams take, made from the assembly and written as a plate, `exports/<project>/<assembly>.jigs.3mf` (`.jigs-2.3mf` and on where one bed is not enough). A **drill guide** for each distinct hole across a beam (an access hole, a drilled hole, a counterbore's hole): it stops on the nearer end, keys into the face's slot and holds a bush for the drill where the sheet dimensions the hole. A **tap guide** for each tapped end, a **cut-length stop** for each length (a block for the saw's fence and a printed gauge as long as the cut), and a **squaring corner** for each pair of profiles and hand a blind or end-tap join takes. A corner is an L whose arm b runs along beam b one way only, so where a beam meets a post near the post's end, only one hand lies on the post: each join gets the corner laid on a pair of faces the two beams share (the outer pair first) and of the hand whose tongues lie whole on both beams, its plate clear of every other beam. A box with beams near both ends of its posts takes both hands. Where no corner fits, a `jig.square` warning says why (how much of a tongue lies past a beam's end, which beam the plate meets): square that join with an engineer's square. Distinct means drawn the same: one guide serves every hole of its size at its distance from an end. Each is marked with the marks it is for (`ABCD`, `E 260`), cut into a face that faces up as it prints, printchecked, and listed with its grams, its margin and what it is for: each hole by mark and sheet number (`A3`), with its bush's distance from end a beside the sheet's figure. A hole too far from both ends for one print gives a `jig.drill` warning in place of a guide; mark it from the sheet. A tapped end no guide can be drawn for gives a `jig.tap` warning in place of its guide. `--json` gives the same, `--preview` a picture of the plate. The jigs are `@rulecad/frames`' (`drillGuideModel`, `tapGuideModel`, `lengthStopModel`, `squareCornerModel`).
- `cad wires <project>/<assembly>`: the wiring sheet, printed and written to `exports/<project>/<assembly>.wiring.md` (`cad machine` writes it too): each wire's length through every pose with its service loop, gauge, colour, connectors and board pins. Wires also show faint along their routes in `cad preview` and in the link, moving with the joints, and are never parts: no overlap check sees them.
- `cad link` for such an assembly (or one with a `fasten`) carries the rest of the project with the model. A **Build** button on the page opens, beside it, the shopping list, the beams' cut list and their sheets, the plates drawn on their beds, the wiring sheet, the assembly steps (each shows the model at that step) and the machine's settings. The Rules panel lists **predicted against measured**: the ledger `cad measured` writes, each with its ratio, and what the checks predict that nobody has measured yet.
- A link for an assembly with a `task` lets the page move the machine: see "Things that move" in the viewer's README. It carries the newest step file `cad plot` wrote for this assembly (`--steps <file>` for another, `--no-steps` for none). A step file for other joints is refused by name.

**Panels and doors.** An item with `"panel"` is a sheet cut to the bay of four beams it closes:

```json
{ "id": "front", "panel": { "sheet": "acrylic", "thickness": 3, "bay": ["x1", "z2", "x2", "z1"], "out": [0, -1, 0], "nut": "roll-in" } }
```

- The bay is four beams placed by their ends, two each way round a rectangle, in order. Each has a slotted face that
  looks along `out`; the four faces lie in one plane. Refused by name: a beam that runs across the plane, faces out
  of one plane, a beam with no such face (turn it with `roll`), a bay that is not two beams each way.
- The panel lies on those faces, its edges 6.5 mm in from each slot's line for an M5 clip on a 2020, and is cut to
  what is left: a 400 x 300 mm bay of 2020 (slot lines 380 x 300 mm apart) takes 367 x 287 mm. `cad list` counts it
  under Bought by its sheet and size (`acrylic sheet, 3 mm cut 367 x 287 mm`) with its mass from the sheet's density.
- Its printed clips go along each edge at no more than `"pitch"` apart (150 mm by default, `PANEL_DEFAULTS.pitch`),
  clear of the beams across the edge's ends and of their clips: each is an item (`front-clip`, `front-clip-2`, ...)
  with a fasten into its beam's slot, so its screw is chosen, checked and counted (14 × M5x10 button and 14 slot
  nuts round a 400 x 300 mm bay). `"nut"` chooses their slot nuts' kind: left out, each clip takes the first kind
  that goes in through the slot's opening and is made for the slot in the clip's thread (drop-in, then roll-in,
  hammer, t-bolt; a 2020's M5 takes a roll-in), as a bay's beams are shut at both ends by the beams across them and
  a slide-in nut could not reach the clip (`frame.nut`).
  `"load"` (N) is the load each clip is sized for.
- `cad check` says `panel.size` (its sheet, size, mass and how many clips hold it) and `panel.thickness` (a warning
  where the sheet is not commonly stocked in that thickness), with each clip's own findings.
- With `"door": { "hinge": "z1" }` the panel is a door. It stands off the faces by the hinge's frame leaf, a head
  and 1 mm (10.2 mm on a 2020), on two printed hinges along the beam named, each a frame leaf screwed into its slot
  and a door leaf screwed through the door into nuts, an M4 cap screw and lock nut for each pin (on `cad list`). It
  turns on a revolute joint `<id>-hinge` from 0 to `"open"` (120° by default), with poses `<id>-shut` and
  `<id>-open`. A handle (`"handle": false` leaves it off) is screwed from inside into its feet, and a magnet catch
  (`"catch"`) sits on the opposite beam under the door's edge; `"latch": true` adds a turn-button latch, shown shut.
  The holes the screws pass are cut in the door. `cad check --sweep` turns the door through its range: on its own,
  nothing collides. With its latch shut, the door hits the latch within its first degree, so the sweep also tries the
  door 0.5° off shut (`latch_probe`), finer than its steps, and fails there by name.
- In a mechanism, a beam placed by its ends is the frame: what is screwed to it is held (`assembly.loose`).

**Services on a frame.** A bought board or supply with `"mount"` sits on a printed mount at an address on a beam's
slotted face, its holes read from its own rule set (@rulecad/frames' README, Services):

```json
{ "id": "psu", "bought": "supply-24v", "variant": "LRS-50-24", "mount": { "on": "rail.top@-90" } }
```

- The mount is an item `<id>-mount` (a `device-mount` fitting), listed just before the device, and the device goes on
  its anchor `device`: leave out the device's `at` and `rotate`. `"turn"` (0, 90, 180, 270) and `"offset"` (mm across
  the slot) move the device on it; `"standoff"`, `"load"`, `"nut"`, `"head"` and `"screw"` are the model's own.
- Its screws are fastens, so each is chosen, checked and counted: two into the slot past the device's body, and the
  device's own. A supply's go up from under the mount into its tapped holes: `fasten.length` chooses the longest sold
  that goes no further than its maker allows (`mount_hole_reach`, Mean Well's 3 mm), and `fasten.engagement` holds it
  to that. A board's go down through its drilled holes (held to the drilled clearances) into pilots on the mount.
  Refused by name: a mount on what is not a bought board or supply, a set with no `mount_holes`, an address that is
  not on a slotted face, an item with both `at` and `mount`.
- `cad check` says `service.mount` for each, with the mount's own findings (`fitting.device`, `fitting.head`, its
  grams and margin).
- A wire's `via` may hold a run along a slot: `{ "along": "rail.front", "from": 300, "to": 60, "pitch": 100,
  "cable": 6 }`, its ends in mm from the beam's end a. Printed cable clips snap into the slot at each end and no more
  than `pitch` apart (`<wire>-clip`, `<wire>-clip-2`, ...), each held by a fit that fastens, and the wire is routed
  through them, so its length follows the beam. `wire.run` says the run's length and its clips, and `wire.length`
  the part of the wire along the slot and how many clips hold it. A run past the beam's end is refused by name.
- A run along the slot a mount sits on keeps its clips off the mount's plate: one goes each side of it, and
  `wire.run` warns by name that the wire must go round the mount there. A run that lies wholly under a plate is
  refused by name.
- The other service parts are fitting items by kind: `fan-mount` (`"size": 80`), `drag-chain-end` (`"holes"`,
  `"screw"`), `din-rail`, `cable-clip`, `tie-anchor` and `spool-holder`.

**Guides.** `"guides"` puts linear motion on a beam: a miniature rail screwed down on a slotted face and its carriages
(@rulecad/frames' README, Guides):

```json
"guides": [{ "kind": "rail", "rail": "rail-mgn12", "carriage": "MGN12H", "on": "x1.top", "from": 50, "length": 300 }]
```

- The rail is a bought item named by the guide's `id` (`g1`, `g2`, ... by default), placed at `from` mm along the
  face from the beam's end a. Its screws are a fasten into the slot, one in each hole at the rail's pitch, so
  `fasten.length` chooses them, the slot nuts are placed with them (`"nut"` chooses their kind), and `cad list`
  counts both: an MGN12 cut to 300 mm takes twelve M3 cap screws 25 mm apart and twelve M3 slot nuts.
- Where no slot nut is sold for the rail's thread (an MGN7's M2 in a 2020's 6 mm slot), `"nut": "printed"` puts a
  printed carrier strip in the slot under the rail instead: a `nut-carrier` fitting item `<id>-nuts`, one hex nut
  under each hole, slid in from the beam's end. The rail's screws go into its nuts as a fasten, and `cad list` counts
  the strip with its grams and each nut once. An MGN7 cut to 200 mm on a 2020 takes a 189 mm strip of 9.3 g of PLA,
  thirteen M2x8 cap screws and thirteen M2 hex nuts; each nut holds about 905 N straight out of the slot (an estimate
  until tested). Where no carrier fits the slot either, `guide.fit` fails and says why.
- Each carriage (`"carriages"`, 1 by default) is a bought item `<id>-carriage-1`, ... on its own sliding joint
  `<id>-1`, ... along the beam, from 0 to its travel: its share of the rail less its length with its seals. The
  poses `<id>-a` and `<id>-b` put every carriage at the start and the end of its share; `cad check --sweep` slides
  each through its travel. A carriage's anchors are `top` and `t1` to `t4` (its tapped holes, from its top), for a
  table fixed on it.
- `cad check` says `guide.holes` (the holes, their pitch and the end distance; `guide.end` where an end is past half
  the pitch), `guide.travel`, `guide.fit` (the rail on the face, a slot nut for its screws, its ends on the beam and
  clear of a beam joined across its face), `guide.budget` (what it adds to an error budget: said after the frame is
  solved, its beam sag the frame's own figure under the rail, the one `frame.deflection` gives, and the rail's estimate
  only where the frame is not solved) and `guide.jig` (a
  printed jig that centres the rail while it is screwed down, as a `rail-jig` fitting item).
- Each carriage's loads are held to its ratings at every pose (`joint.moment`): the weight of all it carries and the
  masses of `"loads"` hung on it, as a force and a moment about its middle on the rail's top, in its own frame.
  Each load over its rating (C0, MR, MP, MY), summed, is how much of the carriage it uses: past 1 it fails and names
  the rating, under 2 times over it warns. How they combine is an estimate, said as one.
- A task whose chain runs through a carriage's joint counts the rail's terms in its error budget (`task.accuracy`):
  its running parallelism and its carriage's play from its rule set (`spec`), the beam's straightness over the rail
  from the profile's, and the beam's sag. Where the frame is solved (the assembly has joins or a `"frame"`), the sag is
  the frame's own figure along the guide's travel, worst over the poses (`frame.deflection`), tagged as the frame's
  figures are (`estimate` while any join's spring is, `measured`, or `derived` with no joins); else it is the rail's
  own estimate, the beam pinned at its ends under its own and its carriages' weight. The beam's twist is a term too:
  the profile's `twist_per_metre` over the guide's length turns the carriage about the beam's axis, which moves the
  tool by that angle times the tool's distance from the axis (3.33° a metre over 500 mm with the tool 23 mm from the
  axis: 1.665° × π / 180 × 23 = 0.668 mm). Wheels and sliders, which run on the beam itself, take its straightness and
  twist the same way; rods and screws span between holders at their ends and take neither. A slide is solved at the
  middle of its travel as well as at its ends, where a carriage between two supports bends its beam most.
- Refused by name: a kind not built yet (a belt), a face that is not a beam's slotted face, `on` with a distance (that
  is `from`), a rail past the beam's end, a carriage its set has not got, and a rail too short for its carriages.

A carriage on V-wheels runs on a V-slot beam's own tracks, and a printed slider in or over a slot:

```json
"guides": [{ "kind": "wheels", "wheel": "v-wheel-solid", "wheels": 4, "on": "x1.top", "from": 50, "length": 400 },
           { "kind": "slider", "mode": "over", "size": 40, "on": "x2.top.1", "from": 100, "length": 200 }]
```

- For wheels, `on` is the face the plate lies over; its wheels run in the V tracks of the two faces either side, and
  `from` and `length` are the stretch of the beam it rolls along. The plate is a printed fitting (`wheel-plate`)
  `<id>-carriage-1` on the sliding joint `<id>-1`, from 0 to the stretch less its length over its wheels; the wheels
  are bought items `<id>-wheel-1`, ... held to the plate at its anchors `w1`, `w2`, ..., the ones on the second side
  on eccentric spacers. `cad list` counts the wheels, the plate's grams, and its screws, lock nuts, washers and
  spacers. The plate's anchor `top` takes what it carries.
- Where each wheel seats comes from the slot's track and the wheel's rim (`guide.fit`, with the axle's distance from
  the face). On a face with no V track (a plain T-slot) the guide is refused, saying why and what guides there
  instead. `guide.seat` compares the seat with the maker's own plate and warns when the eccentrics, on one side only, cannot take up the whole difference, `guide.preload` gives the eccentrics' range,
  and `guide.rating` each wheel's ratings, which rest on its plastic's contact pressure (an estimate).
- Each plate's loads are shared among its wheels at every pose (`joint.moment`), each wheel's radial and axial load
  over its ratings: past 1 it fails and names the most loaded wheel. The sharing is an estimate, said as one.
- A slider is a printed fitting (`slider`) on its sliding joint along the slot `on` names, over it (a shoe and a key,
  the default) or in it (`"mode": "in"`, a block under the lips, put in from the beam's end); `size` is its own
  length. Its clearance a side is the printer's fit, and `guide.friction` says its friction and wear rest on working
  figures until they are measured.
- The overlap check measures a beam by its envelope less its V tracks. A wheel is checked whole: its rim in the track
  is clear, and a rim out of the track, or a part or beam across the track's line (an end cap, a crossing beam), is
  found. A slider's key, which stands in the slot's opening, is left out of the check. `guide.fit` checks the rim's
  seat in the track.

Two smooth rods carry a printed carriage on linear bearings, and a lead screw drives it from a motor; an endstop homes
it. Each is placed by an address: the rods' holders at the ends of the stretch on the face, the motor plate before
it, the switch's mount where its address says:

```json
"guides": [{ "kind": "rods", "on": "x1.top", "from": 60, "length": 101, "endstop": { "at": "x1.front@82" } },
           { "kind": "screw", "guide": "g1", "screw": "t8-screw", "motor": { "model": "28byj48", "microsteps": 1 } }]
```

- A rods guide puts printed holders (`rod-holder`) at `<beam>.<face>@from` and `@from + length` (`<id>-holder-a` and
  `-b`), saddles screwed into the slots of the faces either side, one fasten a leg. The rods (`rod`, default `rod-8`)
  are bought items cut to the stretch, at holder a's anchors `r1` and `r2`; the carriage (`rod-carriage`,
  `<id>-carriage-1`) slides on the joint `<id>-1` with its bearings (`bearing`, default `lm8uu`) at its anchors `lm1`
  and `lm2`. Its travel is the stretch less the two holders, a millimetre's gap at each and the carriage with the
  nut's flange. `spacing` and `height` set the rods' place; their defaults leave room for what goes between and under.
  `"nut"` chooses the kind of slot nut the holders', the motor plate's and the endstop mount's screws go into: on a
  beam whose ends are both joined, a slide-in nut is shut in (`frame.nut` fails), so give `"nut": "drop-in"`.
  The carriage's anchor `top` takes what it carries.
- A screw guide names the rods guide it drives (`guide`). It adds a printed motor plate (`motor-plate`, `<id>-plate`)
  before holder a, the motor (`<id>-motor`, a motor item: give its `model` and any of `microsteps`, `duty`, `speed`,
  `current`, `driver`) at the plate's anchor `motor`, the coupler and the screw at its anchor `coupler`, a ball bearing
  for the screw in each holder (`support`, default `bearing-608`, or null) and the lead nut on the carriage's anchor
  `nut`. The motor drives the carriage's joint with `leadscrew` from the screw's set (its lead, diameter, pitch
  diameter and flank) and `friction` (default the set's, an estimate), so `motor.torque`, `motor.speed` and
  `motor.holds` read the drive's ratio as they do any lead screw. A lead screw's efficiency is the t8-screw set's
  formula, tan(a) / tan(a + atan(f / cos 15°)) at its pitch diameter: a T8 at friction 0.15 passes 66%, 52% and 36% at
  leads of 8, 4 and 2 mm. A hand-written `leadscrew` may give `pitch_diameter`, `flank` and `friction`; what it leaves
  out is `MOTOR_CHECK`'s (a T8's 1 mm under the diameter, 15° and 0.15), and the findings name it. `guide.drive` and `guide.coupler` (how far the shaft reaches into the coupler) say
  what was placed. A screw on a rail or wheels is refused: a rail's carriage is driven by a belt.
- An endstop's printed mount (`endstop-mount`) goes at a side face's address (`endstop.at`), the switch (`switch`,
  default `endstop-10t85`) on it; a flag on the carriage's far end meets its lever. Where that happens is the joint's
  lower end and its `home` (`guide.endstop`). A switch the flag cannot reach, or a mount over a holder's leg, is
  refused, naming the address where it trips at the travel's start.
- Each carriage's loads are shared between its bearings at every pose (`joint.moment`) against their static rating;
  a moment on one bush is taken as a couple along it, an estimate, said as one.
- Each rod's sag under the carriage, at the middle of the stretch, at the worst pose (`rods.span`), fails past 0.1 mm:
  the rods a beam the whole stretch long, their ends free to tilt in the holders (Roark's formula, an estimate). Give
  the rods guide `"sag"` (the most allowed, mm) for another limit, and `"fixity": "clamped"` where the holders hold the
  rods square (a quarter of the sag).
- A screw guide's screw is held to Euler's buckling load on its root diameter against the thrust its motor pushes at
  its holding torque, a stall or a crash into an end (`screw.buckling`), and to its first critical speed against the
  fastest its motor turns, the motor's `speed` where given (`screw.whip`): a failure past either, a warning past 80% of
  it. Its ends are pinned with a bearing in each holder, fixed at the motor and free at the other end without
  (`"support": null`), and the screw's whole length is taken. A screw set of your own goes in the workspace's
  `rules/`, with `"part": "leadscrew"` and its `root_diameter` (a T8 of lead 2: the kit's `t8-screw` with its lead
  2 and one start).

A timing belt drives a rail's one carriage: a pulley on a motor at the beam's end a, a toothed idler past the rail's
end, both belt ends in a printed clamp on the carriage. The belt guide names the rail guide and the motor, and places
the rest by addresses (`examples/bench` `axes/x-belt` is one, written by the edit commands):

```json
"guides": [{ "kind": "rail", "rail": "rail-mgn12", "carriage": "MGN12H", "on": "x1.top", "from": 30, "length": 300 },
           { "kind": "belt", "guide": "g1", "motor": { "model": "nema17", "microsteps": 16, "current": 1.2 }, "accel": 3000 }]
```

- It adds a printed motor plate (`belt-plate`, `<id>-plate`) at `<beam>.<face>@0`, its tab screwed into the face's slot
  and the motor (`<id>-motor`) hanging under it past the beam's end; the pulley (`pulley`, default `pulley-gt2-20`;
  `<id>-pulley`) on the motor's shaft; a printed clamp (`belt-clamp`, `<id>-clamp`) at the carriage's `top`, screwed
  into the carriage's own tapped holes; and the idler (`idler`, default `idler-gt2-toothed-20`; `<id>-idler`) on a
  printed block (`belt-idler`, `<id>-idler-block`) past the rail's end, which is the tensioner: its two screws go into
  slot nuts in the beam's slot, so loosened it slides along it. `idlerAt` places the block (default room short of the
  beam's end b), `across` moves the idler's axle off the belt's square line, `tension` sets each span (default 25 N, an
  estimate), `cut` says the length the belt is cut to, `height` raises the belt's middle over the face (the pulley
  further up its shaft), `belt` its set (default `gt2-belt-6`). The rail starts after
  the plate's tab and ends before the block, or the guide is refused naming where to put it.
- The motor drives the carriage's joint with `belt` from the sets (the pulley's teeth, the belt's pitch, stiffness and
  width), so `motor.torque`, `motor.speed` and the step's term in the error budget read 20 × 2 = 40 mm a turn. Its
  load is what the belt pushes: everything the carriage carries (the mass the motor checks count, a mass declared at
  the tool and the task's payload counted once, the larger) at `accel` (the guide's, else the task's, else 1000
  mm/s²), a load on the joint that `motor.holds` leaves out (it is not there at rest). The push goes either way along
  the travel, so on an upright or sloping axis it adds to the weight: 1.04 kg on an upright 2020 at 5000 mm/s² needs
  10.18 + 5.19 = 15.37 N. Its shaft turns square to the travel (`motor.axis`).
- `belt.length` gives the path by the belt's pitch line, the length to cut it (whole teeth that stretch to the path at
  the tension) and to buy, rounded up to whole metres (`cad list` shows `gt2-belt-6 x 1000 mm`). `belt.tension` holds
  each span, with the push and the weight along the travel, between the belt's least static tension and its rated
  tension. The motor holds the pulley, so the carriage hangs between the pulley's span a and the idler's span b, each
  as stiff as one over its length, and a push F changes span a by F b / (a + b) and span b by F a / (a + b): half each
  only with the two spans equal. The check walks the travel for where the spans differ most (on the kit's layouts, the
  travel's start, near the motor, where span a is short and takes most of the push), and says where the carriage is
  then, which span it is, both lengths and its share; `values.at` is that place, mm along the beam. On the bench's X
  axis span a takes 92% of the push there. `belt.rub` fails a run that rubs the beam, the rail, the carriage, the
  clamp or anything else on the carriage (by its box) anywhere through the travel, naming the run, the part and where;
  for a part on the carriage it gives the `height` that clears it by 1 mm. Its pass says how far the return run passes
  over the carriage's top (3.4 mm for an MGN12H on a 2020), the room a part on the carriage's free holes has under it.
  `belt.line` fails an idler off the pulley's line past 0.25° (an estimate). `belt.tensioner` says where the block
  must slide along its slot to tension the belt as cut, and fails when the slot has no room left there, saying how
  much shorter or longer to cut it. `belt.stretch` gives the belt's stretch under the push, the term `belt stretch` in
  a task's error budget.
- The belt is drawn where the carriage starts its travel and left out of the overlap check: its runs move with the
  carriage, so `belt.rub` holds them through the whole travel. The plate, the clamp and the block each report their
  grams, their margin and how they print, and pass printcheck as drawn.

## Optimised parts

`cad optimise` finds the stiffest layout of a flat part: where to put a fixed amount of material so the part bends
least under its loads (topology optimisation, by @rulecad/topopt). A problem is a file in the project's `problems/`,
with numbers as expressions like an object's (schema: `schemas/problem.schema.json`):

```json
{
  "title": "A lever",
  "uses": ["m5", "printer"],
  "material": "pla",
  "thickness": 6, "cell": 1, "volume": 0.5, "filter": 2.5,
  "space": { "at": [60, 0], "size": [140, 40] },
  "keep": [{ "at": [0, 0], "r": 6 }, { "at": [120, 0], "r": 5 }],
  "avoid": [{ "at": [0, 0], "r": "m5.clearance / 2" }, { "at": [120, 0], "r": 2.3 }],
  "supports": [{ "at": [0, 0], "r": "m5.clearance / 2" }],
  "loads": [{ "at": [120, 0], "r": 2.3, "force": [0, -20], "case": "down" }]
}
```

- **The space** is where material may go (a circle `r`, a rectangle `size`, a polygon `points`, in mm, or another
  design's part, `{ "part": "blank.body" }`, taken as its section halfway up, holes open). **Keep**
  regions stay solid (bosses round bolts), **avoid** regions stay empty (the holes, clearances).
- **Supports** hold the material within `r` of a point (a bolt's hole); **loads** push on it, in newtons, each in a load
  case. Cases are optimised together, each by its weight in `cases` (0: analysed, not optimised for).
- **The material** is a rule set with `modulus` (MPa) and `poisson`: `pla`, `petg`, `al6061`, `al7075`, `s275`,
  `ss304`, `ti64` come with rulecad. Printed values vary: measure yours.
- **Settings:** `volume`, the share of the space to fill; `cell`, the grid (smaller is finer and slower: a 140 × 40
  grid takes about half a minute); `filter`, about the thinnest member, in mm. Left out, the filter is a cell and a
  half, and never under two of the project's printer's lines (the thinnest wall it lays solid): on an X1C's 0.42 mm
  lines that is 0.84 mm, which only takes over on cells under 0.56 mm.
- **At a design's anchors:** any region, support or load can take `"anchor": "plate.pivot"` in place of `at`: the
  anchor of another design in the project, where it is as that design is built (x and y of it in a flat problem; a
  cylinder lies along the anchor's axis unless it names one, and an anchor with a `rotate` points along its z turned by
  it, as an assembly reads it). The problem then follows the design: move the plate's
  pivot and the support, the boss round it and the result move with it. A design built from this problem can't be
  named (it would need the result to be built): name the part it is fixed to.
- **In an assembly:** `"in": { "assembly": "bench", "item": "plate" }` places the problem in an assembly of the
  project. Its coordinates are then the item's own, as that item's design draws the result, and two more kinds of
  region open up:
  - `"joint": "hinge"` in place of `at`, on any region, support or load: where the joint is, read the way an anchor
    is. When the item is one end of the joint, it is the item's own anchor for it, the same in every pose; otherwise
    it is where the joint's parent anchor stands in the pose.
  - `{ "sweep": "gate", "through": "swing" }` under `avoid`: an item (or `item.part`) moved through a joint's range,
    the other joints held at the pose, kept clear at every step. By default there are enough steps that no point of
    the part moves more than half a cell between two; `"steps"` sets them. A flat problem keeps clear of all of the
    part that lies within the plate's thickness about its middle plane (`in.z`, by default half the thickness, a plate
    drawn up from z 0): an arm dipping 1 mm into the plate's top is kept clear as surely as one through it. Its
    sections are taken up the plate no more than half a cell apart, and closer where a face leans, so together they
    cover it to half a cell; each distinct one is a region. A part passing over or under the plate, or only touching
    its face, is no obstacle; holes in a section stay open, and the design cuts each exactly.
  The assembly is read in its pose (`in.pose`, default the one it shows). While it is read, the item itself, and any
  other built from this problem, is drawn without a result (its problem variables set to `none`), so its design must
  draw something for `none`: a blank of the space will do. Change the assembly (a joint's range, a part's size) and
  the problem follows it, so the result is optimised again. `cad check <project>/<assembly> --sweep` then shows the
  part built from the result is clear through the swing. Refused by name: a sweep outside `avoid`, a sweep of the
  item itself, a joint that doesn't move the part against the item, a part that never reaches into a flat plate's thickness,
  and more than 360 default steps (give `steps`, or larger cells).
- **Or a stress limit instead of a volume:** `"stress": "pla.strength / 3"` (MPa) finds the lightest layout that keeps
  every cell's von Mises stress under it, which rounds off the sharp inside corners where cracks start. It takes about a
  thousand steps, each with two solves, so it's slower: give it a coarse cell first. Give supports and loads some area
  (a hole's edge, a pad), as stress where a load meets a point has no limit. Once it settles, it sharpens the layout
  until under a tenth of it is grey. `cad optimise` reports the peak stress against the limit, and the peak of the part
  as drawn (each cell solid or empty) at the cells' centres and at its surface, and where: the surface is what
  `min_safety` reads, and is higher in a member that bends. The limit is judged at the surface, away from the cells
  beside a support or load (within 3 mm, where stress on a few points reads higher the smaller the cells, said as the
  analysis says it). A part over it there is optimised again, up to twice, holding the cells' centres to a lower limit
  (so it may come out heavier, and take two or three times as long); if it is still over, `cad optimise` warns with the
  figure and by how much. Check the final part with an `analysis` on a finer `cell`: a sharp corner that's within the
  limit on the optimiser's cells can still be over it on finer ones.
- **Robust:** `"robust": true` optimises the design as made, a little thin and a little thick (eroded and dilated
  copies) together. With a stress or strain limit, the lightest layout that keeps it on all three; a mechanism, the
  layout whose worst copy moves its output furthest, and with a limit, optimised under it. `cad optimise` prints
  the copies' peaks (and a mechanism's copies' travels). About three times the solves. A sharp inside corner of the
  space still stays sharp; topopt's README has the figures.
- **Variants**, picked as `name:variant`, set variables that have a tweak range, as an object's do.

`cad optimise <project>/<problem>` runs it, reports how far each load case moves its load and the stiffness that
gives, and draws the layout in `.preview/`. The result is kept, keyed by everything it's made from, so it's only
worked out again when something it depends on changes. `cad why <project>/<object>.<problem variable>` names what
that is: the problem file, its rule sets and values, the parts and anchors it reads (and the assembly, joints and sweeps), where its filter came from, and
the file the result is kept in.

Before it optimises, `cad optimise` (and `cad check`, for a design whose result is not kept yet) says what to expect:
the grid's cells, the most steps, and the time and memory it may take, from figures measured on an eight-core laptop
(`24 × 24 × 40 cells (23,040), up to 500 steps: expect about 43 minutes and 720 MB of memory`). A solid part can take
from half an hour to a few hours. An optimisation a design's build needs (on `cad check`, or any command that builds it) is
held to half the machine's memory (`CAD_OPTIMISE_MEMORY`, in megabytes, sets another cap): it runs on one thread where
the threads would hold more, and past the cap it stops with `optimise.memory`, naming `cad optimise
<project>/<problem>` to run it on its own first; the check then reads the result that run keeps.

**Shipped results.** A project can carry its problems' results with it, so that a first check of a solid part need not
optimise it for hours: `projects/<project>/results/<problem>.json` (`<problem>.<variant>.json` for a variant),
the densities `cad optimise` found, packed, and the shape drawn from them (a few hundred kilobytes for a solid part).
The examples' showcase ships its three parts' this way. When the workspace keeps no result for a problem, cad reads
its shipped one, if it is for this very problem (every value and rule figure it reads) and this cad's solver version,
and takes it as one made here: its shape too, where it was drawn with the problem's outline settings as they are now,
else it draws the shape from the shipped densities. `cad optimise` says `(from the project's shipped result, ...)`. A
shipped file that is for another problem (the problem has changed since), for another solver version, malformed, more
than 8 MB, behind a link or with a shape of more than two million triangles is not used: the run says why, and
optimises. On a check, a problem whose grid is past the memory cap is not read from a shipped file either (drawing
its shape holds memory by the cell too): `cad optimise` reads it. A problem with a stress or strain limit, or
a mechanism, is always optimised where it is used: its result holds a report a shipped file does not keep. A results file comes from whoever made the
workspace, as the designs do; the checks of the part still run on the shape. `node scripts/shipped-results.mjs
<project folder>`, in the rulecad repository, makes a project's results again (for the problems its objects are built
from by default); its test fails when they no longer match, or when this cad would draw the twisted tube's shape
otherwise.

A 3D result with a build direction is made printable before it's drawn: built up layer by layer from the bed, every
cell that nothing holds up (an icicle, a loose bit, a sheet hanging under an edge: whatever the optimiser's smooth
overhang filter let through) is emptied, with whatever rested on it; a bridge may run out half the printer's span,
in the optimiser's filter and in the cleaning alike, so a flat underside can open into holes that wide.
Kept regions always stay, and the optimiser is made to hold them up: a kept cell with nothing under it costs it as
much as the whole part's compliance. If there wasn't material enough to stand a kept region on, `cad optimise` says
how much of it is left hanging. Then the drawn surface is tipped back to the printer's overhang limit and any tip left
hanging in mid-air is lifted, and only the pieces that touch a support, a load or a kept region are kept (a few grey
cells away from the rest can close into a stray bit). `cad optimise` says how many cells it emptied and pieces it
dropped, and `cad check` tests the part for one piece and nothing starting in mid-air.

`cad optimise <project>/<problem> --watch [port]` runs it afresh and serves a live view at `http://127.0.0.1:8090/`:
the densities as they change (a 3D part as a surface you can turn, and from three sides), a chart of its compliance and how much it still changes, with a scrubber to look back at any earlier step, its run time and time left, the machine it runs on, and a button that stops the run. It shows the end for ten minutes after the run finishes.
It listens on this computer only. To watch from elsewhere, reach it through a private network such as Tailscale.
The page answers only when it is opened by one of this computer's own names (`localhost`) or by an address written
out in numbers (`http://100.101.102.103:8090/`, a Tailscale address), and only the page itself can stop the run: a
web page from another site can't read the view or press its button. To open it by another name, such as a Tailscale
name, give that name with `--allow-host` (`--watch --allow-host my-laptop`; several names may be given, or one
`--allow-host` with names separated by commas).

Every run is kept to watch again. `cad optimise` writes `.preview/<project>/<problem>-run.html`: the same page,
reading its steps from the file, so it opens with no server and can be sent to someone. Drag the slider or the chart
to any step. `cad preview <project>/problems/<problem>` (or the file's path) draws the result and writes that page.
A result made without its steps recorded (by building a design that reads it) shows its end and each step's
compliance; `cad preview <project>/problems/<problem> --fresh` runs it again to record the steps, and `--watch`
shows the run live. A 3D run shows its three views; the turning surface needs the live view.

A design uses it through a variable of type `problem`, which picks a problem by name:

```json
"problem": { "type": "problem", "value": "lever", "choice": ["lever", "lever:both", "none"] }
```

```js
export function main (v) {
  return extrudeLinear({ height: v.thickness }, v.shapes.optimisedOutline(v.problems[v.problem]))
}
```

A variant that sets the problem to `none` builds without optimising (`v.problems` then lacks it): a test rig drawn on a
plain base, or the parts a problem's regions name (`{ "part": "body:regions.mounts" }`), which must not need the problem
they feed.

`optimisedOutline` gives the outline as a 2D shape, its keep regions added and avoid regions cut exactly, so bolt
holes come out true.

### Solid parts (3D)

A problem whose regions have a z is solid. It has no thickness, and takes more kinds of region:
- **A box:** `size`.
- **A cylinder:** `r`, `length` and `axis`. It can be a teardrop: `"teardrop": "down"` for a boss, `"up"` for a
  hole. It gets a 45° point that way, so it prints. Up is the problem's `overhang` (+z when it's free), so the same
  problem prints either way up; `"+y"` and the like point it a fixed way. Along its axis, it has no point.
- **A ball:** `r`.
- **A named part of another design in the project:** `{ "part": "envelope.body" }`.

Supports and loads can be any region; a force has x, y and z. `"overhang": "+z"` keeps only material that prints
without supports standing that way up (a variable holding `"+z"` or `"none"` works too, so a variant can switch it).

A part made another way says so in place of `overhang` (one process to a problem; two are refused by name):
- **Milled:** `"mill": "+z"` (the tool cuts down from above). No undercuts: a cell is as solid as every cell
  between it and the tool. `cad optimise` says `milled from +z: no undercuts`, or counts the cells an avoid region
  or the space's own edge hides behind material. The `mill-3axis` rule set holds the walls, corners and pockets a 3-axis machine manages.
  `"tool": 2` is the end mill's radius (mm, at least a cell): no pocket narrower, every inside corner rounded to it,
  and `cad optimise` counts any cells still too narrow, in the design or in avoid regions (drill those holes). A flat
  (2D) problem milled from `+z` with a tool is a plate's profile cut through by an end mill. `"mill": ["+z", "-z"]`
  mills from several sides, a setup each: a cell stays only where no side's tool reaches it. `"mill"` can also name a
  variable holding `"+z"`, `"+z -z"` or `"none"`, so a variant switches it: the bench's `bench/lever:milled` is the
  lever cut from a 6 mm plate by a 4 mm end mill.
- **Cast or moulded:** `"cast": "+z"` for a mould drawn off one way, or `"cast": { "draw": "z", "parting": 6 }` for
  two halves drawn off both ways from a parting plane (mm along the axis; the space's middle when left out). `"draft": 15`
  (degrees) narrows the part towards the side it is drawn off: a wall steps a cell out every whole number of layers
  in 1 / tan(draft), so at least the draft, and `cad optimise` says the angle made (15° is a step every 3
  layers, 18.43°). A draft too shallow for the grid (3° needs 19 layers) is refused by name: draw it on the finished
  part instead (`mould-injection`: a degree or so).
- **Printed in a metal powder bed:** `"overhang": "+z"` with `"voids": "refused"`. Powder left in an enclosed void
  can't be got out, so `cad optimise` fails with each void's volume and centre: open it with an avoid region (an
  escape hole, `dmls.escape_hole` wide) or allow voids. The `dmls` rule set holds the process's limits.
  `"voids": "prevented"` keeps every pocket open as the part is optimised (a virtual temperature, kept under a cap:
  an enclosed void runs hot); any a keep region walls in are still errors.

Any problem can give `"feature"`, the thinnest member it makes, mm: for a printed part `"printer.wall_min"`, the
printer's two lines (0.84 mm on the X1C). Where a cell is as wide, every member already is, and `cad optimise` says the grid
holds it; up to three cells across, members narrower go as it optimises; wider is refused with the cells that would
hold it.

Any of them can also be `"symmetry": { "mirror": "y" }` (mirrored across the grid's middle planes; `"turns": 2` or
`4` about `"axis"` for half or quarter turns) or `"extrude": "x"` (one section all along x, a part cut from a bar).
A mirror or turn that would swap the side the part is made from for its opposite is refused by name (a mould in two
halves parted at the middle may be mirrored across its draw). `cad optimise` reports how grey every result is (`grey`
in `--json`: the share of the design neither empty nor solid) and warns when it is more than a tenth: the outline
drawn is then a guess. A 2D section milled or cast across its own plane often comes out so; give the problem in 3D or
make it from another side.

`cad optimise` draws the result's four views in `.preview/`. A design builds the result with
`v.shapes.optimisedSolid(v.problems[v.problem], { ops: v.ops })`, which adds the keep regions and cuts the avoid
regions exactly. The surface is a big mesh, so set the object's `"engine": "manifold"`. With `"overhang"` set, the
surface is also made printable: downward bumps smoothing leaves are filled, so nothing starts in mid-air (faces
smoothing tips a little past the limit stay, unless `"outline": { "tip": true }` asks for them to be tipped back:
that is off by default, as tipping them leaves new low corners, which slice as islands). An
`analysis` of a solid part voxelises it on the problem's grid.

The surface is drawn with many small triangles, and `cad optimise` thins them by default: the surface stays within
0.1 mm of where it was drawn (a quarter of an X1C's print line), closed, with no more overhang and no new tips, and
`cad optimise` says how many triangles it had and has. On the bracket bench's printable result that takes 75,592
triangles to 21,124 and 27.808 cm³ to 27.806 cm³ (34.48 g of PLA at 1.24 g/cm³ either way, 0.003 g apart), a quarter
of the size in a file or a link. `"outline": { "reduce": 0.05 }` keeps the surface closer (31,154 triangles on the
bracket), and `"outline": { "reduce": false }` keeps every triangle it was drawn with.

A part prints in one orientation and is loaded in another. Draw it as it prints, and turn it back for its analysis:
`"rotate"` (degrees about x, then y, then z, as JSCAD's `rotate`) then `"move"` (mm) put it in the problem's frame.
Both take expressions, so a variant can lie the part down:

```json
"analysis": [{ "problem": "bracket", "rotate": ["0 - 90 * side", 0, 0], "move": [0, "0 - side * bench.bracket_h / 2", 0] }]
```

Grids in 3D are solved by multigrid, with the solver's products shared over the machine's cores. A 16 × 16 × 40 grid
(about 10,000 cubes) takes a second or two a step, a 32 × 32 × 40 one (41,000 cubes) about five seconds on an eight-core
laptop and a 40 × 40 × 48 one (77,000 cubes) about thirteen, so a whole optimisation of a few hundred steps takes from a
few minutes to an hour. Finer cells cost more than their number: each step's solve takes longer to settle too. The
result is kept, so it's worked out once.

### Analysis

Any flat part, optimised or not, can be checked under a problem's supports and loads. An object's `analysis` names
the problem, and optionally a limit:

```json
"analysis": [{ "problem": "lever", "max_deflection": 0.5, "volume": "target", "tolerance": 0.01 }]
```

`cad check` then reports, for each load case, how far the part moves its load, its stiffness (N/mm) and its peak
stress against the material's strength, and the part's volume and weight. With `max_deflection` a case that moves
further fails; with `volume` a part whose volume is further than `tolerance` (a share) from it fails. A picture goes in
`.preview/`. A twist (forces that add to nothing, such as four round a rim) has no direction to move along, so it's
reported as the angle the part turns through, in degrees, under its moment (N·m), and its torsional stiffness (N·m a
degree).

On the problem's own cells the analysis is quick and coarse. A solid part's cubes are filled by the share of each the
part takes up, so a wall between cell centres still counts, but thin walls on big cubes still come out too stiff when
they bend. To check a final shape, give the analysis a smaller `cell`:

```json
"analysis": [{ "problem": "bracket", "cell": 0.8, "min_safety": 3 }]
```

The part is then analysed on those cells and again on cells a quarter bigger. For each load case, `cad check`
reports:
- **Stiffness and its change (`fea.settled`):** under 5% from the bigger cells and it has settled; more, and the cells
  are too big. With `min_safety`, the peak stress must move under 5% too, as cells can be fine enough for the
  stiffness while the stress is still some percent out.
- **Members too thin for the cells:** a warning when more than 5% of the part lies in members under four cells
  thick (what an opening of two cells takes away), where a cell's stiffness is a rough figure: use a smaller cell.
- **Peak stress, where it is, and the safety factor:** against the material's strength (its weaker one across a
  print's layers, where the rule set has `strength_z`), and its fatigue strength where it has one. With
  `min_safety`, a case below it fails; a case whose factor is under 1 (the peak over the strength, so the part is
  predicted to break) that nothing fails, with no `min_safety` or one under 1, warns, and any other is information. The stress is read at the part's surface (`@rulecad/fea`'s surface stress),
  where bending puts its peak: within a few percent of beam theory on members four cells thick or more. (Read at the
  cells' centres, half a cell inside, it came out 10 to 30% low, and a PLA cantilever beam theory puts at 2.6 times
  under its strength passed `min_safety` 3.) Peak stress at a sharp inside corner, or beside a support or load held
  at a few points, keeps rising as cells shrink, so read it with its change: give a corner a fillet, and a support
  or load the area it really acts on. When the peak is within 3 mm (and never under two cells) of a node a support
  holds or the case's load pushes, the finding says so (`values.beside`: `support` or `load`) and gives the peak
  away from every support and load too (`values.away`: its stress and where), which is nearer what the part reads
  when it is held over the face it really bears on: a PLA cantilever held at three points at its root reads 27 MPa
  beside them on 2 mm cells, where beam theory gives 15, and 14.7 MPa away from them. The peak beside the hold is
  still the one judged, against `min_safety` and for the warning without it, as the cautious figure.
- **Peaks in thin members (`fea.coarse-stress`):** a warning, with the problem and load case named, when a case's
  peak stress is in a member under eight cells through, where even the surface stress can be some percent out:
  check it on cells half the size.
- **The largest movement anywhere, and where.**

A report goes in `.preview/` (`<object>-report-<problem>.md`, and `.json`), with what the analysis doesn't cover. A
solid's analysis is kept in `.cache/analysis/`, so it runs once.

**Safety-critical parts.** A problem with `"critical": true` (a pedal, a lever, a bracket that holds people) marks
every part analysed under it as unverified, until a test or an independent analysis is recorded in the object:

```json
"verification": [{ "kind": "test", "date": "2026-11-02", "by": "J. Smith", "summary": "20 N straight down, three prints: 0.21 mm, 95 N/mm", "source": "results.json" }]
```

The analysis is a design aid, not engineering sign-off: anything that could hurt someone if it failed needs testing.

## Boards

A circuit board is an object whose .json says `"engine": "pcb"`. Its `main(v)` returns a
[tscircuit](https://github.com/tscircuit/tscircuit) board (circuits as code, from npm) built with `v.pcb`
(`@rulecad/pcb`: `npm install @rulecad/pcb` in the workspace, and for a board that leaves connections to the
autorouter, `npm install @tscircuit/capacity-autorouter@0.0.982` beside it, as pcb's README says); the build runs it into
Circuit JSON, and the bare board, drilled, becomes a part, so
previews, links, `cad show` and fit assemblies work as for printed parts. The copper (tracks, pads, vias) is drawn in the
2D views, not in 3D.

```sh
npx cad check keyboard/macropad-pcb     # tscircuit's design checks, JLCPCB's limits, the matrix
npx cad preview keyboard/macropad-pcb   # the board from above (copper, silkscreen) and in 3D
npx cad export keyboard/macropad-pcb    # <name>-fab.zip for JLCPCB, KiCad files, the matrix
```

- **One layout, three parts:** `v.pcb.fromLayout(v.layouts[v.layout].keys, pitch)` reads the same layout file as the
  plate and keycaps (each row lined up with the widest for its matrix columns), so the board's switches sit exactly
  where the plate cuts its holes. `keyboard/main-pcb` is the staggered 55-key board.
- **Keyboards:** `v.pcb.keyboard(v, keys)` makes a key matrix with a Pico beside it (`controller: beside`, every track
  drawn) or under it (`controller: under`: on header pins, components down, turned so its two pin rows sit in the
  gaps between key rows, clear of every switch housing, its USB out of the `mcu_side` edge; the matrix drawn, the
  Pico's 17 connections autorouted by tscircuit). Footprints come from rules (MX
  switch: `mx.pcb_*`, from KiCad's library; Pico: `pico.pin_*` and its GPIO map; diodes: `sod123`). Nothing is
  autorouted: the keyboard router draws columns on the front copper, rows and SOD-123 diodes on the back, then lanes
  beside the Pico, each a track and a gap (`track`, `clear`) clear of its neighbours.
- **The fab zip:** Gerbers under KiCad's Protel names (`.GTL`, `.GBL`, `.GTS`, `.GBS`, `.GTO`, `.GBO`, `.GTP`, `.GBP`,
  `.GKO`), plated and unplated drill files, a BOM in JLCPCB's columns and a placement file: upload it as it is.
  `.kicad_pcb` and `.kicad_sch` sit beside it, for `kicad-cli pcb drc` or finishing by hand (one way: changes made in
  KiCad don't come back).
- **2D views:** links to a board carry its drawings, made by tscircuit's circuit-to-svg: the board (both sides, front,
  back) and the schematic, laid out like a keyboard's (a switch and diode per key on the matrix grid, the Pico beside
  it with every pin named). The model page shows them in tabs over the 3D view, as images (nothing in them runs), with
  drag to pan, wheel or pinch to zoom, double-click to fit. `cad preview` writes the schematic as a PNG too. An
  assembly's link carries its board's views as well, so one link holds the whole build; picking the board in the 3D
  model (or the list) offers "Board view ›".
- **What a board tells its neighbours:** a built board adds `board_x`, `board_y`, `board_w`, `board_d` and (Pico
  under) `pico_x`, `pico_y` to its values, for assemblies to use.
- **In the case:** `case.controller: pcb` drops the cradle and puts the USB opening where the board's socket is
  (`usb_wall`, `usb_y` along the plate, `usb_drop` below it). `keyboard/staggered-pcb` puts it together: the board
  (with its Pico, `pcb-with-pico`) under a plate thinned by `top_clearance` for the header joints, in a case built
  from the board's numbers, every fit checked (switches on the board, plate over it, board and Pico in the case).
- **The matrix:** `<name>-matrix.json` gives each key's row and column and each line's GPIO, for firmware.
- **Versions:** `@rulecad/pcb` pins tscircuit's packages to exact versions (tscircuit moves fast).

### Speed
Fit checks find closest gaps through a grid of triangles (nearest cubes first), and remember overlap volumes between
placed parts in `.cache/overlaps.json`, keyed by each part's build and placement: the staggered keyboards' checks take
about 10 s, and a re-check after an edit measures only what the edit moved. The build cache keeps builds keyed by
what a build is made from: the design's code, its values resolved, its parts' names
and roles, the rule sets and the tool's own code that makes it (cad's modules a build runs through that shape what it
makes, and the code of the kit's packages a design calls); a rule's words, a label or the version change nothing it
builds, so they don't start one, and nor does a change to cad's checks. The finite-element results the strength checks
keep (`.cache/clip`, `.cache/link`, `.cache/mount`) are kept by the part, the loads, the material and the code that
works them out (`@rulecad/fea`'s, and cad's own that fills, holds and loads the part), so a cad upgrade that changes
any of that works them out again. The files of its project a design imports (the starter lid's `./box.js`, and whatever those
import) are part of what it is made from: a kept build lists them, and is used only while each reads as it did, so an
edit to a shared helper rebuilds every design that imports it. (A package a design imports, such as
`@jscad/modeling`, is not followed that way: it changes with an install, and the tool's own packages are in the key.)
For a design run in the sandbox cad works that list out itself, never from what the design sends back (which a design
can change): the files its code imports by a path, and those they import in turn, with every file of its project the
sandbox's import hooks saw it reach as it ran (an import whose path is built as it runs among them). A reply whose own
list names a file the hooks never saw, or one that is not a file of its project, is refused. And
its kept build is used only while every file of its project reads as it did:
an edit to any file of the project builds that project's sandboxed designs again, not only those that import it. What
cad writes there itself, the assembly and plate files directly in `assemblies/` (`assemblies/<name>.json`, plain
files only: a folder or a link with such a name is counted by what is in it or where it leads), is counted by its
name alone, not what it holds, so a plate packed again or an assembly edited does not build every part again;
a new one, or one taken away, does, once (about 20 seconds for a project of six gears on this kind of laptop, and every
plate is packed again on that run). That is sound only while a design can't read those files. The sandbox takes away
`process.setSourceMapsEnabled` and `process.chdir`, which make Node read a file (as a source map) or tell whether one
is there without an import, and a design can't import them (nor any path through one), whether or not the
file is there, nor by another name a disk may give it (other letters in capitals, or on a Windows disk a short name
such as `ASSEMB~1/KIT~1.JSO` or a stream such as `kit.json:x`; an ordinary name with a `~` or `:` in it, such as
`data~v2/`, is not refused). Nor may it name a path that leaves its project's folder, even one that leads back in (the
folder in other capitals, a link elsewhere in the workspace), or a name with a NUL in it: Node is never asked to look
for those. Its other files there (a helper, a `node_modules` folder) are its own, and counted. Whether such a file is
there a design may still find out by a way only Node's own look-up answers (a copy of an allowed package kept in the
project whose `package.json` names one as its `main`), but as their names are counted, a part made from that answer is
built again when one appears or goes. Nor can a design make a package it may import read a file for it: the WASM those
packages load (manifold-3d, for `@rulecad/shapes`' `ops('manifold')` and `@rulecad/flexures`' lamina mechanisms, and
for a board the copper pour solver's), whose loaders find their files by options and globals a design could change
for everyone (`Object.prototype.locateFile`, `URL`), is loaded before the design runs and kept, never read again
(issue #779).
A lamina mechanism's slow stages (its physics, a flooded frame's probe) are kept apart in
a folder of each design's own in `.cache/stages/`, keyed by their own inputs and by what works them out (the code of
`@rulecad/flexures` and the packages it calls, and the installed manifold-3d and `@jscad/modeling`), so a build that changes only what comes after them (a strap, a check)
takes minutes rather than the twenty a launcher's physics takes; the design's sandbox reads them and hands back what
it made for the tool to write. A sandboxed design runs in the same process as the code that works them out, so it
could hand back any text: its stages are kept for its code alone (its file, the files of its project it imports, and any `node_modules` folder in its project),
and an edit of the design, or of a helper it imports, works them out again (the two versions before are kept too, so
switching a branch and back finds them). A design run in the tool's own process (a trusted workspace) keeps its
stages across its edits. The print checks' findings (printcheck's islands, overhangs and the rest, which slice
the part layer by layer) are kept in `.cache/print/`, by the build, the printer's values and printcheck's version and
code, so a second `cad check` or a `cad release` of a part that has not changed reads them back (`--json` says
`"refs": { "print": "print checks: cached" }`); the checks of parts printed in place run every time.
`CAD_NO_CACHE=1` computes everything afresh (and keeps it).

A kept build holds each part's corners once, as the exact numbers the build made, and its faces as lists of those
corners, so a check on a kept build reads the very numbers a fresh build gives; a large part takes about a fifth of
the room it did. The whole of `.cache/` is held to 4 GB: before a run writes to it, the files least lately used go
until it fits, and the optimised layouts and their densities (`.cache/optimise`, `.cache/densities`), which take
minutes to make again, go only once nothing else is left. A design's own folder of stages or routes left empty goes
too. Set the size in megabytes with `"cacheSize"` in cad.config.json (`"cacheSize": 1024` for 1 GB), or
`CAD_CACHE_SIZE` for one run; anything removed is only made again when it is next needed. Deleting `.cache/` by hand
is always safe.

What is kept is read back only where cad kept it itself, for you, on this computer. A kept file is named by what it
was made from, which anyone with the same version of cad can work out, so a workspace that arrives with a `.cache/` of
its own (an archive, a copy, a shared folder, a repository with `.cache/` committed) could otherwise carry findings that
pass a part that fails, or a built shape that is not what its design draws. So each file cad keeps starts with a line
that vouches for it, made with a key of your own: made once, at random, the first time cad keeps anything, and kept in
`~/.config/rulecad/cache-key` beside your trust list (or in the file `CAD_CACHE_KEY` names), never in a workspace,
nor anywhere a design may read. A kept file made with another key, changed since, moved to another name, or kept by a
cad from before this check, is ignored, removed and worked out again: the first run after upgrading is as slow as a
first build. A key that cannot be made, or that `CAD_CACHE_KEY` puts inside the workspace, is said once, and that run
keeps its results for itself alone. The stages and routes a sandboxed design reads are checked by the tool before the
design starts, and the design is handed only a hash of each one's text to compare, never the key. A route cache you
share between your workspaces (`RULECAD_ROUTE_CACHE`) is vouched for the same way, so it serves all of yours. Keep
`.cache/` out of your repositories (the starter's `.gitignore` does): it is no use to anyone else.

### Assemblies: values from other parts
(An object can also read another object directly, outside any assembly: see "Other objects' numbers" under Variables.
That suits a case built around one board; `from` suits values that only mean something where items meet.)
An item's `from` sets inputs from other items' values, in the assembly's names: `"from": { "usb_y":
"board.pcb.pico_y" }`. Every item is built before any is placed, so positions can refer to items listed after them
(the board placed under the case's top while the case is built from the board's Pico position). `"place": false`
builds an item only for its values: the PCB build's print plates (`staggered-pcb-case`, `staggered-pcb-plate`) take
the board's numbers without the board being on the bed. In assemblies a board counts as a reference: checked, drawn
faint, never in a print file.

## Mechanisms printed flat

A design whose `main` returns `v.flexures.lamina({ … })` (see @rulecad/flexures, Lamina mechanisms) is a mechanism
drawn in one plane and printed on its side. `cad check` adds its own findings to the print checks: that it prints
free (nothing within the printer's gap of what it isn't joined to), that every step of its sequence is clear, that
nothing jams, that its catches hold, and that every flexure has a hard stop before its strain limit. `cad animate
<project>/<object>` writes the sequence, start to finish, as an animated SVG in .preview/: the frame drawn once, the
moving bodies in blue and the flexures in orange, drawn bent, holding a moment at each state. Under it, each driven step's force against its travel, with a marker that follows the frames; a mechanism that fires adds the shot in slow motion. The printer's
`print_gap` is the gap the checks hold it to.

## Parts printed in place

An object with `"printInPlace": true` is printed as one, its parts in the pose they're drawn in, and they move apart
once freed with a turn by hand (a gearbox printed whole: @rulecad/gears' `compoundPlanetary({ printInPlace: true })`
draws its teeth for it). Its parts are named (`return { housing, sun, planet_a, output }`), and `cad check` adds three
checks to the print checks:

- `inplace.bed`: each part has a face of its own on the bed, 1 mm² or more. A part that starts on another is printed
  onto it and fuses.
- `inplace.gap`: every two parts stand the printer's `print_gap` apart or more, measured by Manifold (the nearest pair
  and its gap on a pass, each pair too near on a fail). The first layer, where the plastic spreads by the printer's
  `foot`, is printcheck's `print.first-layer`.
- `inplace.first-layer`: on the bed, every two parts stand `print_gap` and twice the printer's `foot` apart, measured
  half a layer up, where the first layer spreads as it is squashed on.
- `inplace.support`: nothing needs a support, since none can come out from between parts that enclose each other. A
  bridge wider than the printer's `bridge`, an underside in mid-air or printed onto the part below, a ledge or an
  island fails here, where a part printed alone gets a warning.

The gaps need `manifold-3d` in the workspace (`"engine": "manifold"` objects have it already). To move the parts in
an assembly, draw each as an object of its own from the same numbers (the bench's `shoulder-pip-*` objects share a
module and read `pip`'s variables) and name them in the assembly's `"printInPlace": [items]`: they came off the bed
together, so the assembly order never takes them apart from each other. `cad order` fits them as one step and
`cad list` gives them one printed row, the one print's grams and minutes.

An assembly with a `gait` (EXAMPLES chapter 14) plays too: `cad animate <project>/<assembly>` writes the cycle as an animated SVG in `.preview/` (a side view of the legs and a plan of the feet and what they stand on) and its data as JSON. The model page plays the same cycle in its Motion panel. `cad machine <project>/<assembly>` on such an assembly describes it as a legged machine, an axis for each motor's shaft in the order its controller's slots are wired, and `cad plot <project>/<assembly>` with no drawing writes the gait as a step file for the streamer: `--cycles` of it (3) from a pose (`--pose`, by default the one shown) and back, every axis in each block, slowed where a motor cannot keep to the gait's period (`--period` to set it) and where a joint turns back, with a picture of each axis through the run in `.preview/`. A motor wired to a slot out of the streamer's order (X, Y, Z on a CNC shield; S0 to S7 on a Mega 2560) fails by name. The machine's `controller` is the bought board the streamer runs on: a `cnc-shield-v3` (an Uno, three axes, and the default) or an `arduino-mega-2560` (eight axes, the quadruped's). A motor on a driver of its own reaches its slot through its wire to the driver's breakout and the breakout's signal wire on to the Mega.

An assembly with a motor, or with gears that follow a joint, plays its drive: `cad animate <project>/<assembly>` writes `<assembly>-drive.svg`, the gears cut across their shafts through their teeth (up to three cuts side by side, a compound planetary's two rings each in its own), each part turning and moving as it does, the part with the load picked out. It turns the drive until the slowest part has moved about 60° (one to six turns; `--turns n` to choose). Each part's outline is drawn once and moved, so a gearbox stays a few hundred kilobytes.

## Checks

`cad check` checks each object in this order, and each finding carries its code. The list below is written from the
kit's registries of codes (`codes.mjs` in each package); the [page of finding codes](https://jonibach.github.io/rulecad/docs/finding-codes/)
has every code the kit gives, with what it means and what to do. The bed is the workspace's printer's (`printer.bed`,
from its rule set), never a size fixed here.

<!-- codes: checks, written by node scripts/codes.mjs --write from codes.mjs; do not edit -->
- **`schema`** (pass, warn, fail, refused): The workspace's files against their schemas. Correct the field at the place the finding names.
- **`units`** (warn, fail, refused): A unit in a file is not one rulecad draws in, or reads differently: every length is in millimetres. Give the figure in mm, or the unit the message names.
- **`var.no-rule`** (warn): Variables have no rule saying why they are what they are. Give each a "rule": why the value is what it is.
- **`lint.numbers`** (pass, fail): Every measurement is a variable: numbers other than 0, 1 and 2 in a design, or in the files of the workspace it imports, fail, as does a sum made of them alone. A file a script of the workspace wrote, that says so on its first line, is let through. Put each number in the design's variables, with its rule, or in a rule set.
- **`object.no-name`** (warn): The object has no "name". Give it the file's name, so links and releases say what it is.
- **`print.reference`** (pass): An object marked as a reference is not printed, so it gets no print checks. Nothing to do.
- **`print.base`** (pass, fail): How much of the part lies flat on the bed. It fails when nothing does: the part would stand on an edge or a point. Turn the part so that a flat face is on the bed (z = 0), or give it a flat foot to stand on.
- **`print.bed`** (pass, fail): The part's size against the printer's bed, from its rule set (printer.bed, the workspace's printer: one size, or a build volume [x, y, z]). Make the part smaller, split it into parts that are joined after printing, or turn it as the finding says when it would fit turned a quarter turn.
- **`print.bed-near`** (pass): Undersides that lie within a layer or two of the bed: they are laid down with the first layers, so they need no support. Nothing to do: a note of what is printed with the first layers.
- **`print.breakaway`** (pass): Undersides held by a breakaway support drawn into the model, with the gap the printer needs to snap it off. Nothing to do: snip the support off after printing.
- **`print.bridge`** (pass, warn): A flat underside held at both ends, against the widest gap the printer can span (printer.bridge). Shorten the span, add a pillar or a breakaway support under it, or turn the part so the span is not flat.
- **`print.closed`** (pass, warn): Whether the model is a closed solid: every edge met by faces on the other side. T-junctions and hairline seams under 0.01 mm count as closed; a wider gap, or faces turned inside out, is reported. Close the gaps the finding names (booleans of solids that only touch leave them: overlap them a little), and reverse any face turned inside out. Slicers often repair small gaps.
- **`print.empty`** (fail): The model has no faces, so there is nothing to check. Check that the design returns its solid: each face three or more corners, each [x, y, z] in mm.
- **`print.first-layer`** (pass, warn): Parts printed in place, against the first layer's spread: two parts on the bed nearer than printer.print_gap and twice printer.foot print as one. Move the parts apart on the bed, or lift one a layer off it.
- **`print.first-layer.sprawl`** (warn): The first layer's outline is long for its area (a ladder or a skeleton on the bed): edges are where a first layer lifts and curls. Make the footprint smaller and solid, and put open work higher up the part.
- **`print.inside-out`** (fail): Every face points inwards: the solid is inside out. Reverse every face's corners, or the exporter's winding.
- **`print.island`** (pass, warn): A point of the model that starts in mid-air, with nothing under it to print on. Join it to the part below, add a support, or turn the part.
- **`print.islands`** (pass, warn): Islands when sliced: a layer with a region that nothing in the layer below holds up. Join the region to the part below it, add a support, or turn the part.
- **`print.ledge`** (warn): A flat underside that reaches out past what holds it, held at one side only, further than the printer can lay a line on nothing. Shorten the ledge, chamfer it to the printer.overhang angle, or support it.
- **`print.mid-air`** (warn): A flat underside above the bed that starts in mid-air, held by nothing. Support it, draw a breakaway support under it with the printer's gap, or turn the part.
- **`print.off-bed`** (fail): The lowest point of the part is not at z = 0, so it does not sit on the bed. Move the part down (or up) so its lowest point is at z = 0: a design is built the way it prints.
- **`print.overhang`** (pass, info, warn): Sloped faces that lean out past the printer's overhang angle (printer.overhang). Where the part is sliced too, this is a note and the layers decide. Make the slope steeper than the overhang angle, add supports, or print the part another way up.
- **`print.overhang.sliced`** (pass, warn): Sliced, the layers that lie out past what the layer below holds at the overhang angle and a line. Make the slope steeper, add supports, or print the part another way up.
- **`print.pieces`** (pass, warn): How many separate pieces the model is: pieces loose from the main one print as loose parts. Join the loose pieces to the part if they should be one, or print them as parts of their own.
- **`print.unsliced`** (info): The model was not sliced ({ slice: false }), so the layer checks (islands, the first layer, the overhang as sliced) were left out. Leave slice on, with the printer's layer height (printer.layer), to have the layers checked.
- **`poses`** (pass): The poses checked. Nothing to do.
<!-- /codes -->

Two of them in more detail:

- **Closed solids:** every edge must be matched by faces on the other side. T-junctions (an edge covered by several
  shorter ones) count as closed, and so do hairline seams: a seam within 0.01 mm of another face, which booleans leave
  and no printer can resolve. Anything wider is reported as a hole.

- **Every measurement is a variable** (`lint.numbers`): numbers other than 0, 1 and 2 in a design fail, and so does a sum made of them
  alone that comes to another number (`(2 + 2) * 2`; a half, `1 / 2`, passes as `v.w / 2` does). The files of the
  workspace a design imports are read too (a helper beside it, and whatever that imports), each number named by its
  file and line, as `cad release` does before it tags (a .json file it imports is data, and isn't read). Numbers in comments, strings and regex patterns don't count.
  - **Generated data.** A file a script wrote, such as a spring's shape the beam solver found, holds the script's
    numbers, not the maker's. It says so on its first line, naming the script by its path from the file (and, after it,
    what it is):
    `// generated: ../shape-hinge.mjs wrote this, the sear hinge's shape for the job below`. Such a file is let
    through only when the script is a file of the workspace and names the file it writes (other than by importing
    it); otherwise its numbers are checked as any other, and the finding says why the line didn't count. A file
    written by hand never takes the line: its numbers go in the design's variables, or in a rule set.

Z is up and the bed is z = 0: a design is built the way it prints.
