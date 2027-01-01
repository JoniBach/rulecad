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

- [Commands](#commands)
- [Looking into a design, and changing it](#looking-into-a-design-and-changing-it)
  - [Reading a check](#reading-a-check)
  - [What `--json` answers](#what---json-answers)
  - [Projects and assemblies, by command](#projects-and-assemblies-by-command)
- [The workspace](#the-workspace)
  - [A workspace in a program](#a-workspace-in-a-program)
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
  - [Fits](#fits)
  - [Screwed joints: `fasten`](#screwed-joints-fasten)
  - [Pins, magnets and printed bolts](#pins-magnets-and-printed-bolts)
  - [Joints and poses](#joints-and-poses)
  - [Motors](#motors)
  - [Beams](#beams)
  - [A frame from a size](#a-frame-from-a-size)
  - [The lightest profiles](#the-lightest-profiles)
  - [Building it](#building-it)
  - [Guides](#guides)
- [How designs run](#how-designs-run)
  - [Sandbox](#sandbox)
- [Optimised parts](#optimised-parts)
  - [Solid parts (3D)](#solid-parts-3d)
  - [Analysis](#analysis)
- [Boards](#boards)
- [Speed](#speed)
- [Mechanisms printed flat](#mechanisms-printed-flat)
- [Parts printed in place](#parts-printed-in-place)
- [Checks](#checks)
- [Stability](#stability)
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
it fits, in about twenty minutes. [Your own part](https://jonibach.github.io/rulecad/docs/your-own-part/)
(`docs/guides/your-own-part.md` in the repository) goes on to shapes, a screw's hole, rounds, chamfers and a fit of
your own. [The worked examples](EXAMPLES.md) go on from there: parts, variants and a release, a lid on a hinge, a
model measured into rules, an optimised arm, a board, and a mechanism printed flat, each tested as written.

This page is the reference: every command below, then each part of a design in turn. What an assembly can hold
(screws, joints, motors, frames) and how designs run have pages of their own in [docs/](docs/), linked from the
sections they belong to.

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
npx cad import-kle layout.json keyboard/mine     # a layout from keyboard-layout-editor.com, into an existing project's layouts/
npx cad clone <github link to a .kicad_pcb> sea_picro   # a published board's circuit, into rules/, to redraw by rules
npx cad measure cover.3mf --rules cover --source "https://…"   # a model from elsewhere, measured into draft rules
npx cad measure beam.stl --profile profile-2020-mine   # a beam's profile from its maker's model or a DXF of its section
npx cad rules draft profile 2020-mine   # a beam's profile to fill from its maker's spec sheet; then cad rules check and draw
npx cad match legion-go/rail cover.3mf           # how closely a design matches that model, both ways
```

The keyboard examples below come from the project rulecad grew out of: a keycap, a switch plate, a case and their
circuit boards.

## Commands

Every command, what it is for and where this reference says more. `npx cad help <command>` (or `npx cad <command>
--help`) prints one command's forms and every option it takes; `npx cad help` lists them all.

| Command                                                               | What it does                                                                               | More                                                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `cad new`                                                             | A design from the template, a project, or an assembly (empty, or a frame from a size)      | [Projects and assemblies](#projects-and-assemblies-by-command)                                                     |
| `cad values`, `cad why`                                               | A design's variables, worked out; what one value rests on, down to its rules               | [Looking into a design](#looking-into-a-design-and-changing-it)                                                    |
| `cad set`, `cad add`, `cad move`, `cad remove`                        | Edits to a design, a project or an assembly, each checked before it is written             | [Projects and assemblies](#projects-and-assemblies-by-command)                                                     |
| `cad rules`                                                           | Every variable of a design and each rule it reads                                          | [Variables](#variables)                                                                                            |
| `cad rules list`, `cad rules find`                                    | The rule sets there are, yours and the kit's                                               | [Finding a rule set](#finding-a-rule-set)                                                                          |
| `cad rules check`, `cad rules update`                                 | Your rule sets checked; your copy of a kit's set brought up to date                        | [Your copies](#your-copies-of-the-kits-rule-sets)                                                                  |
| `cad rules draft`, `cad rules draw`                                   | A rule set started from a datasheet or a blank; a drawing of what a set says               | [Models from elsewhere](#models-from-elsewhere)                                                                    |
| `cad check`                                                           | A design checked for printing, an assembly for fit, a board for its fab                    | [Checks](#checks)                                                                                                  |
| `cad preview`, `cad animate`                                          | Six views as a picture; a mechanism's sequence, a gait or a drive, played                  | [Parts](#parts), [Motors](docs/motors-and-tasks.md)                                                                |
| `cad export`                                                          | A 3MF (or STL) for the slicer                                                              | [Parts](#parts)                                                                                                    |
| `cad link`, `cad show`                                                | A link that opens the model in a browser; the model on your display                        | [Links](#links)                                                                                                    |
| `cad variants`, `cad compare`                                         | A design's named sets of inputs; two of them, or two releases, side by side                | [Variables](#variables)                                                                                            |
| `cad status`, `cad release`, `cad history`, `cad diff`, `cad printed` | Versions: what has changed, a release, what was released and printed, how a print came out | [Versions](#versions)                                                                                              |
| `cad measured`, `cad coupons`                                         | A figure measured on a print, where an estimate was; the kit's test prints                 | [Measurements](#measurements-cad-measured)                                                                         |
| `cad measure`, `cad match`                                            | A model from elsewhere measured into rules; how closely a design matches it                | [Models from elsewhere](#models-from-elsewhere)                                                                    |
| `cad import-kle`, `cad clone`                                         | A keyboard layout; a published circuit board, to redraw by rules                           | [Variables](#variables), [Boards](#boards)                                                                         |
| `cad optimise`                                                        | The stiffest layout of a part for its loads                                                | [Optimised parts](docs/optimised-parts.md)                                                                         |
| `cad list`, `cad order`, `cad plates`, `cad kit`                      | What to buy and print, the order it goes together, the plates, all of it in one folder     | [Building it](docs/frame-building.md)                                                                              |
| `cad frame`, `cad beams`, `cad wires`                                 | A generated frame and its lightest profiles; a sheet per beam and its jigs; the wiring     | [Frames](docs/frame-sizing.md), [Building it](docs/frame-building.md)                                              |
| `cad machine`, `cad plot`                                             | A machine as plain data; a drawing or a gait as a step file                                | [Motors, gaits and drives](docs/motors-and-tasks.md)                                                               |
| `cad agents`, `cad trust`                                             | Notes for an AI agent in the workspace; what the workspace may run outside the sandbox     | [Looking into a design](#looking-into-a-design-and-changing-it), [Trust](docs/running-designs.md#trust-asked-once) |
| `cad help`                                                            | One command's forms and options, or the list of them                                       |                                                                                                                    |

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
schema, or variables that no longer resolve.

Options go before or after the names, and an option's value follows it or is joined to it by an `=` (`--bump minor`,
`--bump=minor`); a misspelt command or option is refused by name, and so is an option the command does not take
(`cad status home --torque 5`): `cad help` lists the commands, and `cad help <command>` (or `cad <command> --help`) one command's forms and every option it takes; `--json`
gives the answer as data on every command that answers with data, and is refused on the few that answer only in words
(What `--json` answers, below).

`cad agents` writes AGENTS.md, how an AI agent should design in the workspace: a short core. `cad agents <topic>`
writes a topic's note into `agents/` (frames, machines, boards, enclosures, gears, optimise and more;
`cad agents --list` names them), and CLAUDE.md includes each; the first time a design uses a topic whose note a
workspace with AGENTS.md lacks, `cad check` names the command (`agents.topic`, a note).

`cad --version` says which cad this is. Two switches for the tool itself: `CAD_NO_CACHE=1` builds afresh, and
`CAD_TRUST=1` runs designs in the tool's own process (see [Sandbox](docs/running-designs.md#sandbox)).

### Reading a check

`cad check` prints a line for each finding, each with its mark: `✓` a pass, `·` a note, `!` a warning and `✗` a
failure. It ends with the tally, such as `178 pass, 98 notes, 1 warning, 3 fail` (a level with none is left out), and a check longer than twenty lines
(an assembly's runs to hundreds) says its warnings and failures again near its end, together, so none is lost
among the passes. `cad check <design> --fails` prints only the warnings, the failures and the tally; with `--json` it
gives only those findings, and the `tally` still counts them all.

- **A pass is no proof where the design rests on a guess.** The tally says so beside the passes:
  `20 pass (the design rests on 3 estimates), 2 notes, 1 warning`. The line above it says which to test first, what it
  decides, and the small test piece to print: `Test first, of the 3 estimates it rests on: printer.pin_press, a fit …`.
- An overlap between two parts says where it is: the middle of the space they share and that space's size
  (`centred at [7.5, 6, 5] in a space 5 × 8 × 10 mm`). With `--json`, each pair in the finding's `refs.overlaps` has
  its `box` (`{ lo, hi }`, mm) and `centre`, and the finding's own `at` and `box` are the largest overlap's.
- What a printer does to a hole is read from the one printer the project names (`project.json`, else
  `cad.config.json`), whatever the assembly's `uses` lists: by the checks of screws, pins and magnets, of a motor's
  shaft in a hub, of a bearing's seat and of a joint that turns on a pin. The last three name the
  figure they read (`mk4.hole_comp`) and have the printer in `refs.printer`. A figure your set leaves out is the X1C's,
  and named as that. A printed beam is drawn for that printer's line width and held to its bed. An assembly's parts all
  come from its own project, so it has one printer.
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
  its `box`, `{ lo, hi }`. `code` names what was checked; [the page of finding
  codes](../../docs/guides/finding-codes.md) says what each means and what to do.
- A refusal's `code` is one of the same list's refusals (`design.missing`, `set.range`, `command.usage`, ...), or
  `cad.refused` for one with no code of its own yet: read its `message`. A value outside its variable's range is
  `set.range` whether `cad set` or `cad check --set` met it.
- What one of the kit's packages refused (a screw or a profile there is none of, a frame too small for its beams, a
  gear with too few teeth) keeps that package's code (`fixings.name`, `frames.fit`, `gears.input`), under cad's words
  for the item, the join or the guide it was in. A design's own error is `design.run`. An edit refused because the
  assembly would no longer build is `edit.build` (`frame.refused` for a generated frame), whichever package found it.

Other commands' `--json` (`cad values`, `cad rules list`, `cad list`, ...) give their own data, said with each.

Which commands take `--json`, and what each gives (`cad help <command>` says the same of one):

| Command                                                                                                                                                                   | `--json` gives                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check`, `new`, `set`, `add`, `move`, `remove`, `export`, `plates`, `plot`                                                                                                | the answer with its findings, above; an edit's `file` (its path in the workspace), `written`, `dryRun` and `changes`                                                                                                                                                                            |
| `status`                                                                                                                                                                  | `projects`: each project's `version` and `objects`, each with its `last` release, the `kind` of release its changes need (`first` before one) and the `reasons`, and the designs it does not list (`unlisted`)                                                                                  |
| `release` (and `--dry-run`)                                                                                                                                               | `releases`: each `tag`, `kind`, `from`, `reasons`, a project's `objects`, and whether it was `tagged` and `pushed`; nothing is said as it goes                                                                                                                                                  |
| `diff`                                                                                                                                                                    | `from`, `to` (null: now), `bump` (the release the changes need, null for none) and `reasons`                                                                                                                                                                                                    |
| `history`                                                                                                                                                                 | an object's `releases` (with what was `printed`) and what is `unreleased`; a project's `releases` and `ledger`; an assembly's `ledger`                                                                                                                                                          |
| `printed`                                                                                                                                                                 | the `entry` written and its `file`                                                                                                                                                                                                                                                              |
| `link`, `show`                                                                                                                                                            | `title`, `version`, `src`, `release` (false for a design with changes since its release), `short`, `size`, and the links (`view`, `stl`, `3mf`, and `markdown`, the one line `--md` prints) where they are short or `--long` or `--md` asks; else the `file` of `.cache/links` they are kept in |
| `preview`                                                                                                                                                                 | `files`: the pictures it drew (a problem's preview gives what `cad optimise --json` gives)                                                                                                                                                                                                      |
| `measure`                                                                                                                                                                 | the model's `size`, `min`, `max`, `volume`, its `stretches` and `sections` along the axis, the `lines` asked for, and the `drawing` and draft `rules` it wrote; with `--profile`, the `features` and slot `groups` found and the `files` written                                                |
| `match`                                                                                                                                                                   | `ok`, the `design`'s and the `reference`'s surface (`p95`, `max`, `mean`, `signed`, `level`), the `worst` places, the worst in each eighth `along` the longest axis, and the `pictures`                                                                                                         |
| `compare`                                                                                                                                                                 | the `files` of the picture, and `set` where `--set` was given                                                                                                                                                                                                                                   |
| `measured`                                                                                                                                                                | what moved (`entries`, `moved`); `--table`: the `rows` still unmeasured and the `printer`'s rule set by its own name (`x1c`), in the answer's shape; `--export`, `--strike`: their data                                                                                                         |
| `trust`                                                                                                                                                                   | what the workspace `asks` for, and whether it is `trusted` now                                                                                                                                                                                                                                  |
| `agents`                                                                                                                                                                  | the files `written`                                                                                                                                                                                                                                                                             |
| `coupons`                                                                                                                                                                 | the project `made`, its `objects` and the `measure` page                                                                                                                                                                                                                                        |
| `rules draft`                                                                                                                                                             | the `file` written, and `figures`, the count read from a sheet                                                                                                                                                                                                                                  |
| `values`, `why`, `rules`, `rules check`, `rules update`, `rules list`, `rules find`, `variants`, `optimise`, `machine`, `order`, `kit`, `list`, `frame`, `beams`, `wires` | their own data, said with each                                                                                                                                                                                                                                                                  |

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

| Command                                                                                                                                                    | What it writes                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cad new <project> [--title] [--description] [--material] [--printer]`                                                                                     | `project.json`, PLA unless told; refused if it is there, or the printer has no rule set                                                                                                                                                                                                                                                                                                                 |
| `cad set <project> field=value …`                                                                                                                          | A project's title, description, material, printer or `filaments.<name>.slot`; its objects are kept by `cad new <project>/<object>`                                                                                                                                                                                                                                                                      |
| `cad new <project>/<assembly> --assembly [--title] [--frame <kind> --inside x,y,z --profile <set> --join … --fitting … --feet … --caps …] [field=value …]` | An assembly, empty or a generated frame, expanded and checked before it is written, with the project's printer in its `uses` (`"uses": ["printer"]`), so a range can read the printer's rules (`--max printer.fit`), whichever printer the project names; its project too, where there is none. A kind other than fit is refused (a mechanism is a fit with joints, a plate is written by `cad plates`) |
| `cad add fit\|joint\|item\|beam\|loop\|pose\|fasten\|join\|guide\|load\|wire <project>/<assembly> --option … [field=value …]`                              | An entry, any field as `field=value` (`motor.model=nema17` nests); every name it gives checked against the assembly's items, a generated frame's beams included, and an item's object against the project's. A pose takes its name as `--name open` or `id=open`, then its joints' values (`hinge=90`)                                                                                                  |
| `cad set <project>/<assembly> <address>=<value> …`                                                                                                         | A field. An address is an entry's id and a field (`x1.at`, `hinge.max`), an entry by its place (`joins.3.kind`, `fits.0.min`), or a field of the assembly's own (`title`, `frame.join`, `task.speed`); a key with a dot in it goes in brackets and quotes (`frame.supports["z1.a"]`)                                                                                                                    |
| `cad move <project>/<assembly> <id> --at x,y,z \| --to <address> [--rotate x,y,z]`                                                                         | An item to a point or an address (a beam placed by its ends moves both ends, as one), or a guide to another face (`--to x4.top`) or along its own (`--at 40`)                                                                                                                                                                                                                                           |
| `cad remove <project>/<assembly> <id \| list.n \| id.field> [--with-refs]`                                                                                 | An entry or a field; refused while other entries name it, listing them, unless `--with-refs` removes them too                                                                                                                                                                                                                                                                                           |
| `cad remove <project>/<object> <variable>`                                                                                                                 | A variable of an object; refused while anything reads it (another variable, a variant, an anchor, its analysis, the shape's code, an assembly's item, expression or pose, another object that uses this one), listing each (What reads a variable in code, below)                                                                                                                                                                        |

A value is JSON where it is JSON (`8`, `true`, `[300, 300, 400]`, `{"kind": "bracket"}`), a list in brackets
without quotes (`[1515-openbeam, 2020-misumi-hfs5]`), and otherwise text; quote one with brackets or spaces for the
shell. A text standing where an object is asked for is its kind: `"join": "blind"` is `{ "kind": "blind" }`, so
`"frame.join.screw=M5 button"` keeps the blind.

**What reads a variable in code.** `cad remove` follows what `main(v)` is given through the design's `.js` and the files
of its project it imports: `v.h`, `const { h } = v`, `main ({ h })`, a copy (`{ ...v.tray }`) and a function they are
handed to. It names the file and line of each reader.

Where it cannot follow them (all of `v` handed to a package's function, a key worked out as the design runs), it
refuses too and says which line, as the variable may be read there. Where you can see that nothing there reads it, take
the variable out of the `.json` by hand and run `cad check`.

Each command keeps the file's layout, and checks the edit three ways before it writes anything:

- **Against the schema.**
- **Against what it could break.** A generated frame must still expand. A join's beams, a fit's parts, a fasten's
  items, a guide's beam, a joint's parent and child, a pose's joints, a wire's ends and route (its anchors, path
  joints and runs along a beam's slot), a loop's anchors, a load's joint and anchor, a placed or mounted item's
  address, and an item's object and variant must be there: in the entry changed, and in every other entry that had
  them before.
- **Against what the build reads.** Each number written as an expression must name rules of a set in the assembly's
  `uses` or an item's values, as cad check reads it, and keep within the field's bounds once worked out. The build's
  own first steps, which expand the frame, its joins, panels, mounts, wire runs and guides, must not refuse it.

A bad edit is refused by name with nothing written: `--json` gives the refusal as `{ "format", "command", "error": {
"code", "message", "file", "path", "refs" } }`.

`--dry-run` does it all and writes nothing. Done, it prints each change (`set frame.feet: "levelling" → "foot"`) and
the checks; `--json` gives `{ "format", "command", "subject", "kind", "file", "written", "dryRun", "changes": [{ "op",
"path", "before", "after" }], "findings" }`, the findings in the kit's one shape (What `--json` answers, above).

A generated frame's beams are not in the file, so `cad set` and `cad move` refuse them by name (`edit.generated`):
change the frame's own fields, or write it out with `cad frame <ref> --expand` first.

| Refusal                                            | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `project.exists`, `assembly.exists`                | `cad new` of one that is there, or a field given to `cad new <project>` or `--material` or `--printer` given to `cad new <project>/<assembly> --assembly` that differs from the project's own (they are the project's: `cad set <project> material=PETG`, as the refusal names). Fields that match it change nothing and pass, so a step can run twice. Where the project is not there, the assembly makes it with them, each checked as `cad new <project>` checks it                                                       |
| `project.printer`                                  | A printer with no rule set                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `project.material`                                 | A material printed fittings cannot be sized from: anything but PLA, PETG or a rule set in `rules/` giving strength, modulus and density. Every frame command reads the project's material as it builds the joins, guides and panels, so one it cannot read would stop them all                                                                                                                                                                                                                                               |
| `edit.kind`                                        | An assembly kind other than `fit`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `frame.refused`                                    | A generated frame the generator refuses (a portal with nothing holding its feet, an end-tap join its profile cannot take)                                                                                                                                                                                                                                                                                                                                                                                                    |
| `edit.address`, `edit.ambiguous`, `edit.generated` | An address nothing has, an id two lists share, a generated frame's part                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `edit.object`                                      | An item's object, variant or assembly the project does not have (`no object "bsae" in boardbox (did you mean "base"?)`)                                                                                                                                                                                                                                                                                                                                                                                                      |
| `edit.rule`                                        | A number cad check could not read: a name that is no item and no rule set in `uses` (`"abc"`, or `printer.fit` where `uses` leaves out printer), a rule its set does not have (`printer has no rule "lift"`), or a value outside the field's bounds once worked out (a mass of `0 - printer.layer`). Taking a set out of `uses` that an entry reads is refused the same way                                                                                                                                                  |
| `edit.build`                                       | What the build's own first steps refuse, as cad check would: a guide's stretch past its beam's end, a join of a kind there is none of. A step that needs a number only the build knows (an item's value) is left to cad check                                                                                                                                                                                                                                                                                                |
| `var.unknown`, `var.referenced`                    | `cad remove <project>/<object> <variable>` of a variable that is not there, or one something reads (each listed in `refs`)                                                                                                                                                                                                                                                                                                                                                                                                   |
| `edit.part`, `edit.incomplete`, `edit.duplicate`   | A name that is not in the assembly, an entry missing what it needs, an id already taken. A name the build makes counts as there only where an entry makes it, by its exact pattern: a repeated item's copies (`key-0`, `key-0-3`), a mounted item's mount (`psu-mount`), a panel's clips, hinges, leaves, handle and catch, a levelling foot's pad, a join's fitting (`y1-x1-bracket`), a wire's clips, a guide's parts (`g1-carriage-1`) and joints (`g1-1`, `door-hinge`). So `rail-3` is no name where `rail` is one beam |
| `edit.referenced`                                  | `cad remove` of what other entries name (each listed in `refs`)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `edit.renumber`                                    | `cad remove` of a guide while guides after it have no id of their own: they are named g1, g2 .. by place, so they would be renamed                                                                                                                                                                                                                                                                                                                                                                                           |
| `edit.dangling`                                    | An edit that leaves another entry naming what is no longer there: a beam renamed or removed that a join, a load, a wire or a mount names, a frame changed or removed whose beams a join or a guide uses (each listed in `refs`). A name that was already missing before the edit is left to `cad check`                                                                                                                                                                                                                      |
| `edit.move`                                        | A move its entry cannot take (a beam placed by its ends sent to an address)                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `schema`                                           | The edit leaves the file outside its schema                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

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
  `design.time` or `design.memory` (see [Sandbox](docs/running-designs.md#limits)). `CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY` set them for one run.
  A value above the default is used once you have trusted the workspace (`cad trust`), as `"sandbox": false` is;
  until then the default holds, so a workspace cloned from elsewhere can't take the limits away by itself.
- `targets`: optional. `show` puts a model on display: a module of yours, exporting `show({ title, ttl, mesh, card })`
  (lib/targets.mjs describes it): a second display, a slicer. `shorten` stores a link's data for
  short links (`gist`: a secret Gist, through the `gh` command). Leave one out and `cad show` says so, and links stay
  long. `gist`, spelt exactly so, is the kit's own target; any other name is a module of yours, a path inside the
  workspace, and is asked about once (see [Trust](docs/running-designs.md#trust-asked-once)).
- Designs are ES modules that import JSCAD themselves, so the workspace needs `"type": "module"` and
  `@jscad/modeling`. Circuit boards need `@rulecad/pcb` as well.
- Previews need Chrome or Chromium: `$CAD_CHROME`, else the usual install paths.
  cad shows that Chrome the page from a small server on this computer for the few seconds a picture takes. The
  server answers only to this computer's own names and addresses, so a web page open in your browser can't read the
  part from it.
- Designs are code: run only designs you trust. Links and rule files are data and never run.

### A workspace in a program

A program that uses cad as a library (an editor, a language server, a test) opens each workspace it works on, and one
process can hold several:

```js
import { openWorkspace } from '@rulecad/cad/workspace';
import { memoryHost } from '@rulecad/cad/host';

const files = (printer) => ({ 'cad.config.json': JSON.stringify({ printer }) });
const a = openWorkspace('/a', memoryHost(files('mk4'), { root: '/a' })); // held in memory
const b = openWorkspace('/b', memoryHost(files('x1c'), { root: '/b' }));
console.log(a.printerOf(), b.printerOf()); // mk4 x1c
```

A workspace on the disc is `openWorkspace('/Users/me/designs')`, and a design is built in it with
`build(locate('home/soap-tray', { workspace: w }), {}, { workspace: w })`.

`openWorkspace(root, host)` gives `{ root, host, config, configError, ruleDirs, paths, printerOf, notes }`: the folder,
the host its files are read and written through (Node's file system unless given, `nodeHost` from
`@rulecad/cad/host-node`; a memory host's root must be the workspace's), its `cad.config.json` over the defaults (read the first time it is asked for, a file that doesn't read
kept as `configError`), its rule folders (its own `rules/`, then the kit's), its folders (`paths.cache(…)`,
`paths.exports(…)`) and the printer a project prints on.

`locate`, `build`, `resolve`, `checkObject`,
`checkAssembly` and `buildAssembly` take `{ workspace }`; `withWorkspace(w, fn)` runs any other call in `w`, through
every `await`.

A build reads only its own workspace's settings, rule sets and files, through its own host, and keeps
what it makes in that workspace's `.cache/`. A host set with `useHost(memoryHost(files))` is a workspace of its own at
the memory host's root, with no `CAD_WORKSPACE` needed. Code that imports `WS`, `paths`, `config` or `RULE_DIRS`
works on: `WS` is the command's workspace, found as above, and the others read whichever workspace a call runs in.

cad's core (`/host`, `/workspace`, `/design`, `/schema`, `/edit`, `/explain`, `/links`) also loads in a browser
through a bundler, with the workspace and the kit's files held in memory: a page has no sandbox, so it builds only
the designs it trusts ([cad's core in a browser](docs/running-designs.md#cads-core-in-a-browser)).

The library prints nothing. What it has to say (a kit's rule set copied into `rules/`, an optimisation begun, a
setting it could not use) is a note: kept in the workspace's `notes`, and on a build's result as `notes` where the
build said anything. The `cad` command prints them on stderr as they come.

### Finding a rule set

`cad rules list` prints every rule set there is, the workspace's own (in `rules/`) and the kit's, by name, one line
each: its name, its part (motor, profile, slot_nut, or none for a printer or a material), what its file says it is,
and how many rules it has of each kind (`27 rules: 23 spec, 1 community, 3 estimate`); a set of the workspace's own,
or its copy of the kit's, says `(yours, in rules/)`.

A word keeps the sets with it in their name, part or description, and `--part` those of one part:
`cad rules list nema --part motor` prints `nema14` and `nema17`. `cad rules find <word>` is the same with the word
required. `--json` gives `[{ name, part, what, rules, kinds, own }]`. A word nothing matches, a part no set has, or a
set named in `cad rules check`, `draw` or `update` that does not exist is answered with the name it most likely meant
and at most nine others close to it (`2020-misumi-hfs5`: did you mean `profile-2020-misumi-hfs5`?), never the whole
list.

The table of sets in [@rulecad/rules' README](https://www.npmjs.com/package/@rulecad/rules) is written from the same
list.

### Your copies of the kit's rule sets

The first time a design uses one of the kit's rule sets (`x1c`, `m3`, `pla`), cad copies it into `rules/` and from
then on reads only that copy: the workspace keeps every figure its designs were built on, and your measurements are
edits to your copy. A later version of the kit may correct a figure or add rules, and the copy keeps what it had until
you take them. `cad rules check` says when:

| Note            | What it says                                                                                                | What to do                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `rules.changed` | The kit has a different figure for a rule, checked after your copy's was, and your copy's is not `measured` | `cad rules update <set>`                                                                |
| `rules.new`     | The kit's set has rules your copy lacks                                                                     | `cad rules update <set>`, or copy the ones you want by hand                             |
| `rules.same`    | Your copy is the kit's set word for word: nothing in it is yours                                            | Keep it, or delete it: the next design to use the set copies in the kit's as it is then |

`cad rules update <set>` brings `rules/<set>.json` up to the kit's and prints each change: a figure the kit checked
after your copy's was (`13.8 → 14`), the kit's new rules, and the same figure with more said of it (its range, a newer
source). It keeps every figure of kind `measured`, every figure you checked on or after the kit's date (your own
word), and every rule the kit has none of.

`--dry-run` prints what it would change and writes nothing; `--json` gives it as `{ changed: [{ rule, from, to }],
added, refreshed, fields, kept: { measured, newer, own } }`. A figure that changes can move a printed size: check the
designs that use the set afterwards. So that a correction of yours is never taken for an old figure, record it with
`"kind": "measured"` (or today's date in `checked`).

### What `cad rules check` holds a set to

`cad rules check [<set> …]` checks the workspace's rule sets and the kit's, and exits 1 when any set fails, so a
script or CI can rely on it. Every rule says what it is (`rule`), how far to trust it (`kind`: measured, spec,
community, default, derived or estimate), where it comes from (`source`, not blank) and the day it was last checked
(`checked`, a real day, `YYYY-MM-DD`, no later than today); a variant (a maker's part number) says the same of the
figures it changes.

Units are among `vocabulary.json`'s. A part's set (`"part": "motor"`) uses the vocabulary's names, and every set is
held to sense: a bearing's bore inside its outside, a motor's square pattern of holes inside its face, a density in
g/cm³ (`rules.sense`: 1260 is kg/m³ written as g/cm³, a thousand times out), a Poisson ratio from 0 to 0.5.

A set from `cad rules draft` that is still the draft's warns `rules.draft`, naming the figures left, and fails while
every figure it needs is still a placeholder; a set from `cad measure --rules` warns while its figures keep their
placeholder names. `schemas/rules.schema.json` asks the same of `kind`, `source` and `checked`, so an editor flags
them as you type; `cad check` of a design that uses a set without them warns, and `cad rules check` fails it.

## Links

`cad link <project>/<object>` (and `cad show`) prints three links to the model page (`viewUrl`; a public one by
default): view the model in a browser, or download its STL or 3MF as soon as the link opens. The model travels in the
link's fragment, which never reaches the web host, so the public page can open private designs.

A link records exactly which version it holds (`keyboard/keycap@0.1.0`, or `+changes` if it isn't a release). The page
is `@rulecad/viewer`: host your own copy anywhere and name it in `viewUrl`. When a workspace names a page other than
the kit's own, `cad link` says so in one line (on stderr), so that a workspace from elsewhere can't send your links to
another site unseen.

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
  prints on any printer. `cad why`, `cad rules` and the model page's rules sheet show which printer that was
  (`printer.line (x1c)`; `printer: "x1c"` with `--json`), and `cad measured --table` lists the rule by the printer's own
  set (`x1c.line`). A design that names a printer's own set (`"uses": ["x1c"]`, `x1c.line`) reads that one, as it
  always has.

  The kit has `x1c` (Bambu Lab X1C), `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4) and `ender3-v3` (Creality
  Ender-3 V3); only the X1C's holds figures measured on a print, and the others' are the makers' published figures
  (the build volume, the nozzle) or estimates. `cad rules draft printer <name>` writes a set for another printer,
  every figure the X1C's marked as an estimate to set; the guide [Your
  printer](https://jonibach.github.io/rulecad/docs/your-printer/) takes it from there to measured figures.

- **Other objects' numbers:** `"uses": ["macropad/pcb"]` reads another object as a rule set named after it:
  `pcb.board_w` in an expression, `v.pcb.board_w` in code. It gets the object's variables and, from a board, its
  outline (`board_x`, `board_y`, `board_w`, `board_d`) and, in code, where each of its parts is (`v.pcb.board_parts`),
  a shaped board's outline (`board_outline`) and its mounting holes (`v.pcb.board_holes`, each `{ x, y, d }`).

  So a case follows its board: change the board and the case rebuilds around it. `"macropad/pcb@^0.2.0"` also checks
  the version; `"macropad/pcb@0.2.0"` reads that release. `cad rules` shows each borrowed number with the object and
  version it came from; two objects can't read each other.

- `show`: on the rules card `cad show` hands its target (six at most). `interface`: other parts depend on it
  (versioning will compare these).
- `tweak: { min, max }`: may be changed with `--set`, within the range. Both ends are plain numbers (an expression
  there is refused by name). Variables without one are fixed by their rule. On an assembly,
  `--set <item>.<variable>=<value>` builds that object item at the value (`cad check`, `preview`, `export`, `show`,
  `link`, `animate`, `cad list`, `wires` and `beams`); a name that is not one of the assembly's object items and that
  object's variables is refused by name, never passed over.

  The commands that make a build from the file as written (`kit`, `plates`, `order`, `frame`, `machine`, `plot`,
  `measured`) refuse `--set`: write the value with `cad set`.

- Inputs that hold names or text, not numbers (the design reads them; expressions can't), all settable with `--set`
  and `cad set`, which keep the text as typed (`legend=007` stays `007`, never the number 7):
  - `choice: ["dsa", "oem"]`: one of a list.
  - `"type": "text"` (with `max`, characters): free text, e.g. a keycap's `legend`.
  - `"type": "anchor"`: one of 9 places on a face, `tl tc tr / ml mc mr / bl bc br`, for placing a legend.
  - `"type": "layout"` with `choice` and `fields`: a layout file the design builds from (or a built-in like `grid`).
    The design gets `v.layouts[name]`: the file, plus `keys` (each key's centre and properties), `width` and `depth`.
    `fields` names the key properties it reads besides place and width, so a release only counts changes to those:
    the plate reads `["u"]`, so changing a legend in the layout isn't a change to the plate.
- `display`: inputs for the on-screen copy only (`cad show`; `mirror`, its first name, still works), e.g.
  `{ "smooth": 24, "legend": "" }`: fewer segments, no legends, so a big assembly fits a display's face limit. They
  win over everything; checks, exports and links use the real values.
- `variants`: named sets of inputs, `{ "legend-f": { "profile": "oem", "row": "R3", "legend": "F" } }`, built as
  `keyboard/keycap:legend-f` by any command and in assemblies (`"object": "keycap:legend-f"`). Versions are the design
  over time; variants are alternatives side by side. Adding one is minor; changing or removing one is major. A
  variant's name (a problem's too) goes into the names of the files cad writes, so one with a slash, a backslash or two dots together
  is refused.
  - `cad compare <project>/<object> <a> <b>` draws two of them, or two releases, in one picture; with `--set` both are
    built at the values given, and the picture's name says so (`keycap-dsa-vs-legend-f-legend=F.png`).
- `v.shapes`: helpers every design gets: `text({ text, height, stroke })` (JSCAD's single-line font, one scale for all
  text so punctuation stays small, each straight stroke thickened to whole print lines, dots drawn round, and ↑ ↓ ← →
  as arrows), `anchor(face, size, at)` (where something goes on a face, by anchor), and `cut(a, b)` (a subtract that
  only touches a's faces near b; JSCAD's own splits every face along b's planes, which can leave slivers far away).

  Its seats for bought parts, `shaftBore`, `bearingSeat`, `plainBearing` and `pulleyBore`, are reported by `cad check`
  as `v.fixings`'s holes are (`seat.drawn`): what each was drawn to, the fit it rests on and that fit's kind (a press
  fit on a shaft is an estimate until it is measured).

- `v.flexures`: compliant mechanisms (`@rulecad/flexures`): `leaf`, `fixedGuided`, `parallelGuide`, `serpentine`,
  `notchHinge`, `bistable`, `livingHinge` as shapes, each with a `<name>Model(shape, { E })` giving its stiffness and
  the strain at a travel, and `printable({ ...shape, travel, material, model }, printer)` for how it prints. Drawn
  flat: bending along y, width up z, so a flexure bends within its layers.

  Each snap pin drawn with `v.flexures.snapPin` (or `v.fixings.snapPin`) is kept with the build and held by
  `cad check` to the strain a pin named in a fit is held to (`pin.strain`: `fixings.snap_pin_pla` in PLA,
  `fixings.snap_pin_brief` in any other plastic): one whose halves would bend past it fails, naming the barb (`lip`) and the slot that would pass.

- `v.motors`: motors (`@rulecad/motors`): `motorModel`, `mount` and `bore` for the holes a part needs round a motor
  and its shaft, `performance` for its torque and speed. Each takes a motor's model or its name in the catalogue
  (`v.motors.mountModel('nema17', { plate })`). In an assembly a motor is an item (see [Motors](docs/motors-and-tasks.md)).
- `v.fixings`: screws, nuts and inserts (`@rulecad/fixings`), bound to the project:
  `hole('M3', { kind: 'pilot', at })` for a hole sized by what it is for, `counterbore`, `countersink`, `nutPocket`,
  `nutTrap`, `squareNutSlot` and `insertBoss` for seats, `screw`, `nut`, `washer` and `insert` as light reference
  solids, `thread` for one cut to print, and `engagement`, `seating` and `lengthFor` for first sums.

  Each reads the workspace's own thread set (`rules/m3.json`) before the kit's, the project's printer and (for what a
  thread is in) the material the design names, else the project's, so a design types no diameter and passes none.
  `cad check` lists what each call drew and the rule it rests on (`hole.drawn`, `counterbore.drawn`, ...).

  In an object that is not printed (`"role": "reference"` or `"board"`: a bought circuit board, drilled by its maker),
  a hole is drawn to its rule's figure as it stands, with no hole compensation. A design may also import
  `@rulecad/fixings` itself: then it reads the kit's sets only.

- `v.frames`: beams and profiles (`@rulecad/frames`): `profileModel` for a profile's figures, slots and faces
  (`v.frames.profileModel('2020-misumi-hfs5').slots['slot-6-misumi'].opening`, to draw a tab that drops into a slot),
  `slotModel`, `beamModel`, `beam` and `outline`. A profile measured into this workspace's `rules/` (`cad measure
--profile`) is read before the kit's, with its outline. In an assembly a beam is an item (see [Beams](docs/frames.md)).
- `v.gears`: gears (`@rulecad/gears`): `spur`, `rack` and `internal` as shapes, from a module and teeth, each with its
  model (`gearModel`, `rackModel`, `internalModel`, given the `width` to carry it) and `printable(model, printer)`.
  Every library that has one takes `printable(model, printer)` and gives findings. Drawn flat: the axis up z,
  the first tooth on +x, the face on the bed. Two gears in an assembly mesh with a joint's `mesh` (see [Joints and poses](docs/joints-and-poses.md)).
- A rule set can also carry `"footprints"` (pad data from @rulecad/pcb's `fromKicad`, with its source), which a
  board's code reads as `v.parts.footprints.usb_c`.
- `cad clone` writes a rule set with a `"circuit"`: a published board's parts, pads, nets, planes and outline, read
  from its `.kicad_pcb` (a file, or a GitHub link: pinned to the commit, with the repository's licence). A board's
  code reads it as `v.sea_picro.circuit` and builds from it with @rulecad/pcb's `clone`. Its rules (`width`, `height`,
  `thickness`, `layers`) are `kind: derived`, with the source and its licence.

  A reciprocal licence (CERN-OHL-S, share-alike) carries over to boards made from it: keep such a rule set apart from
  your others. It reads up to 64 MB for the board and for each 3D model of its parts, from a file or downloaded: a
  larger board is refused, and a larger model is left out with a note that names it by its path in the board's folder
  or repository (`note: no 3D model for hw/lib/usb.wrl: its .wrl file is more than the 64 MB cad clone reads`).

  A model of more than 2 million triangles is left out the same way. Only a file is read: a board that is a folder, a
  device or a pipe is refused, and a model that is one is left out with a note. A character in a model's name that
  doesn't print (a bell, an escape code) is written in its note as its code, `\u{7}`.

- A rule set, an object or an assembly's item named with a hyphen (`mx-switch`, `far-post`), or a rule set that starts
  with a digit (`28byj48`), is read in an expression as it is written (`mx-switch.housing_top`, `far-post.h`,
  `28byj48.shaft_diameter`), so put spaces round a minus that comes before such a name. An object's own variables also
  take an underscore for the hyphen (`mx_switch.housing_top`).
- Rule-set, project, object, layout, problem and assembly names are plain: letters, digits, `-` and `_`, starting with
  a letter or digit (`x1c`, `m1_6`, `profile-2020-bosch`). Each becomes part of a file's name (`rules/x1c.json`,
  `projects/keyboard/`), so a name with a space, a dot, a slash or a backslash is refused, with the file and field it
  was read from (`projects/p/project.json: the "printer" field "../x" is not a plain name`): a workspace's own files
  cannot make the tool read or write anywhere but where it means to.

  In `"uses"`, another object is `<project>/<object>`, optionally with `:<variant>` and `@<version>`, never a path to
  a file.

- Rules carry `kind`: spec (the maker's or a standard's own document), default (slicer), community (a widely used
  figure from anyone else, such as a shop's listing or a wiki), estimate (a reasoned guess nobody has measured yet),
  derived (worked out from other figures, such as a board's size read from its design file) or measured (your own test
  print, which beats the rest), plus `source` and `checked`; the rules README says what each means.

  `cad check` warns (`rules.estimate`) when an object or an assembly rests on an estimate: a rule it reads, or a seat
  drawn to an estimated fit (a press-fit `shaftBore`). It names the riskiest three first and counts the rest.

  The riskiest is the one whose part fails soonest if the guess is wrong: a snap or a catch, then another fit (a press,
  a slide, a gap, a pilot hole), then a strength or a load, then the rest. With `--json`, `refs.rules` lists them all
  and `refs.first` is the riskiest: its name, its sort, what it decides and the coupon that measures it.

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
  profile sets, the printer's, and measured outlines in `rules/outlines/`), the project's printer, and
  the material the design names, else the project's;
- the files of the objects it reads through `"uses"` (each one's own files, and what it reads), unless it names a
  release of theirs (`"home/box@1.0.0"`), which is rebuilt from its own tag.

A release is rebuilt in `.versions/<project>/<object>@<version>/`, its files at the paths they have in the workspace,
with the rule sets, imports and other objects of its tag, never today's. `cad status` and `cad diff` compare each of
those files with the workspace's: a helper edited, a rule set measured again (`rules/m3.json`) or one added that its
fixings now read is a change to the part (`rules/m3.json changed`, `now reads rules/m3.json`), and a changed object it
reads counts through the numbers it takes from it.

A release made before releases recorded this is rebuilt with the files its code imports by a path (`./box.js`), and
its rule sets as its tag holds them.

A release is refused while `cad check` fails: it runs the same checks (`@rulecad/cad/check`) and names each that
fails. A lower `--bump` than the changes need is refused (`--force` overrides). Releases are logged in the project's
`CHANGELOG.md`. A project release (`cad release keyboard`) records the version of each object, and its bump is the
biggest of theirs: it writes `version` and `release` (each object's version) into the project's `project.json`, and
`cad set <project>` goes on working after it.

A release is a git commit and tag, so the workspace must be in a git repository (it may be a folder of a larger one)
with a name and email address set (`git config user.name`, `git config user.email`); `cad release` says what to run if
either is missing. If git refuses the commit or the tag (a hook that fails), the version and changelog are put back as
they were, and the release can simply be run again.

git is given a time limit and is told not to ask for a password at the terminal, so a `--push` that cannot sign in or is held
up by the network ends with the release made and a line saying it was not pushed, rather than waiting
([Programs cad starts](docs/running-designs.md#programs-cad-starts)).

`cad printed` logs what you printed and how it came out in `prints.jsonl`; `cad history` shows releases and prints
together.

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

A figure measured on a test print goes back where the estimate was:
`cad measured <project>/<assembly> printer.hole_comp=0.15` writes it into the workspace's copy of the rule set (for
`printer.`, the set of the printer the project prints on) as `measured`, with the date and `--source`, runs the
assembly's checks before and after, and says what moved: each prediction with its figure before and after, and each
other finding whose words changed (the lid's hole measures 3.5 mm, now 3.55 mm).

A finding is paired with itself by its code and what it is about (the fasten, the fit's two parts, the join, the
beam), so a fasten whose screws come out in another order is still matched. A check's prediction is measured the same
way (`c1.drop=0.4`, `task.accuracy=0.8`). Each figure goes into the project's ledger,
`projects/<project>/ledger.jsonl`, against what was predicted; `cad history <project>/<assembly>` shows it.

A slip of the pen is refused before anything is written: an empty figure (`printer.fit=`), a figure of the other sign
from the one it replaces, and one under half or over twice it (a tenth to ten times, for an estimate, which is a guess
the measurement is there to correct).

A 0 goes in as typed for a figure a coupon in the kit measures, since the coupons step either side of the kit's figure
and some start at 0 (the fixings coupon's nut slots). A figure that really is that far out goes in with `--force`. A
figure the coupon bounds by what a fit of its kind can be is held to that instead, and a drop or a sag is checked as
it is read.

A row written by mistake comes out of the ledger with `--strike <date> <name>` (`<name>=<figure>` where the ledger
has that name twice that day). The ledger and the rule set are separate files, so it says what the rule set still
holds: set that back yourself (`git checkout rules/x1c.json`, or `cad measured` with the right figure).

**Coupons.** The kit's test prints come into your workspace with `cad coupons`: it adds `projects/coupons`, with the
fixings coupon (pilots, insert holes, nut pockets and slots, printed threads), the holds coupon (snap pin sockets,
pins pressed and slipping, magnet pockets) and the slot coupon (tongues, carriers and printed slots for aluminium
beams), each with its figure beside every feature, and a `MEASURE.md` that says how to read each row and the command
that writes it back.

A workspace that has the project already keeps it as it is. A coupon's figure needs no assembly:
`cad measured printer.pilot_m3=2.9` writes it the same way, into the set of the printer `cad.config.json` names,,
keeps its row in the workspace's own ledger, `ledger.jsonl` (`cad history` alone shows it, `--strike` takes a row
out), and has no checks to run either side; give an assembly first to see what it moves there.

The source written names the coupon's `MEASURE.md` in your workspace (`projects/coupons/MEASURE.md`).

**Sending figures to the kit.** `cad measured --export` prints every figure measured in this workspace that the kit
does not hold yet (or holds as anything but a measurement checked that day or since) as a unified diff of the kit's
rule sets, `packages/rules/<set>.json`, the rest of each file as the kit has it:
`npx cad measured --export > measured.diff`, then send it with the printer and plastic to the kit's issues, or apply
it to a copy of the repository for a pull request.

A set the kit has no file for (the joins set, a part of your own) is listed apart, on stderr, to send as it is.
`--json` gives the same as data.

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
1 }, "legend": { "slot": 2 } }`, AMS slots, each a whole number from 1 to 16: `cad set` refuses any other, and `cad
check` fails a file that holds one). A keycap's inlaid legend is the piece cut from the cap's top, so the two
  fill each other exactly.
- `"display": false`: fine detail the on-screen copy leaves out (or `"mirror": false`). `"optional": true`: main() may
  leave the part out (a blank key).
- Print files (`cad export`) are written in Bambu Studio's own project layout (copied from a project it saved, and
  checked by loading ours back with its command line): one object per printed thing (a keycap), its parts' meshes in
  `3D/Objects/`, each part's name and AMS slot in `Metadata/model_settings.config`, all on plate 1. So the file opens
  grouped, with legends already on their filament, and nothing to split.

  Each object stands on the bed (its lowest point at z = 0) with its middle at the bed's centre, wherever the design
  was drawn from (the printer's `bed` rule, 256 mm without one). A plate's objects (`cad plates`, the jigs) keep the
  places they are laid out in, the whole centred; objects that overlap as drawn go side by side in rows 5 mm apart,
  and a set that can't fit one bed is refused.

  The design's material (its `"material"`, else the project's) is named in the model's metadata and as the filament
  type of each slot, so the slicer can show it; that type is the only project setting the file carries, so your
  printer, process and other filament settings are left alone. Other slicers open the 3MF too, as plain objects made
  of parts. `cad export --stl` writes an STL instead (`exports/<project>/<name>@<version>.stl`): every part as one
  mesh, where the design draws it, in one filament (the slicer places it on its bed).

- What a part is made of: the `"material"` its object names, else the project's. One reading of the name serves
  everything that judges, weighs, times, prices or lists the part: what `v.fixings` draws in it, its pins and screws,
  the loads on motors and joints, `cad list` and `cad plates`. A name is read whole, then word by word (`"PLA Tough"`
  is `pla`), among the kit's sets and the workspace's; `"PA-CF"` is `pa_cf`. `"plastic"` alone is the project's.

  `object.material` says what was read where that is not plain. A name read in part (`"PETG-CF"` as `petg`) is noted. A
  name nothing reads is judged as the project's plastic, weighed at 1.25 g/cm³, listed as a print, and warned of.
  A metal named by its class alone (`aluminium`, `steel`) has no strength taken for it, so a check that needs one says
  the part is not judged and asks for the alloy. A bolt or pin an assembly names is printed in the project's plastic.

  A metal part is still drawn and checked as a print: its holes take the printer's hole compensation, and its overhangs
  and its fit on the bed are the printer's. The check notes it: set such sizes for how the part will be made.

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
file`).

So is a file of more than 2 GB, a text STL or a 3MF's model file of more than 511 MB of text (the most Node holds),
and a folder given for a file. It finds the stretches along the model's longest axis (or `--along y`) where its
cross-section stays the same, numbers the distinct sections (a section seen again gets the same letter), and describes
each one: its extent and its height bands, the heights over which it has the same pieces across, split again at steps.
It draws every distinct section in `.preview/measure/`.

`--line 0.6,2.5` reports where a line along the axis is inside the model (where notches start and stop); `--at 10,50`
adds sections there. `--rules <name> --source <where>` writes the numbers as a draft rule set, every value
`kind: estimate` with the `--source` and `--licence` it came from (`--rules` without a `--source`, the page you took
the model from or its maker, is refused): rename the placeholder names (`stretch3_from`, `sectionB_w`) for what they
are before a design uses them, and change a figure's kind once you have checked it.

Until then `cad rules check` warns `rules.draft`, naming each placeholder left. Sections are compared by shape, within
0.05 mm, so a curve faceted differently along its length is still one section.

`cad match <project>/<object> <model>` lays the model over the design (trying every quarter turn whose size fits, then
shifting it onto the design's surface; `--place "rz90 t1,2,3"` pins it) and samples both surfaces: how far the design
is from the model, and the model from the design, signed (outside: extra material; inside: missing material, or a
clearance you meant).

It passes when everything is within `--tol` (the printer's sliding fit by default), warns when only the worst 5% is
past it, and fails otherwise, listing the worst places. The pictures show the model over the design, and sections
through the worst places with the model dashed. Deliberate differences (a clearance on sliding faces) show up as an
even offset: set `--tol` above them. `--tol` is a distance in mm above 0: anything else is refused, naming what was
given.

A model's licence limits what you make from it, not what you learn: measurements are facts, but a non-commercial or
share-alike model's shape shouldn't be copied into a design under another licence. `measure` warns about those.

**A beam's profile from its maker's model.** `cad measure <beam.stl|beam.3mf|section.dxf> --profile <name>` reads an
aluminium extrusion's section and writes it as a profile rule set, for a beam the kit has no set for:

```sh
npx cad measure hfs5-2020.stl --profile profile-2020-mine --source https://example.com/hfs5-2020 --licence "the maker's terms"
```

| It does               | How                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Takes the section     | From a model: across its longest axis (or `--along y`), in the middle of the longest stretch that keeps one cross-section. From a DXF: its LINE, LWPOLYLINE (with bulges), ARC and CIRCLE entities, joined into closed loops; inches, centimetres and metres are turned into mm. A SPLINE, an ELLIPSE or a block is refused by name: export the section as lines and arcs |
| Finds each slot       | On every face: the opening at its narrowest, the lip's thickness at its tip, the width under the lips, the depth, the floor's width and the flanks' angle, and a V mouth (`track_width`, `track_angle`) where there is one. An opening with no room under lips is told as a groove, or as the channel of a C section                                                      |
| Finds the bores       | Round holes at the middles of the cells are the profile's bores; other round holes and hollows are listed, and stay in the outline                                                                                                                                                                                                                                        |
| Names the slot family | The known family (the kit's, or your workspace's) whose opening, lip, width and depth are all within `--tol` (0.1 mm) of what was found; where none is, a new family is drafted as `rules/slot-<opening>-<name>.json`                                                                                                                                                     |
| Writes                | `rules/<name>.json`, a draft profile with every figure `derived` and carrying the source and licence; `rules/outlines/<name>.json`, the section itself; `.preview/measure/<name>-profile.svg` (and `.png`), the section with each slot and bore marked and listed, to check against the bar in hand                                                                       |

Then `cad rules check <name>` and `cad rules draw <name>`, which use the measured outline in place of a drawn one, and
add what a model cannot say: the maker, the alloy, a material set for its mass, the thread its bore taps to. The
outline is the model's shape, so it goes into your own workspace and nowhere else: the kit publishes no maker's
outline, and under a non-commercial, no-derivatives or share-alike licence the command says to keep it there.

**A beam's profile from its spec sheet.** `cad rules draft profile <name>` writes `rules/<name>.json` with every field
a profile can have, each with a starting value, `"kind": "estimate"`, a rule saying what the field is and a source
that starts `DRAFT` (`cad rules draft slot <name>` and `slot_nut <name>` do the same for a slot family and a slot
nut). Fill each field the sheet gives (its value, `"kind": "spec"`, the sheet and page as `source`, the date as
`checked`) and delete the rest.

`cad rules check <name>` then holds it to the vocabulary, draws the section from its dimensions and its slot family's,
and warns where the sheet's area, second moments or mass per metre differ from the drawn outline's by more than 5%
(`profile.section.*`: check the typed figure first; if it is right the drawing lacks a shape, such as corner hollows,
and the frame checks use the sheet's figures anyway); while any field's source is still the draft's it warns
`rules.draft`, naming each, and while every field the part needs is still the draft's it fails (exit 1).

`cad rules draw <name>` writes `.preview/rules/<name>.svg` (`--out` to choose), the section to scale with each slot
and bore dimensioned, to hold against the sheet's drawing. [The frames
guide](https://jonibach.github.io/rulecad/docs/building-frames/) walks one from a sheet to a checked box.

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

A `fit` assembly checks how parts go together: no overlaps, and the closest gap of each `fit` within its range. A
`plate` assembly lays parts out on the bed to print as one. Every edit to an assembly has a command (Projects and
assemblies, by command, above), so the file need never be written by hand.

The rest of what an assembly can hold has a page of its own, each about one thing:

| Page                                                 | What it covers                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [Fits and placing](docs/fits.md)                     | Fit ranges and press fits, overlaps, turning, repeating and laying out items, values from other parts |
| [Screws, pins and magnets](docs/fasten.md)           | `fasten`: the screw chosen, its holes found and counted; pins, magnets and printed bolts              |
| [Joints and poses](docs/joints-and-poses.md)         | Things that move: joints, limits, gears, loops, poses and sweeps                                      |
| [Motors, gaits and drives](docs/motors-and-tasks.md) | A motor on a joint: torque, speed, heat, its mount; gaits and drives played                           |
| [Frames: beams and joins](docs/frames.md)            | Beams of an aluminium profile, their addresses, joins, fittings, screws into a slot                   |
| [Frames: the frame solved](docs/frame-checks.md)     | Sag, stress, buckling, racking, tipping, vibration and printed beams                                  |
| [Frames: from a size](docs/frame-sizing.md)          | A frame asked for by what it holds, and the lightest profiles that pass                               |
| [Frames: building it](docs/frame-building.md)        | What to buy and print, the order it goes together, the kit, panels and services                       |
| [Frames: guides](docs/guides.md)                     | Rails, V-wheels, sliders, rods, lead screws and belts                                                 |

### Fits

Fit ranges, press fits, overlaps, anchors, turning, components, repeats and layouts: [Fits and placing](docs/fits.md).

### Screwed joints: `fasten`

A screwed joint is one relation that knows its screw: [Screws, pins and magnets](docs/fasten.md#screwed-joints-fasten).

### Pins, magnets and printed bolts

Parts held with no steel screw: [Screws, pins and magnets](docs/fasten.md#pins-magnets-and-printed-bolts).

### Joints and poses

Things that move, checked in every position: [Joints and poses](docs/joints-and-poses.md).

### Motors

An item that is a motor, and what it must turn: [Motors, gaits and drives](docs/motors-and-tasks.md).

### Beams

Beams, their addresses and the joins between them: [Frames: beams and joins](docs/frames.md). What `cad check`
works out for a frame: [Frames: the frame solved](docs/frame-checks.md).

### A frame from a size

A frame asked for by what it must hold: [Frames: from a size](docs/frame-sizing.md#a-frame-from-a-size).

### The lightest profiles

The lightest profiles that pass a frame's checks: [Frames: from a size](docs/frame-sizing.md#the-lightest-profiles).

### Building it

What to buy, print and cut, and the order it goes together in: [Frames: building it](docs/frame-building.md).

### Guides

Linear motion on a beam: [Frames: guides](docs/guides.md).

## How designs run

The core as a library for other programs, the two geometry engines (Manifold and JSCAD), the sandbox a design runs
in, what a workspace must be trusted for, and the programs cad starts: [How designs run](docs/running-designs.md).

### Sandbox

A design runs in a process of its own, kept to making shapes: it can't write files, start programs or reach the
network. What it can do on each version of Node: [How designs run, Sandbox](docs/running-designs.md#sandbox).

It may import the files of its own project and these packages:
<!-- ALLOWED -->`@jscad/modeling`, `@rulecad/shapes`, `@rulecad/flexures`, `@rulecad/gears`, `@rulecad/motors`,
`@rulecad/frames`, `@rulecad/fixings`, `@rulecad/fea`, `@rulecad/topopt`, `@rulecad/robots`, `@rulecad/printcheck`,
`@rulecad/fit`, `@rulecad/variables`, `@rulecad/keyboard-layout`, `@rulecad/versions`<!-- /ALLOWED -->.

The list is JSCAD and the packages of the kit that use none of Node's modules, but for three left out for reasons of
their own: `@rulecad/rules`, `@rulecad/smooth` and `@rulecad/model-link`. Any other package is refused, and no setting
allows one: [which names, and why](docs/running-designs.md#sandbox).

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

The regions, the settings, anchors, sweeps to keep clear, stress limits, shipped results and watching a run:
[Optimised parts](docs/optimised-parts.md).

### Solid parts (3D)

A problem whose regions have a z is solid: [Optimised parts, Solid parts (3D)](docs/optimised-parts.md#solid-parts-3d).

### Analysis

Any part, optimised or not, checked under a problem's loads: [Optimised parts,
Analysis](docs/optimised-parts.md#analysis).

## Boards

A circuit board is an object whose .json says `"engine": "pcb"`. Its `main(v)` returns a
[tscircuit](https://github.com/tscircuit/tscircuit) board (circuits as code, from npm) built with `v.pcb`
(`@rulecad/pcb`: `npm install @rulecad/pcb` in the workspace, and for a board that leaves connections to the
autorouter, `npm install @tscircuit/capacity-autorouter@0.0.982` beside it, as pcb's README says); the build runs it
into Circuit JSON, and the bare board, drilled, becomes a part, so previews, links, `cad show` and fit assemblies work
as for printed parts.

The copper (tracks, pads, vias) is drawn in the 2D views, not in 3D.

```sh
npx cad check keyboard/macropad-pcb     # tscircuit's design checks, JLCPCB's limits, the matrix
npx cad preview keyboard/macropad-pcb   # the board from above (copper, silkscreen) and in 3D
npx cad export keyboard/macropad-pcb    # <name>-fab.zip for JLCPCB, KiCad files, the matrix
```

- **One layout, three parts:** `v.pcb.fromLayout(v.layouts[v.layout].keys, pitch)` reads the same layout file as the
  plate and keycaps (each row lined up with the widest for its matrix columns), so the board's switches sit exactly
  where the plate cuts its holes. `keyboard/main-pcb` is the staggered 55-key board.
- **Keyboards:** `v.pcb.keyboard(v, keys)` makes a key matrix with a Pico beside it (`controller: beside`, every track
  drawn) or under it (`controller: under`: on header pins, components down, turned so its two pin rows sit in the gaps
  between key rows, clear of every switch housing, its USB out of the `mcu_side` edge; the matrix drawn, the Pico's 17
  connections autorouted by tscircuit).

  Footprints come from rules (MX switch: `mx.pcb_*`, from KiCad's library; Pico: `pico.pin_*` and its GPIO map;
  diodes: `sod123`). Nothing is autorouted: the keyboard router draws columns on the front copper, rows and SOD-123
  diodes on the back, then lanes beside the Pico, each a track and a gap (`track`, `clear`) clear of its neighbours.

- **The fab zip:** Gerbers under KiCad's Protel names (`.GTL`, `.GBL`, `.GTS`, `.GBS`, `.GTO`, `.GBO`, `.GTP`, `.GBP`,
  `.GKO`), plated and unplated drill files, a BOM in JLCPCB's columns and a placement file: upload it as it is.
  `.kicad_pcb` and `.kicad_sch` sit beside it, for `kicad-cli pcb drc` or finishing by hand (one way: changes made in
  KiCad don't come back).
- **2D views:** links to a board carry its drawings, made by tscircuit's circuit-to-svg: the board (both sides, front,
  back) and the schematic, laid out like a keyboard's (a switch and diode per key on the matrix grid, the Pico beside
  it with every pin named).

  The model page shows them in tabs over the 3D view, as images (nothing in them runs), with drag to pan, wheel or
  pinch to zoom, double-click to fit. `cad preview` writes the schematic as a PNG too. An assembly's link carries its
  board's views as well, so one link holds the whole build; picking the board in the 3D model (or the list) offers
  "Board view ›".

- **What a board tells its neighbours:** a built board adds `board_x`, `board_y`, `board_w`, `board_d` and (Pico
  under) `pico_x`, `pico_y` to its values, for assemblies to use.
- **In the case:** `case.controller: pcb` drops the cradle and puts the USB opening where the board's socket is
  (`usb_wall`, `usb_y` along the plate, `usb_drop` below it). `keyboard/staggered-pcb` puts it together: the board
  (with its Pico, `pcb-with-pico`) under a plate thinned by `top_clearance` for the header joints, in a case built
  from the board's numbers, every fit checked (switches on the board, plate over it, board and Pico in the case).
- **The matrix:** `<name>-matrix.json` gives each key's row and column and each line's GPIO, for firmware.
- **Versions:** `@rulecad/pcb` pins tscircuit's packages to exact versions (tscircuit moves fast).

## Speed

Fit checks find closest gaps through a grid of triangles (nearest cubes first), and remember overlap volumes between
placed parts in `.cache/overlaps.json`, keyed by each part's build and placement: the staggered keyboards' checks take
about 10 s, and a re-check after an edit measures only what the edit moved.

The build cache keeps builds keyed by what a build is made from: the design's code, its values resolved, its parts'
names and roles, the rule sets and the tool's own code that makes it (cad's modules a build runs through that shape
what it makes, and the code of the kit's packages a design calls); a rule's words, a label or the version change
nothing it builds, so they don't start one, and nor does a change to cad's checks.

The finite-element results the strength checks keep (`.cache/clip`, `.cache/link`, `.cache/mount`) are kept by the
part, the loads, the material and the code that works them out (`@rulecad/fea`'s, and cad's own that fills, holds and
loads the part), so a cad upgrade that changes any of that works them out again.

The files of its project a design imports (the starter lid's `./box.js`, and whatever those import) are part of what
it is made from: a kept build lists them, and is used only while each reads as it did, so an edit to a shared helper
rebuilds every design that imports it.

(A package a design imports, such as `@jscad/modeling`, is not followed that way: it changes with an install, and the
tool's own packages are in the key.) For a design run in the sandbox cad works that list out itself, never from what
the design sends back (which a design can change): the files its code imports by a path, and those they import in
turn, with every file of its project the sandbox's import hooks saw it reach as it ran (an import whose path is built
as it runs among them).

A reply whose own list names a file the hooks never saw, or one that is not a file of its project, is refused. And its
kept build is used only while every file of its project reads as it did: an edit to any file of the project builds
that project's sandboxed designs again, not only those that import it.

What cad writes there itself, the assembly and plate files directly in `assemblies/` (`assemblies/<name>.json`, plain
files only: a folder or a link with such a name is counted by what is in it or where it leads), is counted by its name
alone, not what it holds, so a plate packed again or an assembly edited does not build every part again; a new one, or
one taken away, does, once (about 20 seconds for a project of six gears on this kind of laptop). So does an edited
plate that `cad plates` keeps in `assemblies/edited/`: that is a folder, counted by what is in it.

That is sound only while a design can't read those files. The sandbox takes away `process.setSourceMapsEnabled` and
`process.chdir`, which make Node read a file (as a source map) or tell whether one is there without an import, and a
design can't import them (nor any path through one), whether or not the file is there, nor by another name a disk may
give it (other letters in capitals, or on a Windows disk a short name such as `ASSEMB~1/KIT~1.JSO` or a stream such as
`kit.json:x`; an ordinary name with a `~` or `:` in it, such as `data~v2/`, is not refused).

Nor may it name a path that leaves its project's folder, even one that leads back in (the folder in other capitals, a
link elsewhere in the workspace), or a name with a NUL in it: Node is never asked to look for those. Its other files
there (a helper, a `node_modules` folder) are its own, and counted.

Whether such a file is there a design may still find out by a way only Node's own look-up answers (a copy of an
allowed package kept in the project whose `package.json` names one as its `main`), but as their names are counted, a
part made from that answer is built again when one appears or goes.

Nor can a design make a package it may import read a file for it: the WASM those packages load (manifold-3d, for
`@rulecad/shapes`' `ops('manifold')` and `@rulecad/flexures`' lamina mechanisms, and for a board the copper pour
solver's), whose loaders find their files by options and globals a design could change for everyone
(`Object.prototype.locateFile`, `URL`), is loaded before the design runs and kept, never read again (issue #779).

A lamina mechanism's slow stages (its physics, a flooded frame's probe) are kept apart in a folder of each design's
own in `.cache/stages/`, keyed by their own inputs and by what works them out (the code of `@rulecad/flexures` and the
packages it calls, and the installed manifold-3d and `@jscad/modeling`), so a build that changes only what comes after
them (a strap, a check) takes minutes rather than the twenty a launcher's physics takes; the design's sandbox reads
them and hands back what it made for the tool to write.

A sandboxed design runs in the same process as the code that works them out, so it could hand back any text: its
stages are kept for its code alone (its file, the files of its project it imports, and any `node_modules` folder in
its project), and an edit of the design, or of a helper it imports, works them out again (the two versions before are
kept too, so switching a branch and back finds them). A design run in the tool's own process (a trusted workspace)
keeps its stages across its edits.

The print checks' findings (printcheck's islands, overhangs and the rest, which slice the part layer by layer) are
kept in `.cache/print/`, by the build, the printer's values and printcheck's version and code, so a second `cad check`
or a `cad release` of a part that has not changed reads them back (`--json` says
`"refs": { "print": "print checks: cached" }`); the checks of parts printed in place run every time. `CAD_NO_CACHE=1`
computes everything afresh (and keeps it).

A kept build holds each part's corners once, as the exact numbers the build made, and its faces as lists of those
corners, so a check on a kept build reads the very numbers a fresh build gives; a large part takes about a fifth of
the room it did. The whole of `.cache/` is held to 4 GB: before a run writes to it, the files least lately used go
until it fits, and the optimised layouts and their densities (`.cache/optimise`, `.cache/densities`), which take
minutes to make again, go only once nothing else is left.

A design's own folder of stages or routes left empty goes too. Set the size in megabytes with `"cacheSize"` in
cad.config.json (`"cacheSize": 1024` for 1 GB), or `CAD_CACHE_SIZE` for one run; anything removed is only made again
when it is next needed. Deleting `.cache/` by hand is always safe.

What is kept is read back only where cad kept it itself, for you, on this computer. A kept file is named by what it
was made from, which anyone with the same version of cad can work out, so a workspace that arrives with a `.cache/` of
its own (an archive, a copy, a shared folder, a repository with `.cache/` committed) could otherwise carry findings
that pass a part that fails, or a built shape that is not what its design draws.

So each file cad keeps starts with a line that vouches for it, made with a key of your own: made once, at random, the
first time cad keeps anything, and kept in `~/.config/rulecad/cache-key` beside your trust list (or in the file
`CAD_CACHE_KEY` names), never in a workspace, nor anywhere a design may read.

A kept file made with another key, changed since, moved to another name, or kept by a cad from before this check, is
ignored, removed and worked out again: the first run after upgrading is as slow as a first build. A key that cannot be
made, or that `CAD_CACHE_KEY` puts inside the workspace, is said once, and that run keeps its results for itself
alone.

The stages and routes a sandboxed design reads are checked by the tool before the design starts, and the design is
handed only a hash of each one's text to compare, never the key. A route cache you share between your workspaces
(`RULECAD_ROUTE_CACHE`) is vouched for the same way, so it serves all of yours. Keep `.cache/` out of your
repositories (the starter's `.gitignore` does): it is no use to anyone else.

## Mechanisms printed flat

A design whose `main` returns `v.flexures.lamina({ … })` (see @rulecad/flexures, Lamina mechanisms) is a mechanism
drawn in one plane and printed on its side. `cad check` adds its own findings to the print checks: that it prints free
(nothing within the printer's gap of what it isn't joined to), that every step of its sequence is clear, that nothing
jams, that its catches hold, and that every flexure has a hard stop before its strain limit.

`cad animate <project>/<object>` writes the sequence, start to finish, as an animated SVG in .preview/: the frame
drawn once, the moving bodies in blue and the flexures in orange, drawn bent, holding a moment at each state. Under
it, each driven step's force against its travel, with a marker that follows the frames; a mechanism that fires adds
the shot in slow motion. The printer's `print_gap` is the gap the checks hold it to.

A mechanism's build works out every state and can take minutes: `--progress` says what it is doing, on stderr. Where
the mechanism fails any of its own checks, `cad animate` says each failure before the files it wrote and exits 1; the
sequence is still drawn, as it shows what the mechanism does.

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

## Checks

`cad check` checks each object in this order, and each finding carries its code. The list below is written from the
kit's registries of codes (`codes.mjs` in each package); the [page of finding
codes](https://jonibach.github.io/rulecad/docs/finding-codes/) has every code the kit gives, with what it means and
what to do. The bed is the workspace's printer's (`printer.bed`, from its rule set), never a size fixed here.

<!-- codes: checks, written by node scripts/codes.mjs --write from codes.mjs; do not edit -->
- **`schema`** (pass, warn, fail, refused): The workspace's files against their schemas. Correct the field at the place the finding names.
- **`units`** (warn, fail, refused): A unit in a file is not one rulecad draws in, or reads differently: every length is in millimetres. Give the figure in mm, or the unit the message names.
- **`var.no-rule`** (warn): Variables have no rule saying why they are what they are. Give each a "rule": why the value is what it is.
- **`vars.literal`** (info): How many of the design's variables are bare numbers, out of all of them. Nothing to do for a figure this design alone uses; put one that two designs share in a rule set, with its kind and source, and read it from there.
- **`lint.numbers`** (pass, warn, fail): Every size, angle and count is a variable: a number in a design, or in a file it imports, fails, as does a sum of 0, 1 and 2 alone. Those three pass, as do an index (list[3]), the 180 between degrees and radians, and a file a script wrote. An angle worked out from them alone, Math.atan(1), is a warning. Put each number in the design's variables, with its rule, or in a rule set: an angle in "deg", a count with the unit "".
- **`object.no-name`** (warn): The object has no "name". Give it the file's name, so links and releases say what it is.
- **`print.reference`** (pass): An object marked as a reference is not printed, so it gets no print checks. Nothing to do.
- **`print.base`** (pass, fail): How much of the part lies flat on the bed. It fails when nothing does: the part would stand on an edge or a point. Turn the part so that a flat face is on the bed (z = 0), or give it a flat foot to stand on.
- **`print.bed`** (pass, fail): The part's size against the printer's bed, from its rule set (printer.bed, the workspace's printer: one size, or a build volume [x, y, z]). Make the part smaller, split it into parts that are joined after printing, or turn it as the finding says when it would fit turned a quarter turn.
- **`print.bed-near`** (pass): Undersides that lie within a layer or two of the bed: they are laid down with the first layers, so they need no support. Nothing to do: a note of what is printed with the first layers.
- **`print.breakaway`** (pass, info, warn): Undersides held by a breakaway support drawn into the model, with the gap drawn and the gap the printer needs to snap it off. It warns when the two are drawn nearer than half that gap: they print joined. A note says the same of two parts printed together, neither a support. Snip the support off after printing. If it warns, join the two into one solid if they should be one, or draw the support the printer's full gap (printer.support_gap) under the part.
- **`print.bridge`** (pass, warn): A flat underside held at both ends, against the widest gap the printer can span (printer.bridge). Shorten the span, add a pillar or a breakaway support under it, or turn the part so the span is not flat.
- **`print.closed`** (pass, warn): Whether the model is a closed solid: every edge met by faces on the other side. T-junctions and hairline seams under 0.01 mm count as closed; a wider gap, or faces turned inside out, is reported. Close the gaps the finding names (booleans of solids that only touch leave them: overlap them a little), and reverse any face turned inside out. Slicers often repair small gaps.
- **`print.empty`** (fail): The model has no faces, so there is nothing to check. Check that the design returns its solid: each face three or more corners, each [x, y, z] in mm.
- **`print.first-layer`** (pass, warn): Parts printed in place, against the first layer's spread: two parts on the bed nearer than printer.print_gap and twice printer.foot print as one. Move the parts apart on the bed, or lift one a layer off it.
- **`print.first-layer.sprawl`** (warn): The first layer's outline is long for its area (a ladder or a skeleton on the bed): edges are where a first layer lifts and curls. Make the footprint smaller and solid, and put open work higher up the part.
- **`print.inside-out`** (fail): Every face points inwards: the solid is inside out. Reverse every face's corners, or the exporter's winding.
- **`print.island`** (pass, warn): A point of the model that starts in mid-air, with nothing under it to print on. Join it to the part below, add a support, or turn the part.
- **`print.islands`** (pass, warn): Islands when sliced: a layer with a region that nothing in the layer below holds up. Join the region to the part below it, add a support, or turn the part.
- **`print.ledge`** (warn): A flat underside that reaches out past what holds it, held at one side only (or at ends too far apart to bridge), further than the printer can lay a line on nothing. Shorten the ledge, chamfer it to the printer.overhang angle, or support it.
- **`print.mid-air`** (warn): A flat underside above the bed that starts in mid-air, held by nothing. Support it, draw a breakaway support under it with the printer's gap, or turn the part.
- **`print.off-bed`** (fail): The lowest point of the part is not at z = 0, so it does not sit on the bed. Move the part down (or up) so its lowest point is at z = 0: a design is built the way it prints.
- **`print.overhang`** (pass, info, warn): Sloped faces that lean out past the printer's overhang angle (printer.overhang). Where the part is sliced too, this is a note and the layers decide. Make the slope steeper than the overhang angle, add supports, or print the part another way up.
- **`print.overhang.sliced`** (pass, warn): Sliced, the layers that lie out past what the layer below holds at the overhang angle and a line. Make the slope steeper, add supports, or print the part another way up.
- **`print.pieces`** (pass, warn): How many separate pieces the model is, its breakaway supports left out: pieces loose from the main one print as loose parts, and pieces drawn nearer than half a support gap, one over the other, print joined. Join the loose pieces to the part if they should be one, or print them as parts of their own. Join pieces that print joined into one solid, or draw them the printer's full gap (printer.support_gap) apart.
- **`print.unsliced`** (info): The model was not sliced ({ slice: false }), so the layer checks (islands, the first layer, the overhang as sliced) were left out. Leave slice on, with the printer's layer height (printer.layer), to have the layers checked.
- **`poses`** (pass): The poses checked. Nothing to do.
<!-- /codes -->

Two of them in more detail:

- **Closed solids:** every edge must be matched by faces on the other side. T-junctions (an edge covered by several
  shorter ones) count as closed, and so do hairline seams: a seam within 0.01 mm of another face, which booleans leave
  and no printer can resolve. Anything wider is reported as a hole.

- **Every measurement is a variable** (`lint.numbers`): numbers other than 0, 1 and 2 in a design fail, and so does a
  sum made of them alone that comes to another number (`(2 + 2) * 2`; a half, `1 / 2`, passes as `v.w / 2` does). The
  finding says what to write instead.
  - **What measures or counts is named.** A size, a share, an angle (`Math.PI / 4` is 45 degrees) and a count (the 4 of
    `i < 4`) each decide the part. Give an angle in degrees (`"lean": { "value": 45, "unit": "deg" }`) and write
    `jscad.utils.degToRad(v.lean)`; the steepest overhang the printer prints is `v.printer.overhang`. A count has the
    unit `""`.
  - **What only picks or converts passes.** An index passes (`list[3]`: a whole number alone in the brackets), as the
    size it picks is in the list. So does the 180 of `(v.lean * Math.PI) / 180` or `180 / Math.PI`, and the 100 of a
    percentage in a message.
  - **An angle hidden in small numbers is a warning.** `Math.atan(1)` is 45 degrees and does not say so.

  The files of the workspace a design imports are read too (a helper beside it, and whatever that imports), each
  number named by its file and line, as `cad release` does before it tags (a .json file it imports is data, and isn't
  read). Numbers in comments, strings and regex patterns don't count.
  - **Generated data.** A file a script wrote, such as a spring's shape the beam solver found, holds the script's
    numbers, not the maker's. It says so on its first line, naming the script by its path from the file (and, after
    it, what it is): `// generated: ../shape-hinge.mjs wrote this, the sear hinge's shape for the job below`.

    Such a file is let through only when the script is a file of the workspace and names the file it writes (other
    than by importing it); otherwise its numbers are checked as any other, and the finding says why the line didn't
    count. A file written by hand never takes the line: its numbers go in the design's variables, or in a rule set.

Z is up and the bed is z = 0: a design is built the way it prints.

What the check says before it builds anything:

- **Mistakes are named:** a design that reads a variable that isn't there (`v.widht`) stops with the name it
  probably meant, not a shape drawn from `undefined`; errors in a design carry its file and line.
- **Units:** `cad check` warns where an expression mixes units (millimetres added to degrees, a sine of a length) or
  comes to another unit than its variable says (mm × mm with unit mm). Counts (keys, u, rows) are plain numbers.
  Every length is in millimetres: a variable in another length unit (`in`, `inch`, `cm`, `m`) fails the check, which
  says the value in mm to write instead, and a unit one letter off a known one (`mmm`) warns.
  An object's own variables may give any other unit (`cards`, `ratio`, `rad`). A rule set is shared, so its units are
  held to one list (`rules.unit`): there a count or a ratio has `"unit": ""` and an angle is in `deg`. The finding says
  what to write for the unit you gave.
- **Files are read against their schemas first:** an assembly or problem that does not match its schema
  (`packages/cad/schemas/`: a number out of its range, a list given as one entry, a value of the wrong kind, a key it
  needs left out) is refused with its file and field before anything is built from it, and an assembly with two
  items, joints or wires of one id is refused naming both (`assembly.ids`). A key the schema does not list (a
  misspelling) fails `cad check` beside its other findings.
- **`project.json` is held to its schema too:** `cad check` of an object or an assembly fails a fault anywhere in its
  project's file, as `cad set <project>` refuses it. A misspelt `"materal"` would otherwise have every part judged for
  the default plastic. cad reads nothing from a key of your own there: keep words in `"description"`, and anything else
  in a file beside it.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
