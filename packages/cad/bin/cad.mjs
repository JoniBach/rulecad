#!/usr/bin/env node
// cad: make, check, preview, export and show rule-driven designs. Run `cad help`.
// First of all: on a Node older than cad runs on, one plain line and exit 1 (lib/node-version.mjs), before the rest loads
import '../lib/node-version.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { runProgram } from '../lib/programs.mjs';
import { fmt, loadRuleSet, insideWorkspace } from '../lib/rules.mjs';
import { estimatesFinding } from '../lib/estimates.mjs';
import {
  WS,
  TOOL,
  paths,
  configError,
  printerOf,
  ruleSetOf,
  refusePrinterAsSetName,
  asks,
  trust,
  RULE_DIRS,
} from '../lib/workspace.mjs';
import { isPlainName, plainName } from '../lib/names.mjs';
import { fromKLE } from '@rulecad/keyboard-layout';
import { target, hasTarget } from '../lib/targets.mjs';
import {
  locate,
  locateIn,
  build,
  pick,
  readObject,
  printer,
  pcbEngine,
  objectSets,
  boardChecks,
  readTexts,
} from '../lib/design.mjs';
import {
  git,
  gitAsByHand,
  tags,
  bump,
  bigger,
  newer,
  compare,
  snapshot,
  materialise,
  files,
  readsLine,
  prints,
  printsFile,
  engineId,
} from '../lib/versions.mjs';
import { check } from '@rulecad/printcheck';
import { printFindings } from '../lib/print-cache.mjs';
import { preview } from '../lib/preview.mjs';
import { measure, match } from '../lib/meshcmd.mjs';
import { cloneBoard } from '../lib/clone.mjs';
import {
  isAssembly,
  assemblyPath,
  duplicateIds,
  buildAssembly,
  assemblyOverrides,
  checkAssembly,
  shapes,
  sweep,
  wireTubesOf,
} from '../lib/assembly.mjs';
import { valuesOf, why } from '../lib/explain.mjs';
import { CadError, errorData, near } from '../lib/errors.mjs';
import { nameClash } from '../lib/name-clash.mjs';
import { schemaFindings, ruleSetSchemaFindings, stopsBuild } from '../lib/schema.mjs';
import { rawNumbers, rawFindings, rawTexts } from '../lib/raw-numbers.mjs';
import { readJson, readOwnText } from '../lib/host.mjs';
import { writeCacheFile, readCacheJson, readCacheText } from '../lib/cache-file.mjs';
import {
  writeOutput,
  madeElsewhere,
  checkDesign,
  writeDesign,
  removeDesign,
  copyDesignFolder,
} from '../lib/own-files.mjs';
import {
  optimised,
  ownResults,
  readProblem,
  analysePart,
  picture,
  problemFile,
  densitiesKey,
  settledFinding,
} from '../lib/optimise.mjs';
import { evaluate } from '../lib/rules.mjs';
import {
  setVariables,
  addToAssembly,
  fastenFromFitsEdit,
  parseValue,
  valueFor,
  parseSetting,
  newProject,
  setProject,
  newAssembly,
  newObject,
  setInAssembly,
  removeFromAssembly,
  removeVariable,
  moveInAssembly,
} from '../lib/edit.mjs';
import { setAt } from '../lib/jsonedit.mjs';
import { threemf, stlFile, slotOf } from '../lib/threemf.mjs';
import { liveView, recorder, endOnly } from '../lib/live.mjs';
import {
  checkSets,
  drawSet,
  draftSet,
  draftPart,
  draftParts,
  draftPrinter,
  updateSet,
  listSets,
} from '../lib/sheet.mjs';
import {
  filaments,
  printMaterial,
  printBed,
  linkTo,
  objectModel,
  assemblyModel,
  VIEW,
  viewNote,
} from '../lib/links.mjs';
import { endSandbox } from '../lib/sandbox.mjs';

// What the print file asks of the AMS: which filament each kind of part prints in
function filamentNotes(parts, fil) {
  const used = [...new Set(parts.map((p) => p.filament || 'base'))];
  const missing = used.filter((f) => f !== 'base' && !fil[f]);
  if (missing.length)
    return [{ level: 'fail', text: `parts print in ${missing.join(', ')}, which project.json's filaments don't list` }];
  return [
    {
      level: 'pass',
      text:
        used.length > 1
          ? `${used.length} filaments: ${used.map((f) => `${f} in AMS slot ${slotOf(fil, f)}${fil[f]?.name ? ` (${fil[f].name})` : ''}`).join(', ')}`
          : 'one filament',
    },
  ];
}

// What an STL leaves out: it is one mesh, so parts in other filaments (a legend) come out in one
function stlNotes(parts) {
  const used = [...new Set(parts.map((p) => p.filament || 'base'))];
  return used.length > 1
    ? [
        {
          level: 'info',
          text: `an STL is one mesh in one filament: the parts in ${used.filter((f) => f !== 'base').join(', ')} are in it too, in the same filament. Export without --stl for a 3MF with each part on its filament`,
        },
      ]
    : [{ level: 'pass', text: 'one filament' }];
}

// --open: the 3MF in Bambu Studio (macOS), else whatever opens .3mf files (each found on PATH, never in the workspace:
// lib/programs.mjs)
const openInSlicer = (f) =>
  process.platform === 'darwin'
    ? runProgram('open', ['-a', 'Bambu Studio', f], {}, 'open, which opens the file in Bambu Studio,')
    : runProgram(
        process.platform === 'win32' ? 'explorer' : 'xdg-open',
        [f],
        {},
        process.platform === 'win32'
          ? "explorer, Windows' file browser,"
          : 'xdg-open, which opens a file in its program,',
      );

const HELP = `cad: JSCAD designs you can trace, check, share and print (rulecad)

  cad new <project>/<object>        start a design from the template (makes the project if needed)
  cad new <project>                 a project: its project.json [--title …] [--description …] [--material PLA] [--printer x1c]
  cad new <project>/<assembly> --assembly   an empty assembly that checks [--title …] (makes the project if needed); with
                                    --frame box|portal|table|gantry|shelf --inside 300,300,350 (or --outside) --profile <set>
                                    [--join blind] [--fitting printed] [--estimate] [--feet levelling] [--caps false]: a generated frame
  cad coupons                       the kit's test prints as projects/coupons: the fixings, holds and slot coupons, and
                                    MEASURE.md, which says how to read each and the cad measured command that writes it back
  cad import-kle <file> <project>/<name>   a keyboard layout from keyboard-layout-editor.com, into layouts/
  cad clone <board.kicad_pcb | GitHub link> <name>   a published circuit board into rules/<name>.json, to redraw by rules [--source, --licence]
  cad agents                        AGENTS.md: how an AI agent should design in this workspace
  cad trust                         allow what this workspace's cad.config.json asks (no sandbox, its own targets)
  cad rules <project>/<object>      every variable and each rule it reads: value, the rule behind it, its source
                                    [--all: every rule of the sets it uses too]
  cad rules check [set …]           rule sets held to what makes them traceable (exit 1 on a failure) [--json]; notes,
                                    never failures: an alias in "interface", what the kit's set has that your copy lacks or
                                    has newer, and a copy that is the kit's word for word
  cad rules update <set>            your copy in rules/ brought up to the kit's: its newer figures and new rules, keeping
                                    your measured figures, those you checked since, and rules of your own [--dry-run] [--json]
  cad rules list [word]             the rule sets there are, yours in rules/ and the kit's: name, part, what each is, its rules
                                    by kind; a word keeps those with it in their name, part or description [--part motor] [--json]
  cad rules find <word>             the same, for a word: cad rules find nema --part motor
  cad rules draw <set>              a dimension drawing of what a set says a part mounts by, .preview/rules/<set>.svg, to
                                    compare with its datasheet [--out file]
  cad rules draft <name> --from <file.pdf>   the figures in a datasheet's text, into rules/<name>.json for you to name and
                                    check (all kind estimate). For a PDF with text in it: a part's sheet (a motor, a bearing, a
                                    profile) or a plastic's (MPa, GPa, °C, g/cm³, mm/s, %; a figure ± its spread, or a range
                                    190-230, gets that range). GPa and kPa are written as MPa, Ω as ohm. A scanned sheet has
                                    no text to read
  cad rules draft profile|slot|slot_nut <name>   every field a beam's profile, a slot family or a slot nut has, to fill from its sheet
  cad rules draft printer <name>    a printer of your own, rules/<name>.json: the X1C's rules, every figure an estimate to
                                    set from your printer's specification and the coupons (docs/guides/your-printer.md)
  cad values <project>/<object> [names…]   the object's variables, resolved [--json]
  cad set <project>/<object> name=value …   change variables, keeping the file's layout [--unit, --rule, --label, --new to add one] [--dry-run]
  cad set <project>/<assembly> <address>=<value> …   change an assembly's fields: an entry's by its id or place (x1.at=[0,0,20],
                                    joins.3.kind=bracket), or its own (title=…, frame.join.fitting=printed, frame.inside=[300,300,400]);
                                    a value is JSON, a [list, of, names] or text
  cad set <project> field=value …   change a project's own fields: title, description, material, printer, filaments.<name>.slot
  cad add fit|joint|item|beam|loop|pose|guide|load|wire <project>/<assembly> --a … --b … --min … [field=value …]
                                    add to an assembly, keeping its layout; any field as field=value (motor.model=nema17);
                                    a pose by its name, --name open or id=open, then its joints' values (hinge=90)
  cad move <project>/<assembly> <id> --at x,y,z | --to x1.top@50% [--rotate 0,0,90]   move an item (a beam by its ends
                                    moves both) or a guide (--to x3.top, --at 100 along it)
  cad remove <project>/<assembly> <id | list.n | id.field>   take an entry or a field out; refused, naming them, while other
                                    entries name it, unless --with-refs takes them out too
  cad remove <project>/<object> <variable>   take a variable out of an object; refused, naming them, while anything reads it
  Every edit (new, set, add, move, remove): checked against the schema and what it could break before it is written,
  refused by name with nothing written; --dry-run shows it without writing (also add fasten --from-fits, frame --expand and
  frame --size --write; any other command refuses --dry-run); --json says what changed, and the checks
  cad add fasten <project>/<assembly> --screw "M3 cap" --through bracket --into base --at bracket.h1,bracket.h2
                                    a screwed joint (or --holes bracket.body for the part's own holes) [--nut [hex|square|lock]]
                                    [--washer] [--length 12] [--torque 0.5] [--note …]
  cad add fasten <project>/<assembly> --from-fits   a fasten in place of a holes fit and a fit that fastens the same parts
                                    (the screw read from them, or --screw "M2 cap")
  cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120   two beams joined: the end of a against b's face
                                    [--screw "M5 button"] [--fitting printed|<bought set>] [--note …]
  cad why <project>/<object>.<name>  what a value reads, down to the rules and their sources [--json] [--depth N]
  cad check <project>/<object>      raw numbers in the design, then printability (exit 1 on a failure) [--json: findings as data]
  cad preview <project>/<object>    six views as a PNG in .preview/ (prints the path); an assembly with a motor also gets
                                    its curve and its train as SVGs, and --check labels the torque at each joint it drives
  cad animate <project>/<object>    a lamina mechanism's sequence, or an assembly's gait, start to finish, in .preview/: an animated SVG, the
                                    data (shapes, forces, energies, strains each frame, JSON) and a page that plays it; an
                                    assembly with a motor or gears: the drive turning them, cut across the shafts [--turns n]
  cad optimise <project>/<problem>  the stiffest layout for a problem in the project's problems/ (name:variant for a
                                    variant): a picture in .preview/, the result kept for designs [--fresh] [--json]
                                    [--watch [port]: a live view of it at http://127.0.0.1:8090/, with a stop button]
                                    [--allow-host <name>: open the live view by that name too, a Tailscale name say];
                                    each run is kept to watch again: <problem>-run.html in .preview/
  cad preview <project>/problems/<problem>  a problem's result and its run, step by step, as a page that needs no
                                    server (or the run live, with --watch [port], and --allow-host as for cad optimise)
  cad export <project>/<object>     a 3MF for Bambu Studio in exports/ (any slicer opens it), centred on the bed, its
                                    material named [--stl: an STL instead, for PrusaSlicer, Cura and the like]
                                    [--open: open it in Bambu Studio]
  cad show <project>/<object>       the model on display through your show target, with its rules [--ttl 10m]
  cad link <project>/<object>       links to open the model in a browser, and to download its STL or 3MF
                                    [--md: one labelled Markdown link, for chat (the page downloads any parts): short unless --long]
                                    [--short: the model's data in a secret GitHub Gist, so links are ~80 characters]
                                    [--no-rules: leave out the Rules panel's list of values and their sources]
                                    [--steps file.steps.json | --no-steps: the drawing a machine's link carries, by default the newest cad plot wrote]
  Assemblies with joints: check checks every pose; --pose <name> picks one (check, preview, show, link)
                                    [--sweep [joint]: move each joint (or one) through its range, looking for collisions]
                                    [--steps 24: how many steps a sweep takes]

  cad status [project]              each object's version, and whether it has changes since its last release
  cad release <project>/<object> -m "what changed" [--bump major|minor|patch] [--dry-run] [--push]
      check it, compare with the last release, suggest the bump, then commit, tag and log it in CHANGELOG.md
  cad release <project> -m "…"      a project release: records the version of each object
  cad history <project>[/<object>]  releases, with what changed and what was printed (cad history alone: the figures
                                    written with no assembly)
  cad diff <project>/<object> <from> [<to>]   what changed between two releases (or a release and now)
  cad printed <project>/<object> --result ok|failed [--note "…"] [--material PETG] [--version 0.1.0]
  cad release <project> --all -m "…"   release every object that changed (each with this message), then the project

  cad machine <project>/<assembly>  the machine as plain data: axes, steps, limits, homing, the task, in exports/
  cad plot <project>/<assembly> <drawing.svg>   plans a drawing on the machine: a step file in exports/, an animation in
                                    .preview/, and any stroke refused [--calibrate: the calibration drawing] [--tol 0.1] [--json]
  cad plot <project>/<assembly>     on an assembly with a gait: its cycle as a step file in exports/ for the streamer, from a pose and
                                    back to it, and a picture of each axis through the run in .preview/ [--cycles 3] [--period s] [--pose <start>] [--json]
  cad order <project>/<assembly>    the order it goes together in, each step with its fasteners; a frame from bars to square: cut, drill, sides built flat, nuts to load, joins with their torque, diagonals [--preview: an exploded picture of each step in .preview/]
  cad plates <project>/<assembly>   every printed part on beds, by material and filament, spaced by the first-layer rule: written as plate assemblies and checked; a changed part re-packs only its plate; a frame's jigs on plates of their own [--gap mm] [--no-jigs] [--json]
  cad kit <project>/<assembly>      the folder to build it from without the model, in exports/: README.md (checks, what to buy and print, cut list, drilling, the build step by step), buy.csv, the plates' 3MFs, the jigs, each beam's sheet [--pictures] [--json]
  cad list <project>/<assembly>     what it takes to build: bought parts by set, the beams' cut list and bars to buy, every screw, nut and insert in packs, wire, printed parts in grams
  cad frame <project>/<assembly>    a generated frame ("frame": { "kind": "box", "inside": [..] }): its size, its beams by length, its joins and ends
                                     --expand: written into the assembly as its beams, joins and end fittings, to edit by hand [--json] [--dry-run]
                                     --size: any frame's beams, by group, each given the lightest profile from frame.size.profiles that meets
                                     its limits, as a table naming the limit that set each; --write writes the profiles in [--json] [--dry-run]
  cad beams <project>/<assembly>    a cut-and-drill sheet for each mark of beam (beams that are the same share one), to scale, written to exports/ [--json]
                                     --jigs: the jigs its beams take, as a plate in exports/ (a drill guide per distinct hole across a beam, a tap
                                     guide per tapped end, a cut-length stop per length, a squaring corner per square join), each marked with its beam [--preview]
  cad wires <project>/<assembly>    the wiring sheet: each wire's length, gauge and ends, written to exports/ [--out wiring.md]
  cad measured <project>/<assembly> <name>=<value> …   a measurement, where the estimate was: a rule (x1c.press=0.08) or a
                                    check's prediction (task.accuracy=0.8): says what moved, and keeps a ledger of predicted
                                    against measured, shown by cad history [--unit mm] [--source "how"] [--rule "what it is"]
                                    [--force: a figure of the other sign, or under half or over twice the one it replaces (a tenth
                                    to ten times, an estimate's), refused as a slip without it]
                                    [--table: every estimate, community figure and default the assembly still rests on, the coupon
                                    that measures each, and its predictions, as Markdown; --json: as data; --out MEASURE.md: kept there]
                                    [--strike <date> <name>[=<figure>]: a row taken out of the ledger; the rule set it went into is
                                    left as it is, and the command says what it still holds]
  cad measured <name>=<value> …     the same with no assembly: a rule measured on a coupon (x1c.pilot_m3=2.9), written to
                                    your copy of its set and kept in the workspace's ledger, shown by cad history alone
                                    (--strike <date> <name> takes a row out of it)
  cad measured --export             every figure measured here that the kit lacks, as a diff of the kit's rule sets
                                    (packages/rules/<set>.json), to send to the kit [--json]
                                    The fixings coupon's rules need no --rule: x1c.pilot_m4, x1c.insert_m3 (and _petg for one
                                    plastic), x1c.nut_fit, x1c.nut_slip, x1c.thread_gap, x1c.thread_flank (45 or 60)
                                    The slot coupon's need no --rule: x1c.slot_fit, x1c.printed_slot_fit; a slot measured by
                                    caliper goes in your copy of its set (slot-8.opening=8.1), checked as a slot
  cad measure <model.stl|3mf>       a model from elsewhere, measured: size, the stretches along its length with the same
                                    cross-section, and each section's shape, with a drawing in .preview/measure/
                                    [--along x|y|z] [--at 10,50: sections there too] [--line 0.6,2.5;4.6,2.5: where lines
                                    along it are inside] [--rules <name> --source <url> --licence "…": draft rules]
  cad measure <beam.stl|3mf|section.dxf> --profile <name>   a beam's profile from a model of it, or a DXF of its
                                    section: its outline to rules/outlines/<name>.json, its slots (opening, lip, width,
                                    depth) and bores as a draft profile set, each slot matched to a known slot family or
                                    drafted as a new one, and a drawing of what was found [--source <url> --licence "…"]
                                    [--tol 0.1: how close a slot must be to a family, mm] [--along x|y|z] [--force]
  cad match <project>/<object> <model.stl|3mf>   how closely the design matches a model: both ways, signed, with the
                                    worst places and sections through them [--tol 0.2 (default: the printer's fit)]
                                    [--place "rz90 t1,2,3": how to lay the model over the design, else it is fitted]
                                    [--at 10,50: sections there too] [--samples 20000]
  --no-pictures                     measure, match: the report only, no drawings (no Chrome needed)

  cad variants <project>/<object>   the object's variants: named sets of inputs, built as <project>/<object>:<variant>
  cad compare <project>/<object> <a> <b>   two variants (or releases, 1.2.0) side by side in one preview

  <project>/<object>:<variant>      any command works on a variant: cad export keyboard/keycap:legend-f

  <project>/<object>@<version>      any command but release works on a release: cad export keyboard/keycap@0.1.0
  --set name=value,name=value       change variables that have a tweak range (any command)
  --set item.name=value             on an assembly: that item's variable (check, preview, export, show, link, list)
  --part <name>                     only that part (check, preview, export, link): e.g. --part cap
  --explode                         preview: parts moved apart, so each can be seen
  --trailer "Co-Authored-By: …"     added to release commits (for agents)
  cad --version                     this tool's version`;

// Every command and option there is: a misspelt one is refused by name, not passed over
const COMMANDS = [
  'new',
  'coupons',
  'remove',
  'move',
  'import-kle',
  'clone',
  'agents',
  'trust',
  'rules',
  'values',
  'set',
  'add',
  'why',
  'check',
  'preview',
  'animate',
  'optimise',
  'optimize',
  'export',
  'show',
  'link',
  'status',
  'release',
  'history',
  'diff',
  'printed',
  'measure',
  'measured',
  'list',
  'beams',
  'frame',
  'wires',
  'machine',
  'plot',
  'plates',
  'order',
  'kit',
  'match',
  'variants',
  'compare',
  'help',
];
const OPTIONS = [
  'table',
  'stl',
  'export',
  'strike',
  'calibrate',
  'check',
  'turns',
  'preview',
  'gap',
  'no-steps',
  'all',
  'along',
  'at',
  'bump',
  'depth',
  'dry-run',
  'explode',
  'force',
  'fresh',
  'json',
  'licence',
  'license',
  'long',
  'm',
  'material',
  'md',
  'name',
  'new',
  'no-models',
  'no-pictures',
  'no-rules',
  'note',
  'open',
  'part',
  'place',
  'pose',
  'profile',
  'progress',
  'push',
  'result',
  'rules',
  'samples',
  'set',
  'short',
  'source',
  'steps',
  'sweep',
  'tol',
  'trailer',
  'ttl',
  'version',
  'watch',
  'allow-host',
  'line',
  'unit',
  'rule',
  'label',
  'from',
  'out',
  'jigs',
  'no-jigs',
  'expand',
  'size',
  'write',
  'pictures',
  'cycles',
  'period', // cad set, cad rules, cad beams, cad frame, cad plates, cad kit, cad plot
  'a',
  'b',
  'min',
  'max',
  'poses',
  'id',
  'type',
  'parent',
  'child',
  'follow',
  'value',
  'ratio',
  'object',
  'assembly',
  'variant',
  'rotate',
  'to',
  'roll', // cad add
  'screw',
  'through',
  'into',
  'holes',
  'nut',
  'washer',
  'length',
  'torque',
  'from-fits', // cad add fasten
  'kind',
  'fitting', // cad add join
  'title',
  'description',
  'printer',
  'frame',
  'inside',
  'outside',
  'join',
  'estimate',
  'feet',
  'caps',
  'with-refs',
  'mass',
  'joint',
]; // cad new, cad remove, cad add load
// The commands that take --dry-run (each checks its edit and writes nothing); any other is refused with it, as a flag
// it passed over would let the command write
const takesDryRun = (cmd) =>
  ['new', 'set', 'add', 'remove', 'move', 'release'].includes(cmd) ||
  (cmd === 'rules' && positional()[1] === 'update') ||
  (cmd === 'frame' && (opt('expand') || (opt('size') && opt('write'))));
const DRY_RUNS =
  'the commands that take one are cad new, set, add, remove, move, release, rules update, frame --expand and frame --size --write';
// What a command takes, where that isn't <project>/<object>
const USAGE = {
  add: 'fit|joint|item|beam|loop|pose|fasten|join|guide|load|wire <project>/<assembly> --key value … [field=value …]',
  why: '<project>/<object>.<variable>',
  set: '<project>/<object> name=value …, <project>/<assembly> <address>=<value> …, or <project> field=value …',
  remove:
    '<project>/<assembly> <id | list.n | id.field> [--with-refs] [--dry-run], or <project>/<object> <variable> [--dry-run]',
  move: '<project>/<assembly> <id> --at x,y,z | --to <address> [--rotate x,y,z] [--dry-run]',
  optimise: '<project>/<problem>',
  optimize: '<project>/<problem>',
  history: '<project>[/<object>]',
  release: '<project>[/<object>] -m "what changed"',
  diff: '<project>/<object> <from> [<to>]',
  compare: '<project>/<object> <a> <b>',
  match: '<project>/<object> <model.stl|model.3mf>',
  clone: '<board.kicad_pcb | GitHub link> <name>',
};

const args = process.argv.slice(2);
// Options that stand alone. Every other takes the value after it: --name value, or -m for one-letter names
// (--sweep, --watch and --nut take one or not).
const FLAGS = [
  'with-refs',
  'stl',
  'table',
  'export',
  'calibrate',
  'check',
  'preview',
  'no-steps',
  'all',
  'dry-run',
  'explode',
  'force',
  'fresh',
  'json',
  'long',
  'md',
  'new',
  'no-models',
  'no-pictures',
  'no-rules',
  'open',
  'progress',
  'push',
  'short',
  'washer',
  'from-fits',
  'jigs',
  'no-jigs',
  'pictures',
  'expand',
  'size',
  'write',
  'estimate',
];
// The options whose value may be left out; a field=value after one is a field to set, not its value (cad new
// frame/box --assembly title=Box)
const OPTIONAL = ['sweep', 'watch', 'nut', 'assembly'];
const opt = (k) => {
  const i = args.findIndex((a) => a === `--${k}` || (k.length === 1 && a === `-${k}`));
  if (i < 0) return undefined;
  if (FLAGS.includes(k)) return true;
  if (args[i + 1] && !args[i + 1].startsWith('--') && !(OPTIONAL.includes(k) && args[i + 1].includes('=')))
    return args[i + 1];
  if (OPTIONAL.includes(k)) return true;
  throw new Error(`${args[i]} needs a value after it`);
};
// The arguments that aren't options or an option's value: cad values keyboard/case depth width --json
const takesValue = (a, next) =>
  a === '-m' ||
  (a.startsWith('--') && !FLAGS.includes(a.slice(2)) && !(OPTIONAL.includes(a.slice(2)) && String(next).includes('=')));
const positional = () =>
  args.filter((a, i) => !a.startsWith('--') && a !== '-m' && !(i > 0 && takesValue(args[i - 1], a)));
// --allow-host name[,name …], as often as wanted: the names a live view (--watch) answers to beside this computer's own
// (lib/live-guard.mjs), such as a Tailscale name. A name only: a scheme, a path or a port is refused, as a typo.
const allowedHosts = () => {
  const names = args
    .flatMap((a, i) => (a === '--allow-host' ? [args[i + 1]] : []))
    .flatMap((v) => (v === undefined || v.startsWith('--') ? [undefined] : v.split(',').map((n) => n.trim())));
  if (names.length && !opt('watch'))
    throw new Error('--allow-host goes with --watch: it names the live view by another name, so watch the run too');
  for (const n of names)
    if (!n || !/^[\w.-]+$/.test(n))
      throw new Error(
        `--allow-host takes a computer's name, such as my-laptop or my-laptop.tail0000.ts.net (got "${n ?? ''}")`,
      );
  return names;
};
// --set name=value,name=value (a value may hold an = of its own)
const sets = () =>
  Object.fromEntries(
    String(opt('set') || '')
      .split(',')
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf('=');
        return i < 0 ? [p.trim(), undefined] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
      }),
  );
const suffix = (set) =>
  Object.entries(set)
    .map(([k, v]) => `-${k}=${v}`)
    .join('')
    .replace(/[^\w.=+-]/g, '_'); // in file names: nothing that could name another folder

// --progress: what a long build or sweep is doing, on one line of stderr
const showProgress = (e) => {
  if (!opt('progress')) return;
  process.stderr.write(
    `\r\x1b[K${e.stage === 'sweep' ? `sweeping ${e.joint} ${e.step}/${e.steps}` : `building ${e.item} (${e.done})`}`,
  );
};
// Findings: as text (a mark and the words), or with --json as data: { ...about, findings: [{ level, text, code, values, refs, at }] }
// Every measurement says why it is what it is, and every object its name: a variable with a value and no rule (or an
// object with no name) is a warning, not a failure, so an older design still builds
function unruled(object, file) {
  const out = [],
    none = Object.entries(object.variables || {})
      .filter(([, v]) => v && v.value !== undefined && !v.type && !v.rule)
      .map(([n]) => n);
  if (none.length)
    out.push({
      level: 'warn',
      text: `${none.length === 1 ? 'a variable has' : `${none.length} variables have`} no rule saying why ${none.length === 1 ? 'it is' : 'they are'} what ${none.length === 1 ? 'it is' : 'they are'}: ${none.slice(0, 6).join(', ')}${none.length > 6 ? ', …' : ''}`,
      code: 'var.no-rule',
      refs: { file, variables: none },
    });
  if (!object.name)
    out.push({
      level: 'warn',
      text: 'the object has no "name": give it the file\'s name, so links and releases say what it is',
      code: 'object.no-name',
      refs: { file },
    });
  return out;
}

function report(findings, about = {}) {
  if (opt('json')) console.log(JSON.stringify({ ...about, findings }, null, 2));
  else {
    const mark = { pass: '✓', warn: '!', fail: '✗', info: '·' };
    for (const r of findings) console.log(`  ${mark[r.level]} ${r.text}`);
  }
  return findings.some((r) => r.level === 'fail');
}
const say = (...a) => {
  if (!opt('json')) console.log(...a);
}; // text output that --json leaves out

const sig = (n) => (Number.isFinite(n) ? String(Number(n.toPrecision(3))) : String(n)); // three significant figures
// A case's stiffness, and in words: a twist turns (degrees under N·m, N·m a degree), anything else moves along its load
const stiffOf = (c) => (c.moment ? c.torsion : c.stiffness);
const howFar = (c) =>
  c.moment
    ? `turns ${sig((c.angle * 180) / Math.PI)}° under ${sig(c.moment / 1000)} N·m, ${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m a degree`
    : `moves ${sig(c.deflection)} mm along its load, ${sig(c.stiffness)} N/mm`;
// How an analysed case's strength finding (fea.strength) is judged, from its least safety factor (strength or fatigue
// strength over the peak stress): held to min_safety where the object gives one (pass or fail); a factor under 1 says
// the part breaks, so it warns where nothing fails it: with no min_safety, or one under 1 that lets it pass (issue
// #750). Anything else is information. Gives the level and the words to add to the finding's text.
function strengthJudged(least, minSafety, safety) {
  const held = minSafety != null ? ` (at least ${fmt(minSafety)}×)` : '';
  if (minSafety != null && !(least >= minSafety)) return { level: 'fail', say: held };
  if (!(least < 1)) return { level: minSafety != null ? 'pass' : 'info', say: held };
  const over =
    safety != null && safety < 1
      ? 'its peak stress is over its strength'
      : 'its peak stress is over its fatigue strength, so a load that comes and goes breaks it in time';
  const hold =
    minSafety != null
      ? `give the analysis a min_safety of 1 or more (such as 2): ${fmt(minSafety)} lets a part that breaks pass`
      : 'give the analysis a min_safety (such as 2) to hold it to a safety factor';
  return {
    level: 'warn',
    say: `${held}. Predicted to break: ${over}. Make the part stronger there, or the load smaller, and ${hold}`,
  };
}
// cad optimise: run a problem (with a progress line), then report it and draw it: a 2D layout as an SVG of its
// densities, a 3D one as the preview's views of its surface
async function optimiseProblem(ref, { preview: previewing = false } = {}) {
  const [project, name] = String(ref).split('/');
  if (!project || !name) throw new Error('usage: cad optimise <project>/<problem>[:variant]');
  const allowHosts = allowedHosts();
  const file = problemFile(project, name.split(':')[0]);
  if (fs.existsSync(file)) {
    const bad = schemaFindings(readJson(file), 'problem', path.relative(WS, file));
    if (bad.length) {
      report(bad);
      process.exitCode = 1;
      return;
    }
  }
  const live = !opt('json') && process.stderr.isTTY;
  // --watch [port]: the live view, served while it runs (a watched run is always run afresh, so there is something to watch)
  const watch = opt('watch');
  if (watch && watch !== true && !(Number(watch) > 0 && Number(watch) < 65536))
    throw new Error(`--watch takes a port number (got "${watch}")`);
  const view = watch
    ? await liveView({ port: watch === true ? 8090 : Number(watch), title: `cad optimise ${ref}`, allowHosts })
    : null;
  if (view) say(`watching at ${view.url}`);
  let r;
  const rec = recorder(); // each step kept, so the run can be watched again (cad preview <project>/problems/<name>)
  try {
    ownResults();
    r = await optimised(project, name, {
      fresh: !!opt('fresh') || !!view,
      onStep: (s) => {
        rec.step(s);
        if (live)
          process.stderr.write(
            `\r\x1b[Kstep ${s.step}/${s.steps}  compliance ${s.compliance.toPrecision(5)} N·mm  change ${s.change.toFixed(3)}  sharpness ${s.beta}`,
          );
        if (view) {
          view.step(s);
          if (view.stopped()) throw new Error(`stopped from the live view at step ${s.step}`);
        }
      },
    });
  } catch (e) {
    await view?.close(e.message);
    throw e;
  } finally {
    if (live) process.stderr.write('\r\x1b[K');
  }
  // The page keeps showing the end for ten minutes (the process waits for it), so a finished run isn't a dead link
  if (view) {
    view.close(`finished: ${r.steps} steps${r.converged ? '' : ', not settled'}`, { hold: 10 * 60e3 });
    say(`the live view shows the result for ten more minutes (Ctrl-C to stop it)`);
  }
  const p = await readProblem(project, name),
    cells = r.dim === 3 ? `${r.grid.nx} × ${r.grid.ny} × ${r.grid.nz}` : `${r.grid.nx} × ${r.grid.ny}`;
  const lines = [
    `${p.material.name}${r.dim === 2 ? `, ${fmt(r.thickness)} mm thick` : ''}: ${r.cases.map((c) => (c.moment ? `${c.name} ${sig((c.angle * 180) / Math.PI)}° (${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m/°)` : `${c.name} ${sig(c.deflection)} mm (${sig(c.stiffness)} N/mm)`)).join(', ')}`,
    `${fmt(r.volume * 100)}% of the space, ${cells} cells of ${fmt(r.grid.h)} mm, ${r.steps} steps${r.converged ? '' : ' (stopped: not settled)'}${r.overhang ? `, printable built ${r.overhang}` : ''}${r.stress ? `, peak stress ${sig(r.stress.peak)} MPa (limit ${sig(r.stress.limit)}${r.stress.within === false ? ', over it at its surface' : ''})` : ''}${r.dropped ? `; ${r.dropped.length} loose ${r.dropped.length === 1 ? 'piece' : 'pieces'} dropped (${sig(r.dropped.reduce((t, v) => t + v, 0))} mm³)` : ''}${r.emptied ? `; ${r.emptied} ${r.emptied === 1 ? 'cell' : 'cells'} that wouldn't print emptied` : ''}${r.cleared ? `; sliced as the printer will, ${r.cleared} ${r.cleared === 1 ? 'cell' : 'cells'} under islands emptied` : ''}`,
    ...(r.unsupported > 0.01
      ? [
          `${fmt(r.unsupported * 100)}% of the kept regions has nothing holding it up (at ${r.overhang ? "the printer's overhang limit" : '45°'} or less): give the part more material to stand them on, or keep less`,
        ]
      : []),
    ...(r.process ? [processLine(r)] : []),
    ...(r.feature ? [featureLine(r)] : []),
    ...(r.voids?.length ? [voidsLine(r)] : []),
  ];
  let out;
  if (r.dim === 3) {
    out = paths.preview(project, `${name.replace(':', '-')}-optimised.png`);
    const triangles = r.mesh.faces.map((f) => f.map((i) => r.mesh.vertices[i]));
    await preview([{ name: 'body', label: r.title, triangles }], { title: r.title, meta: lines.join(' · '), out });
  } else {
    out = paths.preview(project, `${name.replace(':', '-')}-optimised.svg`);
    writeOutput(out, picture(r, { title: r.title, lines }));
  }
  // The run, to watch again: kept by the densities' key when it was recorded here, else its end alone
  const done = `finished: ${r.steps} steps${r.converged ? '' : ', not settled'}`,
    kept = paths.cache('runs', `${densitiesKey(p.problem)}.html`);
  if (rec.steps()) writeCacheFile(kept, rec.page(`cad optimise ${ref}`, done));
  const run = paths.preview(project, `${name.replace(':', '-')}-run.html`),
    recorded = readCacheText(kept); // (only a page this user's cad recorded: one that came with the workspace is not shown)
  writeOutput(
    run,
    recorded !== undefined
      ? recorded
      : endOnly(
          `cad optimise ${ref}`,
          r,
          `${done} (its steps weren't recorded: run it again with --fresh to watch them)`,
        ),
  );
  if (opt('json')) return console.log(JSON.stringify((({ density, history, mesh, ...x }) => x)(r), null, 2));
  console.log(`${r.title}${r.cached ? ' (cached)' : ` (${fmt(r.seconds)} s)`}`);
  for (const c of r.cases) console.log(`  ${c.name}: ${howFar(c)}`);
  if (r.mechanism)
    console.log(
      `  the output moves ${sig(r.mechanism.travel)} mm its way for ${sig(r.mechanism.input)} mm of push: an advantage of ${sig(r.mechanism.advantage)}`,
    );
  if (r.mechanism?.barelyMoves)
    console.log(
      `  warning: this mechanism barely moves: its output ${r.mechanism.travel < 0 ? 'goes the wrong way' : `travels less than the ${sig(r.mechanism.firstTravel)} mm the even block the optimiser started from moved it`}, so it does not do the job asked. Run it again with the volume a hair either side (a ten-thousandth more or less)${r.stress ? ', or with a looser stress or strain limit' : ''}, and check the output's travel before making it`,
    );
  if (r.stress && r.mechanism)
    console.log(
      `  peak stress ${sig(r.stress.peak)} MPa at its input force${r.stress.strain != null ? ` (strain ${sig(r.stress.strain * 100)}%)` : ''}, the limit ${sig(r.stress.limit)} MPa${r.stress.strainLimit != null ? ` (${sig(r.stress.strainLimit * 100)}%)` : ''}: it reaches the limit at ${sig(r.stress.force)} N of push, its output then ${sig(r.stress.travel)} mm along`,
    );
  else if (r.stress)
    console.log(
      `  peak stress ${sig(r.stress.peak)} MPa, the limit ${sig(r.stress.limit)} MPa${r.stress.held < r.stress.limit ? ` (held to ${sig(r.stress.held)} MPa at the cells' centres, optimised ${r.stress.runs} times: the first read over the limit at its surface)` : ''}${r.stress.peak > r.stress.limit * 1.02 ? ': over it (raise the volume, ease the limit, or use a smaller cell)' : ''}`,
    );
  // The part as drawn (each cell solid or empty at half density): at the cells' centres, as the limit reads it, and at
  // its surface, as cad check's strength checks read it, said beside a support or load as cad's analysis says it; the
  // limit is judged at the surface, away from them (topopt's stress.within)
  if (r.stress?.drawn) {
    const d = r.stress.drawn,
      at = (pt) => (pt ? ` at (${pt.map(fmt).join(', ')})` : '');
    console.log(
      `  as drawn, peak stress ${sig(d.peak)} MPa at the cells' centres, ${sig(d.surface)} MPa at its surface${at(d.at)} (what cad check's min_safety reads)${d.beside ? `, beside ${d.beside === 'support' ? 'a support' : 'the load'}, where stress at a support or load acting on a few points reads higher the smaller the cells (away from supports and loads: ${d.away ? `${sig(d.away.stress)} MPa${at(d.away.at)}` : 'every cell is beside one'})` : ''}`,
    );
    if (r.stress.within === false && d.judged > r.stress.limit * 1.02)
      console.log(
        `  warning: as drawn, the part reads ${sig(d.judged)} MPa at its surface${d.beside && d.away ? ' away from supports and loads' : ''}, ${sig((d.judged / r.stress.limit - 1) * 100)}% over the limit of ${sig(r.stress.limit)} MPa${r.stress.runs > 1 ? `, after ${r.stress.runs} runs holding the cells' centres lower` : ''}: give a lower limit or a smaller cell, and check the part with cad check (min_safety) before making it`,
      );
  }
  if (r.stress?.copies)
    console.log(
      `  made a little thin, peak stress ${sig(r.stress.copies.eroded)} MPa; a little thick, ${sig(r.stress.copies.dilated)} MPa${Math.max(r.stress.copies.eroded, r.stress.copies.dilated) > r.stress.limit * 1.02 ? ` (over the limit: ${p.problem?.robust ? 'a smaller cell or a looser limit' : 'give the problem robust: true'})` : ''}`,
    );
  if (r.mechanism?.copies)
    console.log(
      `  made a little thin, its output moves ${sig(r.mechanism.copies.eroded)} mm; a little thick, ${sig(r.mechanism.copies.dilated)} mm`,
    );
  if (r.dim === 3)
    console.log(
      `  ${fmt(r.volume * 100)}% of the space filled: ${fmt(r.solid / 1000)} cm³ (${fmt((r.solid / 1000) * (p.material.density || 0))} g of ${p.material.name})${r.overhang ? `, printable built ${r.overhang}` : ''}`,
    );
  else
    console.log(
      `  ${fmt(r.volume * 100)}% of the space filled, outline ${fmt(r.area)} mm² (${fmt((r.area * r.thickness) / 1000)} cm³ before bosses and holes are made exact)`,
    );
  if (r.reduced)
    console.log(
      `  ${r.reduced.before} triangles reduced to ${r.reduced.after} (${fmt((r.reduced.after / r.reduced.before) * 100)}%), the surface kept within ${fmt(r.reduced.tolerance)} mm`,
    );
  console.log(
    `  ${cells} cells of ${fmt(r.grid.h)} mm, ${r.steps} steps${r.converged ? ', settled' : ': stopped before it settled (raise steps)'}`,
  );
  if (r.process) console.log(`  ${processLine(r)}`);
  if (r.symmetry || r.extrude)
    console.log(
      `  ${[r.symmetry?.mirror ? `mirrored across ${[...r.symmetry.mirror].join(' and ')}` : '', r.symmetry?.turns ? `the same each ${r.symmetry.turns === 4 ? 'quarter' : 'half'} turn about ${r.symmetry.axis || 'z'}` : '', r.extrude ? `one section along ${r.extrude}` : ''].filter(Boolean).join(', ')}`,
    );
  if (r.feature) console.log(`  ${r.feature.thin ? 'warning: ' : ''}${featureLine(r)}`);
  if (r.grey > 0.1) console.log(`  warning: ${greyLine(r)}`);
  if (r.voids?.length) {
    console.log(`  error: ${voidsLine(r)}`);
    process.exitCode = 1;
  } else if (r.vented) console.log('  voids prevented: none enclosed, every empty pocket open to the outside');
  console.log(out);
  if (previewing)
    console.log(
      `${run}\n  ${recorded ? `the run, step by step: open it to watch it again (${r.steps} steps)` : "the run's end only: its steps weren't recorded (cad preview --fresh runs it again and records them)"}`,
    );
}
// How a milled or cast result is made, and its undercuts (none, unless an avoid region or the space's own shape sits
// behind material: the optimiser keeps every cell as solid as those on its way out, but can't fill a cell it mustn't)
function processLine(r) {
  const p = r.process,
    sides = [p.mill].flat(),
    tool = p.tool ? ` by a tool of ${fmt(p.tool)} mm radius` : '';
  const draft = p.draft ? ` with a ${fmt(p.draft)}° draft (a step out every ${p.every} layers: ${fmt(p.made)}°)` : '';
  const how = p.mill
    ? `milled from ${sides.length > 1 ? `${sides.slice(0, -1).join(', ')} and ${sides.at(-1)}` : sides[0]}${tool}`
    : typeof p.cast === 'string'
      ? `cast, drawn off ${p.cast}${draft}`
      : `cast in two halves drawn off along ${p.cast.draw} from ${fmt(p.cast.parting)} mm${draft}`;
  const n = r.narrow,
    narrow = !n
      ? ''
      : [
          n.design ? `${n.design} ${n.design === 1 ? 'cell' : 'cells'} of the design too narrow for the tool` : '',
          n.avoided
            ? `${n.avoided} ${n.avoided === 1 ? 'cell' : 'cells'} of avoid regions narrower than the tool: drill those holes, or give a smaller tool`
            : '',
        ]
          .filter(Boolean)
          .join('; ');
  const tail = narrow ? `; ${narrow}` : n ? ', and nothing narrower than the tool' : '';
  return r.undercuts
    ? `${how}: ${r.undercuts} ${r.undercuts === 1 ? 'cell is' : 'cells are'} undercut (an avoid region, or the edge of the space, with material between it and the ${p.mill ? 'tool' : 'draw'}: move it, or make it from that side)${tail}`
    : `${how}: no undercuts${tail}`;
}
// The thinnest member asked (a printer's two lines): met by the grid itself, or held to three cells, with any cells left
// in members narrower
function featureLine(r) {
  const f = r.feature,
    h = f.holds / (2 * f.cells + 1);
  if (!f.cells)
    return `thinnest member ${fmt(f.asked)} mm: every member is at least a cell (${fmt(h)} mm), so the grid holds it`;
  return `thinnest member ${fmt(f.asked)} mm: held to three cells (${fmt(f.holds)} mm)${f.thin ? `, and ${f.thin} solid ${f.thin === 1 ? 'cell is' : 'cells are'} still in a narrower member or a square outside corner: give a bigger filter radius` : ', none narrower'}`;
}
// A grey result (warned of above a tenth): its design cells between a tenth and nine tenths solid. A clear design has
// a few per cent, on its surfaces (the 3D cantilever milled from above 5.3%, free 2D cantilevers 1 to 3%): a tenth
// is a choice from those, an estimate
function greyLine(r) {
  const head = `${fmt(r.grey * 100)}% of the design is grey (neither empty nor solid): the outline drawn at half density is a guess, not a part`;
  if (r.process || r.symmetry || r.extrude)
    return `${head}. A section milled, cast or extruded across its own plane often comes out so; give the problem in 3D, make it from another side, or allow more steps`;
  if (r.stress)
    return `${head}, and its peak stress is a blurred part's: check the part again on smaller cells${r.converged ? '' : ', with more steps'}`;
  return `${head}. Allow more steps, or use smaller cells`;
}
// Enclosed voids, refused by the problem (powder that can't get out, a trapped core)
function voidsLine(r) {
  return `${r.voids.length} enclosed ${r.voids.length === 1 ? 'void' : 'voids'} (${r.voids.map((v) => `${sig(v.volume)} ${r.dim === 3 ? 'mm³' : 'mm²'} at ${v.at.map(fmt).join(', ')}`).join('; ')})${r.vented ? ', left though voids were prevented (a keep region or the space walls it in)' : ''}: powder or a core can't get out: open ${r.voids.length === 1 ? 'it' : 'each'} to the outside with an avoid region (an escape hole), or allow voids`;
}

// An object's analyses for cad check: each problem's load cases on the part, and its volume against a target
function place(triangles, [rx, ry, rz], move) {
  const [cx, sx, cy, sy, cz, sz] = [rx, ry, rz].flatMap((deg) => [
    Math.cos((deg * Math.PI) / 180),
    Math.sin((deg * Math.PI) / 180),
  ]);
  return triangles.map((t) =>
    t.map((p) => {
      let [x, y, z = 0] = p;
      [y, z] = [y * cx - z * sx, y * sx + z * cx];
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      [x, y] = [x * cz - y * sz, x * sz + y * cz];
      return [x + move[0], y + move[1], z + (move[2] || 0)].slice(0, p.length);
    }),
  );
}

// A part's analysis report, in Markdown: what was analysed, how, each load case's numbers and where, and what it
// doesn't cover
function reportText({
  turn,
  object,
  title,
  version,
  a,
  r,
  m,
  strength,
  weaker,
  grid,
  limit,
  minSafety,
  records,
  found,
}) {
  const at = (p) => `(${p.map(fmt).join(', ')})`;
  const pct = (x) => `${x >= 0 ? '+' : ''}${fmt(x * 100)}%`;
  const rows = r.cases.map(
    (c) =>
      `| ${c.name} | ${c.moment ? `${sig(c.moment / 1000)} N·m | ${sig((c.angle * 180) / Math.PI)}° | ${sig(((c.torsion / 1000) * Math.PI) / 180)} N·m/°` : `${fmt(c.force)} | ${sig(c.deflection)} | ${sig(c.stiffness)}`}${c.change ? ` (${pct(c.change.stiffness)})` : ''} | ${sig(c.stress)}${c.change ? ` (${pct(c.change.stress)})` : ''} at ${at(c.stressAt)}${c.beside ? `, beside ${c.beside === 'support' ? 'a support' : 'the load'}${c.away ? `; ${sig(c.away.stress)} away from them, at ${at(c.away.at)}` : ''}` : ''} | ${strength ? `${sig(strength / c.stress)}×` : '–'}${m.fatigue ? ` (fatigue ${sig(m.fatigue / c.stress)}×)` : ''} | ${sig(c.movement)} at ${at(c.movementAt)} |`,
  );
  return [
    `# ${title}: analysed under ${a.problem}`,
    '',
    `${object} ${version || ''}. Analysed on ${grid}, ${m.name} (modulus ${fmt(m.modulus)} MPa${strength ? `, strength ${fmt(strength)} MPa${weaker ? ' across its layers' : ''}` : ''}${m.fatigue ? `, fatigue strength ${fmt(m.fatigue)} MPa` : ''}). Positions are in mm, in the problem's frame${turn ? ' (the part turned back from how it prints)' : ''}.${r.cases[0]?.change ? ` In brackets: the change from ${fmt(r.cases[0].change.cell)} mm cells. Stiffness that changes by 5% or less has settled${minSafety != null ? ', and with a least safety factor asked, the peak stress must too' : ''}; peak stress at a sharp inside corner, or beside a support or load held at a few points, keeps rising as cells shrink, so read it with its change.` : " On the problem's own cells: a quick check. Give the analysis a smaller cell to verify it."}`,
    '',
    '| Load case | Force (N) | Moves its load (mm) | Stiffness (N/mm) | Peak stress (MPa) | Safety factor | Largest movement (mm) |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
    `Volume ${fmt(r.volume)} mm³.${limit != null ? ` Limit on movement: ${fmt(limit)} mm.` : ''}${minSafety != null ? ` Least safety factor: ${fmt(minSafety)}×.` : ''}`,
    '',
    '## Findings',
    '',
    ...found.map((f) => `- ${f.level}: ${f.text}`),
    '',
    '## Verification',
    '',
    ...(records.length
      ? records.map(
          (v) => `- ${v.kind}, ${v.date}${v.by ? `, by ${v.by}` : ''}: ${v.summary}${v.source ? ` (${v.source})` : ''}`,
        )
      : [
          r.critical
            ? '**Unverified.** This part is safety-critical: do not rely on it until a test or an independent analysis is recorded.'
            : 'None recorded.',
        ]),
    '',
    "## What this doesn't cover",
    '',
    '- The analysis is linear and static, on cubes: a design aid, not engineering sign-off. Stress at sharp inside corners, and where supports and loads are applied, depends on the cell size; compare a finer cell before trusting a peak.',
    '- Material values are data-sheet figures. Printed parts vary with the printer, settings and spool, and are weaker across their layers; measure your own.',
    '- Buckling, impact, creep, heat and wear are not checked.',
    '',
  ].join('\n');
}

async function analyses(b, d, tag) {
  const lookup = (n) => {
    const v = n.split('.').reduce((o, k) => (o == null ? o : o[k]), b.values);
    if (typeof v !== 'number') throw new Error(`analysis: "${n}" isn't a number`);
    return v;
  };
  const all = [];
  for (const a of b.object.analysis || [])
    all.push(
      ...(await (async () => {
        const part = a.part ? b.parts.find((p) => p.name === a.part) : b.parts.find((p) => p.role !== 'support');
        if (!part) return [{ level: 'fail', text: `analysis: no part "${a.part}"`, code: 'fea.part' }];
        // A part drawn in its print orientation, turned back into the problem's frame: rotated (degrees about x, then y,
        // then z, as JSCAD's rotate), then moved
        const turn =
          (a.rotate || []).map((x) => evaluate(x, lookup)).some(Boolean) ||
          (a.move || []).map((x) => evaluate(x, lookup)).some(Boolean);
        const turned = turn
          ? place(
              part.triangles,
              (a.rotate || [0, 0, 0]).map((x) => evaluate(x, lookup)),
              (a.move || [0, 0, 0]).map((x) => evaluate(x, lookup)),
            )
          : part.triangles;
        const cell = a.cell != null ? evaluate(a.cell, lookup) : undefined;
        const r = await analysePart(turned, d.project, a.problem, { cell }),
          m = r.material;
        // A check of the check: with a cell given, the part is analysed again on cells a quarter bigger, and how much each
        // number changes says whether the cells are small enough (settledFinding). The peak stress is judged only where
        // the part is held to a safety factor (min_safety): at a sharp inside corner it never settles (in theory it's
        // endless there), so elsewhere it's reported, not judged.
        if (cell) {
          const coarser = await analysePart(turned, d.project, a.problem, { cell: cell * 1.25 });
          r.cases.forEach((c, n) => {
            const o = coarser.cases[n];
            c.change = {
              stiffness: stiffOf(c) / stiffOf(o) - 1,
              stress: c.stress / o.stress - 1,
              cell: coarser.grid.h,
            };
          });
        }
        const limit = a.max_deflection != null ? evaluate(a.max_deflection, lookup) : null;
        const minSafety = a.min_safety != null ? evaluate(a.min_safety, lookup) : null;
        let out = null;
        if (r.dim !== 3) {
          // a flat part's picture: its cells as analysed, with the supports and loads
          out = paths.preview(d.project, `${d.name}${tag}-analysis-${a.problem.replace(':', '-')}.svg`);
          writeOutput(
            out,
            picture(
              { ...r, ...(await readProblem(d.project, a.problem)).problem },
              {
                title: `${b.object.title || d.name}: ${a.problem}`,
                lines: r.cases.map(
                  (c) =>
                    `${c.name}: ${sig(c.deflection)} mm, ${sig(c.stiffness)} N/mm, peak stress ${sig(c.stress)} MPa`,
                ),
              },
            ),
          );
        }
        // Safety factors: against the material's strength (its weaker one across a print's layers, where it has one), and
        // its fatigue strength where it has one
        const strength = m.strength ? Math.min(m.strength, m.strength_z ?? Infinity) : null,
          weaker = m.strength_z != null && m.strength_z < m.strength;
        const grid = `${[r.grid.nx, r.grid.ny, r.grid.nz].filter(Boolean).join(' × ')} cells of ${fmt(r.grid.h)} mm`;
        const at = (p) => `(${p.map(fmt).join(', ')})`;
        const found = r.cases.flatMap((c) => {
          const safety = strength ? strength / c.stress : null,
            fatigue = m.fatigue ? m.fatigue / c.stress : null;
          const text = c.moment
            ? `${a.problem} ${c.name}: ${howFar(c)}`
            : `${a.problem} ${c.name}: moves ${sig(c.deflection)} mm under ${fmt(c.force)} N, ${sig(c.stiffness)} N/mm`;
          const values = {
            ...(c.moment
              ? { angle: c.angle, moment: c.moment, torsion: c.torsion }
              : { deflection: c.deflection, force: c.force, stiffness: c.stiffness }),
            stress: c.stress,
            ...(limit != null ? { limit } : {}),
          };
          const refs = { problem: a.problem, part: part.name, ...(out ? { picture: path.relative(WS, out) } : {}) };
          const least = Math.min(safety ?? Infinity, fatigue ?? Infinity),
            judged = strengthJudged(least, minSafety, safety);
          // A peak beside a support or load is said, with the peak away from the cells beside them: there a hold on a few
          // points reads higher the smaller the cells. The peak beside it stays the one judged, as the cautious one,
          // against min_safety and, without it, for the warning that a part is predicted to break (issue #750)
          const away = c.beside
            ? `, beside ${c.beside === 'support' ? 'a support' : 'the load'}, where stress at a support or load acting on a few points reads higher the smaller the cells (away from supports and loads: ${c.away ? `${sig(c.away.stress)} MPa at ${at(c.away.at)}` : 'every cell is beside one'})${safety != null ? (judged.level !== 'info' ? '; judged on the peak beside it' : '; the safety factor is for the peak beside it') : ''}`
            : '';
          const strong = `peak stress ${sig(c.stress)} MPa at ${at(c.stressAt)}${away}${safety != null ? `: ${sig(safety)}× under ${m.name}'s ${weaker ? 'strength across its layers' : 'strength'}${fatigue != null ? `, ${sig(fatigue)}× under its fatigue strength` : ''}` : ''}`;
          const settled = c.change ? [settledFinding(a.problem, c.name, c.change, minSafety != null)] : [];
          return [
            {
              level: limit == null || c.moment ? 'info' : c.deflection <= limit ? 'pass' : 'fail',
              text: limit == null ? text : `${text} (at most ${fmt(limit)})`,
              code: 'fea.deflection',
              values,
              refs,
            },
            ...settled,
            {
              level: judged.level,
              text: `${a.problem} ${c.name}: ${strong}${judged.say}`,
              code: 'fea.strength',
              values: {
                stress: c.stress,
                at: c.stressAt,
                ...(c.beside ? { beside: c.beside, away: c.away } : {}),
                ...(safety != null ? { safety } : {}),
                ...(fatigue != null ? { fatigue } : {}),
                ...(minSafety != null ? { min: minSafety } : {}),
              },
              refs,
            },
          ];
        });
        // fea's own warnings (fea.coarse-stress: a peak in a member too few cells thick to read stress closely), each
        // with its problem and load case named
        for (const f of r.findings || [])
          found.push({
            ...f,
            text: `${a.problem} ${f.text}`,
            refs: { problem: a.problem, part: part.name, case: f.case },
          });
        // Members the grid is too coarse for: under four cells thick, a cell's stiffness is a rough figure
        if (r.thin && r.thin.share > 0.05)
          found.push({
            level: 'warn',
            code: 'fea.coarse',
            values: { share: r.thin.share, cells: r.thin.cells, cell: r.grid.h },
            refs: { problem: a.problem, part: part.name },
            text: `${a.problem}: ${fmt(r.thin.share * 100)}% of the part is in members under ${r.thin.cells} cells (${fmt(r.thin.cells * r.grid.h)} mm) thick, where the stiffness is rough: use a smaller cell (${fmt(r.grid.h / 2)} mm) and see that it settles`,
          });
        const grams = m.density ? ` (${fmt((r.volume / 1000) * m.density)} g of ${m.name})` : '';
        if (a.volume != null) {
          const want = evaluate(a.volume, lookup),
            tol = a.tolerance ?? 0.01,
            off = (r.volume - want) / want;
          found.push({
            level: Math.abs(off) <= tol ? 'pass' : 'fail',
            text: `volume ${fmt(r.volume)} mm³${grams}: ${off >= 0 ? '+' : ''}${fmt(off * 100)}% from ${fmt(want)} (within ${fmt(tol * 100)}%)`,
            code: 'fea.volume',
            values: { volume: r.volume, target: want, off },
          });
        } else
          found.push({
            level: 'info',
            text: `volume ${fmt(r.volume)} mm³${grams}`,
            code: 'fea.volume',
            values: { volume: r.volume },
          });
        // A safety-critical part stays unverified until a test or an independent analysis is recorded against it
        const records = b.object.verification || [];
        if (r.critical)
          found.push(
            records.length
              ? {
                  level: 'pass',
                  text: `${a.problem} is safety-critical: verified by ${records.map((v) => `${v.kind} (${v.date})`).join(', ')}`,
                  code: 'fea.verified',
                  values: { records },
                }
              : {
                  level: 'warn',
                  text: `${a.problem} is safety-critical and unverified: rulecad's analysis is a design aid. Test it, or have it analysed independently, and record that under "verification"`,
                  code: 'fea.unverified',
                },
          );
        // The report: everything above, with where, written next to the previews
        const report = paths.preview(d.project, `${d.name}${tag}-report-${a.problem.replace(':', '-')}.md`);
        writeOutput(
          report,
          reportText({
            turn,
            object: `${d.project}/${d.name}${tag}`,
            title: b.object.title || d.name,
            version: b.object.version,
            a,
            r,
            m,
            strength,
            weaker,
            grid,
            limit,
            minSafety,
            records,
            found,
          }),
        );
        writeOutput(
          report.replace(/\.md$/, '.json'),
          JSON.stringify(
            {
              object: `${d.project}/${d.name}${tag}`,
              version: b.object.version,
              problem: a.problem,
              critical: r.critical,
              verification: records,
              material: {
                name: m.name,
                modulus: m.modulus,
                strength: m.strength,
                ...(m.strength_z != null ? { strength_z: m.strength_z } : {}),
                ...(m.fatigue != null ? { fatigue: m.fatigue } : {}),
              },
              grid: r.grid,
              volume: r.volume,
              cases: r.cases,
              findings: found.map(({ level, code, text }) => ({ level, code, text })),
            },
            null,
            2,
          ) + '\n',
        );
        found.push({
          level: 'info',
          text: `report (${grid}): ${path.relative(WS, report)}`,
          code: 'fea.report',
          refs: { report: path.relative(WS, report) },
        });
        return found;
      })()),
    );
  return all;
}

// cad rules update <set>: the workspace's copy of a kit set given the kit's newer figures and new rules (sheet.mjs
// kitDifference says which are the kit's to take), keeping the measured, the newer and the copy's own, and saying each
function updateRules(name) {
  plainName(name, 'rule set name');
  const u = updateSet(name),
    rel = `rules/${name}.json`;
  if (!u.copy) {
    const text = `no ${rel} in this workspace: the first design to use ${name} copies in the kit's as it is then`;
    return console.log(opt('json') ? JSON.stringify({ set: name, file: null, updated: false, text }, null, 2) : text);
  }
  const d = u.difference,
    taken = d.changed.length + d.refreshed.length + d.added.length + u.fields.length > 0,
    dry = !!opt('dry-run'),
    said = (v) => (typeof v === 'number' || typeof v === 'string' ? String(v) : JSON.stringify(v)),
    was = (k) => `${said(u.copy.rules[k]?.value)} here, ${said(u.kit.rules[k]?.value)} in the kit's`;
  if (taken && !dry) {
    insideWorkspace(u.file); // (never written through a link out of rules/)
    writeDesign(u.file, JSON.stringify(u.set, null, 2) + '\n'); // (whole: own-files.mjs)
  }
  if (opt('json'))
    return console.log(
      JSON.stringify(
        {
          set: name,
          file: rel,
          updated: taken && !dry,
          ...(dry ? { dryRun: true } : {}),
          changed: d.changed.map((k) => ({ rule: k, from: u.copy.rules[k]?.value, to: u.kit.rules[k]?.value })),
          added: d.added,
          refreshed: d.refreshed,
          fields: u.fields,
          kept: { measured: d.measured, newer: d.newer, own: d.own },
        },
        null,
        2,
      ),
    );
  const lines = [
    ...d.changed.map(
      (k) =>
        `  ${k}: ${said(u.copy.rules[k]?.value)} → ${said(u.kit.rules[k]?.value)} (the kit's, ${u.kit.rules[k].kind ?? 'no kind'}, checked ${u.kit.rules[k].checked})`,
    ),
    ...(d.added.length ? [`  added from the kit's: ${d.added.join(', ')}`] : []),
    ...(d.refreshed.length
      ? [
          `  the same figure, with what the kit's adds or has newer (its source, words, date or range): ${d.refreshed.join(', ')}`,
        ]
      : []),
    ...(u.fields.length ? [`  the set's own fields, as the kit's: ${u.fields.join(', ')}`] : []),
    ...(d.measured.length ? [`  kept as measured: ${d.measured.map((k) => `${k} (${was(k)})`).join(', ')}`] : []),
    ...(d.newer.length
      ? [`  kept as yours, checked on or after the kit's date: ${d.newer.map((k) => `${k} (${was(k)})`).join(', ')}`]
      : []),
    ...(d.own.length ? [`  kept, the kit has none: ${d.own.join(', ')}`] : []),
  ];
  console.log(
    taken
      ? `${dry ? 'would update' : 'updated'} ${rel} from the kit's ${name}${dry ? ' (--dry-run: nothing written)' : ''}:`
      : `${rel} is up to date with the kit's ${name}${lines.length ? ':' : ''}`,
  );
  for (const l of lines) console.log(l);
}

// cad rules list [word] [--part motor], cad rules find <word>: the sets there are, read from their files (issue #528)
function listRules(what, word) {
  if (what === 'find' && word == null) throw new Error('usage: cad rules find <word> [--part <part>] [--json]');
  const part = typeof opt('part') === 'string' ? opt('part') : undefined,
    found = listSets({ word, part });
  if (opt('json')) return console.log(JSON.stringify(found, null, 2));
  const order = ['measured', 'spec', 'community', 'default', 'derived', 'estimate'],
    rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length);
  for (const x of found) {
    const kinds = Object.entries(x.kinds)
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([k, n]) => `${n} ${k}`)
      .join(', ');
    console.log(
      `${x.name}  ${x.part ?? '(no part)'}  ${x.what}  ${x.rules} rule${x.rules === 1 ? '' : 's'}${kinds ? `: ${kinds}` : ''}${x.own ? '  (yours, in rules/)' : ''}`,
    );
  }
  const total = word == null && part == null ? found.length : listSets().length;
  return console.log(word == null && part == null ? `${total} rule sets` : `${found.length} of ${total} rule sets`);
}

// cad rules check / draw / draft / list / find: rule sets themselves, not a design's use of them
function ruleSheets(what, names) {
  if (what === 'check') {
    // a set fails on a finding of level fail; a warning or a note is said and the set still passes
    const results = checkSets(names),
      fails = (r) => r.findings.filter((x) => x.level === 'fail').length,
      bad = results.filter(fails),
      noted = results.filter((r) => r.findings.length && !fails(r));
    if (opt('json'))
      console.log(
        JSON.stringify(
          results.map((r) => ({ name: r.name, findings: r.findings, ...(r.notes ? { notes: r.notes } : {}) })),
          null,
          2,
        ),
      );
    else {
      for (const r of results.filter((x) => x.findings.length)) {
        console.log(`${r.name}: ${fails(r) ? `${fails(r)} to fix` : `passes, ${r.findings.length} to know`}`);
        for (const x of r.findings)
          console.log(`  ${{ fail: 'FAIL', warn: 'WARN', info: 'NOTE' }[x.level] ?? 'FAIL'}  ${x.text}  (${x.code})`);
      }
      // notes never fail: an alias names one line per set, what a copy lacks of the kit's set says it whole
      for (const r of results.filter((x) => x.notes)) {
        const alias = r.notes.filter((x) => x.code === 'rules.alias'),
          rest = r.notes.filter((x) => x.code !== 'rules.alias');
        if (alias.length)
          console.log(
            `${r.name}: NOTE  ${alias.map((x) => `${x.rule} is also read as ${x.values.alias}`).join(', ')}  (rules.alias)`,
          );
        for (const x of rest) console.log(`${r.name}: NOTE  ${x.text}  (${x.code})`);
      }
      console.log(
        `${results.length - bad.length} of ${results.length} rule sets pass${noted.length ? ` (${noted.length} with something to know)` : ''}`,
      );
    }
    process.exitCode = bad.length ? 1 : 0;
    return;
  }
  if (what === 'list' || what === 'find') return listRules(what, names[0]);
  const name = names[0];
  if (!name)
    throw new Error(
      `usage: cad rules ${what} <set>${what === 'draft' ? ` --from <file.pdf>, or cad rules draft ${[...draftParts(), 'printer'].join('|')} <name>` : ''}`,
    );
  if (what === 'update') return updateRules(name);
  if (what === 'draw') {
    // into .preview/rules/, where the other commands put their pictures (issue #528), unless --out says where
    const svg = drawSet(name),
      to = opt('out') ? path.resolve(opt('out')) : paths.preview('rules', `${plainName(name, 'rule set name')}.svg`);
    writeOutput(to, svg); // (in the workspace never through a link: own-files.mjs)
    return console.log(
      `drew ${path.relative(process.cwd(), to).split(path.sep).join('/')}: compare it with the datasheet`,
    );
  }
  const save = (as, set) => {
    refusePrinterAsSetName(as); // (rules/printer.json would stand for every project's printer: workspace.mjs ruleSetOf)
    const to = insideWorkspace(
      path.join(paths.rules ? paths.rules() : path.join(WS, 'rules'), `${plainName(as, 'rule set name')}.json`),
    ); // (from the command line: never ../, nor through a link out of rules/)
    if (fs.existsSync(to) && !opt('force'))
      throw new Error(`${path.relative(WS, to)} already exists (--force replaces it)`);
    writeDesign(to, JSON.stringify(set, null, 2) + '\n'); // (whole, never through a link: own-files.mjs)
    return to;
  };
  // cad rules draft printer <name>: the kit's X1C, every figure an estimate to set for the printer (issue #445)
  if (name === 'printer' && !opt('from')) {
    const as = names[1];
    if (!as) throw new Error('usage: cad rules draft printer <name>, as cad rules draft printer mk3s');
    plainName(as, 'rule set name');
    if (!opt('force') && fs.existsSync(path.join(RULE_DIRS.at(-1), `${as}.json`)))
      throw new Error(
        `the kit has a rule set "${as}" already: name it in your project as it is (cad set <project> printer=${as}), or give --force to draft one of your own in its place in rules/${as}.json`,
      );
    const to = save(as, draftPrinter(as));
    return console.log(
      `a draft printer in ${path.relative(WS, to)}, every figure the X1C's, marked estimate: set each for your printer (docs/guides/your-printer.md), name it in a project with cad set <project> printer=${as}, then cad rules check ${as}`,
    );
  }
  // cad rules draft profile <name>: every field of the vocabulary for that part, to fill from a sheet
  if (draftParts().includes(name) && !opt('from')) {
    const part = name,
      as = names[1];
    if (!as) throw new Error(`usage: cad rules draft ${part} <name>`);
    const to = save(as, draftPart(part, as));
    return console.log(
      `a draft ${part.replace('_', ' ')} in ${path.relative(WS, to)}, every figure an estimate: fill it from the maker's sheet (source, page, date), then cad rules check ${as} and cad rules draw ${as}`,
    );
  }
  if (!opt('from'))
    throw new Error(
      `usage: cad rules draft <name> --from <file.pdf>, or cad rules draft ${[...draftParts(), 'printer'].join('|')} <name>`,
    );
  refusePrinterAsSetName(name); // (before the sheet is read: rules/printer.json would stand for every project's printer)
  const { set, found } = draftSet(name, opt('from'));
  if (!found)
    return console.log(
      `no figures in ${opt('from')}'s text: it's probably a picture of a drawing, so read it by eye and write rules/${name}.json by hand`,
    );
  const to = save(name, set);
  return console.log(
    `${found} figures in ${path.relative(WS, to)}, every one an estimate: name them from the vocabulary, check them against the datasheet, then cad rules check ${name}`,
  );
}

async function main() {
  const first = args[0],
    pos = positional(),
    [cmd = first, ref] = pos; // names first or options first: cad check --json keyboard/case
  if (!first || ['help', '--help', '-h'].includes(first)) return console.log(HELP);
  if (['--version', '-v', 'version'].includes(first))
    return console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  if (!COMMANDS.includes(cmd)) {
    const guess = near(cmd, COMMANDS);
    throw new Error(`no command "${cmd}"${guess ? ` (did you mean "${guess}"?)` : ''}: cad help lists them`);
  }
  const odd = args.find((a) => a.startsWith('--') && !OPTIONS.includes(a.slice(2)));
  if (odd) {
    const guess = near(odd.slice(2), OPTIONS);
    throw new Error(`no option ${odd}${guess ? ` (did you mean --${guess}?)` : ''}: cad help lists them`);
  }
  if (configError) throw configError;
  if (opt('dry-run') && !takesDryRun(cmd))
    throw new Error(`cad ${cmd}${opt('size') ? ' --size' : ''} takes no --dry-run, so nothing is run: ${DRY_RUNS}`);

  if (cmd === 'new' && (opt('assembly') || !String(ref || '').includes('/')))
    return newCommand(ref ?? (typeof opt('assembly') === 'string' ? opt('assembly') : undefined));
  if (cmd === 'new') {
    // an object, from the template; --dry-run and --json as the other edits
    const r = newObject(ref, { dryRun: !!opt('dry-run') }),
      [project, name] = String(ref).split('/');
    return edited(r, 'new', {}, `${r.dryRun ? 'would make' : 'made'} projects/${project}/objects/${name}.{js,json}`);
  }

  if (cmd === 'rules' && ['check', 'draw', 'draft', 'update', 'list', 'find'].includes(ref))
    return ruleSheets(ref, pos.slice(2));

  if (cmd === 'trust') {
    // this workspace may do what its cad.config.json asks (designs outside the sandbox, its own targets)
    const what = asks();
    if (!what.length) return console.log('this workspace asks for nothing outside the sandbox: nothing to trust');
    trust();
    return console.log(
      `trusted ${WS} for ${what.join(' and ')} (kept in your own list; a workspace that asks for more is asked again)`,
    );
  }

  if (cmd === 'agents') {
    // the notes for AI agents, into this workspace (AGENTS.md, and CLAUDE.md pointing at it): neither written through
    // a link, which in a workspace from someone else could lead to a file of the user's elsewhere (rules.mjs)
    const to = insideWorkspace(path.join(WS, 'AGENTS.md')),
      ours = fs.readFileSync(path.join(TOOL, 'AGENTS.md'), 'utf8'),
      record = paths.cache('agents.md');
    insideWorkspace(path.join(WS, 'CLAUDE.md'));
    // An AGENTS.md as cad agents last wrote it (or, with no record of that, one that is an earlier copy of ours) is
    // brought up to date; one edited here is kept, unless --force
    const mine = fs.existsSync(to) ? fs.readFileSync(to, 'utf8') : null,
      last = readCacheText(record) ?? null; // (never read through a link out, and only a record this user's cad kept)
    const ourCopy =
      mine === null || mine === ours || (last !== null ? mine === last : mine.startsWith(ours.split('\n')[0]));
    if (!ourCopy && !opt('force'))
      throw new Error(
        "AGENTS.md here has been edited (or isn't rulecad's): it is kept as it is (cad agents --force replaces it)",
      );
    writeDesign(to, ours); // (whole, never through a link: own-files.mjs)
    writeCacheFile(record, ours);
    const claude = path.join(WS, 'CLAUDE.md');
    if (!fs.existsSync(claude)) writeDesign(claude, '@AGENTS.md\n');
    else {
      const said = fs.readFileSync(claude, 'utf8');
      if (!said.includes('@AGENTS.md')) writeDesign(claude, `${said}\n@AGENTS.md\n`);
    }
    return console.log(
      `wrote ${path.relative(process.cwd(), to) || 'AGENTS.md'}: how an AI agent should design here (CLAUDE.md includes it)`,
    );
  }
  if (cmd === 'import-kle') {
    // a layout from keyboard-layout-editor.com into a project's layouts/
    const [project, name] = String(pos[2] || '').split('/');
    if (!ref || !fs.existsSync(ref) || !project || !/^[a-z][a-z0-9-]*$/.test(name || ''))
      throw new Error(
        'usage: cad import-kle <layout.json> <project>/<name> (the JSON download, or a file with its Raw data)',
      );
    const { layout, notes } = fromKLE(fs.readFileSync(ref, 'utf8'));
    const to = path.join(paths.project(project), 'layouts', `${name}.json`);
    checkDesign(to); // (never through a link, a dangling one included: own-files.mjs)
    if (fs.existsSync(to) && !opt('force'))
      throw new Error(`${path.relative(WS, to)} already exists (--force to replace it)`);
    writeDesign(to, `${JSON.stringify({ title: layout.title || name, ...layout }, null, 1)}\n`);
    console.log(
      `made ${path.relative(WS, to)}: ${layout.rows.length} rows, ${layout.rows.flat().filter((k) => !k.gap).length} keys`,
    );
    for (const n of notes) console.log(`  note: ${n}`);
    return;
  }
  if (cmd === 'clone')
    return cloneBoard(ref, pos[2], {
      source: opt('source'),
      licence: opt('licence') || opt('license'),
      force: !!opt('force'),
      noModels: !!opt('no-models'),
    });
  if (cmd === 'status') return status(ref);
  if (cmd === 'measure') {
    if (!ref)
      throw new Error(
        'usage: cad measure <model.stl|model.3mf> [--along x] [--at 10,50] [--line 0.6,2.5] [--rules <name> --source <url>], or cad measure <beam.stl|3mf|section.dxf> --profile <name>',
      );
    if (opt('profile')) {
      const { measureProfile } = await import('../lib/profilemeasure.mjs');
      return measureProfile(ref, {
        profile: opt('profile'),
        along: opt('along'),
        tol: opt('tol') && opt('tol') !== true ? opt('tol') : undefined,
        source: opt('source'),
        licence: opt('licence') || opt('license'),
        force: !!opt('force'),
        pictures: !opt('no-pictures'),
      });
    }
    if (/\.dxf$/i.test(ref))
      throw new Error(
        "a DXF is a drawing of a section, not a model: cad measure <section.dxf> --profile <name> reads a beam's profile from it",
      );
    const list = (k) =>
      opt(k) && opt(k) !== true
        ? String(opt(k))
            .split(k === 'line' ? ';' : ',')
            .filter(Boolean)
        : [];
    return measure(ref, {
      along: opt('along'),
      at: list('at'),
      line: list('line'),
      rules: opt('rules'),
      source: opt('source'),
      licence: opt('licence') || opt('license'),
      force: !!opt('force'),
      pictures: !opt('no-pictures'),
    });
  }
  if (cmd === 'coupons') return couponsCommand();
  // (cad measured with no assembly: --export, or a figure written as it is; cad history alone: those figures)
  if (cmd === 'measured' && !ref) return measuredCommand(null);
  if (cmd === 'history' && !ref) return history(null);
  if (!ref || (cmd === 'add' && !pos[2])) throw new Error(`usage: cad ${cmd} ${USAGE[cmd] || '<project>/<object>'}`);
  // A name that is both an assembly and an object of its project is refused by both files, whatever the command: either
  // would be read in place of the other (issue #428)
  const clash = nameClash(ref);
  if (clash) throw clash;
  if (cmd === 'release')
    return ref.includes('/') ? releaseObject(locate(ref)) : opt('all') ? releaseAll(ref) : releaseProject(ref);
  if (cmd === 'variants') return variants(locate(ref));
  if (cmd === 'compare') return compareVariants(locate(ref), pos[2], pos[3]);
  // These build an assembly as its file says: a --set would be passed over, so it is refused by name
  if (opt('set') !== undefined && ['measured', 'frame', 'machine', 'plot', 'plates', 'order', 'kit'].includes(cmd))
    throw new Error(
      `cad ${cmd} builds ${ref} as its file says and takes no --set: try the value with cad check ${ref} --set <item>.<variable>=<value>, then write it into the file with cad set`,
    );
  if (cmd === 'measured') return measuredCommand(ref);
  if (cmd === 'list' || cmd === 'wires' || cmd === 'beams') return listCommand(cmd, ref);
  if (cmd === 'frame') return frameCommand(ref);
  if (cmd === 'machine' || cmd === 'plot') return machineCommand(cmd, ref);
  if (cmd === 'plates' || cmd === 'order') return platesCommand(cmd, ref);
  if (cmd === 'kit') return kitCommand(ref);
  if (cmd === 'history') return history(ref);
  if (cmd === 'diff') return diff(locate(ref), pos[2], pos[3] || null);
  if (cmd === 'printed') return printed(locate(ref));
  if (cmd === 'why') return explainValue(ref);
  if (cmd === 'set')
    return isAssembly(ref) ? editFields(ref) : !ref.includes('/') ? editProject(ref) : editVariables(ref);
  if (cmd === 'add') return editAssembly(pos[1], pos[2]);
  if (cmd === 'remove' || cmd === 'move') return removeOrMove(cmd, ref, pos[2]);
  if (cmd === 'optimise' || cmd === 'optimize') return await optimiseProblem(ref);
  // A problem file's preview: its result drawn, and its run to watch again (or live, with --watch)
  const problemRef = /^(?:projects[\\/])?([^\\/]+)[\\/]problems[\\/]([^\\/:]+?)(?:\.json)?(:[^\\/]+)?$/.exec(ref || '');
  if (cmd === 'preview' && problemRef)
    return await optimiseProblem(`${problemRef[1]}/${problemRef[2]}${problemRef[3] || ''}`, { preview: true });
  if (isAssembly(ref)) return assembly(cmd, ref);
  const [base, at] = ref.split('@');
  const d = at ? materialise(locate(base), at) : locate(ref),
    set = sets();
  // A check reads the files against their schemas first: a broken .json is said as that, before a build fails on it
  if (cmd === 'check' && !at && fs.existsSync(d.json)) {
    const bad = fileFindings(d, readJson(d.json), { rules: false }).filter((f) => f.level === 'fail'); // (readJson: broken JSON is named with its file; the problems it reads too, before a build reads them: #523)
    if (bad.length) {
      say(`${d.project}/${d.name}`);
      report(bad, { object: `${d.project}/${d.name}` });
      process.exitCode = 1;
      return;
    }
  }
  const b = opt('part') ? pick(await build(d, set), { part: opt('part') }) : await build(d, set);
  const tag = `${d.variant ? `-${d.variant}` : ''}${suffix(set)}${opt('part') ? `-${opt('part')}` : ''}`; // in file names
  const title = `${b.object.title || b.object.name}${d.variant ? ` (${d.variant})` : ''}`,
    version = b.object.version || '0.0.0';

  if (b.circuit && ['check', 'preview', 'export'].includes(cmd)) return board(cmd, d, b, { title, version, tag });

  if (cmd === 'match') {
    const file = pos[2];
    if (!file || file.startsWith('--'))
      throw new Error(`usage: cad match ${ref} <model.stl|model.3mf> [--tol 0.2] [--place "rz90 t1,2,3"]`);
    const tol = opt('tol') ? Number(opt('tol')) : (printer(b, d).fit ?? 0.2);
    const ok = await match(b, d, file, {
      place: opt('place'),
      tol,
      samples: Number(opt('samples')) || 20000,
      at: opt('at') ? String(opt('at')).split(',') : [],
      title: `${title} ${version}`,
      tag,
      pictures: !opt('no-pictures'),
    });
    process.exitCode = ok ? 0 : 1;
    return;
  }

  if (cmd === 'values') {
    const list = valuesOf(b, positional().slice(2));
    if (opt('json')) return console.log(JSON.stringify({ object: `${d.project}/${d.name}`, values: list }, null, 2));
    for (const v of list)
      console.log(`${v.name.padEnd(18)} ${`${fmt(v.value)} ${v.unit}`.padEnd(14)} ${v.expr ? `= ${v.expr}` : ''}`);
    return;
  }

  if (cmd === 'rules') {
    const read = readByDesign(b);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          {
            object: `${d.project}/${d.name}`,
            // every variable and rule of its sets, each with whether the design reads it
            variables: b.entries.map((e) => ({
              name: e.name,
              value: e.value,
              unit: e.unit || null,
              expr: e.expr || null,
              rule: e.rule || null,
              ...(e.source ? { source: e.source, kind: e.kind || null } : {}),
              read: read.has(e.name),
            })),
          },
          null,
          2,
        ),
      );
    // the design's own variables and the rules it reads; the rest of its sets only with --all (issue #428)
    const all = !!opt('all'),
      shown = b.entries.filter((e) => all || read.has(e.name)),
      left = b.entries.length - shown.length;
    for (const e of shown)
      console.log(
        `${e.name.padEnd(18)} ${`${fmt(e.value)} ${e.unit || ''}`.padEnd(14)} ${e.expr ? `= ${e.expr}  ` : ''}${e.rule || ''}${e.source ? `  [${e.kind ? `${e.kind}: ` : ''}${e.source}]` : ''}${e.set ? '  (set)' : ''}`,
      );
    if (left) {
      const from = [...new Set(b.entries.filter((e) => !read.has(e.name)).map((e) => e.name.split('.')[0]))];
      const named = from.length > 1 ? `${from.slice(0, -1).join(', ')} and ${from.at(-1)}` : from[0];
      console.log(
        `(${left} more rule${left === 1 ? '' : 's'} of ${named} that ${d.name} doesn't read: npx cad rules ${ref} --all lists every one. The checks read some of them, such as the printer's bed)`,
      );
    }
    return;
  }

  if (cmd === 'check') {
    say(`${title} ${version}${Object.keys(set).length ? ` (${suffix(set).slice(1)})` : ''}`);
    const raw = rawNumbers(d, b),
      printHow = {}; // (whether printcheck's findings were kept from an earlier check: said in --json's refs)
    // The files first: the object's JSON, the workspace's own rule sets it uses and its problems, against their schemas
    const own = (f) => path.relative(WS, f),
      schemaProblems = fileFindings(d, readJson(d.json)); // (the file as written: the build adds to the object it reads)
    const failed = report(
      [
        ...(schemaProblems.some((x) => x.code === 'schema')
          ? schemaProblems
          : [{ level: 'pass', text: 'files match their schemas', code: 'schema' }, ...schemaProblems]),
        ...(b.units || []).map((u) => ({
          level: 'warn',
          text: `units: ${u.message}`,
          code: 'units',
          refs: { file: own(d.json), path: u.path, variable: u.name },
        })),
        ...unruled(b.object, own(d.json)),
        ...rawFindings(raw),
        ...(b.object.role === 'reference'
          ? [
              {
                level: 'pass',
                text: `a reference (${(await import('@rulecad/printcheck')).bounds(b.triangles).size.map(fmt).join(' × ')} mm), not printed: no print checks`,
                code: 'print.reference',
              },
            ]
          : await printChecks(b, d, printHow)),
        ...(b.mechanism?.findings || []), // a lamina mechanism's own: it prints free, stops, holds, clears in every state
        ...(b.fixings || []), // what v.fixings drew: each hole and seat, what it was drawn to and the rule it rests on
        ...(b.seats || []), // what v.shapes' seat helpers drew (a shaft's bore, a bearing's pocket), as v.fixings's
        // each snap pin the design drew itself, held to the strain a named pin is (issue #752)
        ...(b.pins
          ? (await import('../lib/drawn-pins.mjs')).drawnPins(
              b.pins,
              (await import('../lib/fasten.mjs')).fixingsOf(d.project),
            )
          : []),
        ...(await analyses(b, d, tag)),
        // what rests on estimates, as an assembly's check says it (an object's check is where one looks first)
        ...[estimatesFinding([b], { ref: `${d.project}/${d.name}` })]
          .filter(Boolean)
          .map(({ short, ...x }) => ({ ...x, card: short })),
      ],
      {
        object: `${d.project}/${d.name}`,
        title,
        version,
        ...(Object.keys(set).length ? { set } : {}),
        orientation: b.object.orientation,
        parts: b.parts.map((p) => ({ name: p.name, role: p.role || 'part' })),
        ...(printHow.cached != null
          ? { refs: { print: printHow.cached ? 'print checks: cached' : 'print checks: sliced' } }
          : {}),
      },
    );
    if (b.object.orientation) say(`  orientation: ${b.object.orientation}`);
    if (b.parts.length > 1)
      say(`  parts: ${b.parts.map((p) => `${p.name}${p.role === 'support' ? ' (support)' : ''}`).join(', ')}`);
    process.exitCode = failed ? 1 : 0;
    return;
  }

  if (cmd === 'animate') {
    if (!b.mechanism)
      throw new Error(
        `${d.project}/${d.name} isn't a lamina mechanism: cad animate plays the sequence of one made with flexures.lamina()`,
      );
    const out = paths.preview(d.project, `${d.name}${tag}-sequence.svg`);
    writeOutput(
      out,
      (await import('../lib/animate.mjs')).sequenceSvg(b.mechanism, {
        title: `${title} ${version}: ${(b.mechanism.sequence || []).join(', ')}`,
      }),
    );
    // and the sequence as data (shapes, forces, energies, strains each frame), with a page that plays it
    const { playerData, playerHtml } = await import('../lib/player.mjs'),
      data = playerData(b.mechanism, { title, version, object: `${d.project}/${d.name}` });
    const json = paths.preview(d.project, `${d.name}${tag}-sequence.json`),
      html = paths.preview(d.project, `${d.name}${tag}-player.html`);
    writeOutput(json, JSON.stringify(data));
    writeOutput(html, playerHtml(data));
    console.log(out);
    console.log(json);
    return console.log(html);
  }

  if (cmd === 'preview') {
    const out = paths.preview(d.project, `${d.name}${tag}${opt('explode') ? '-exploded' : ''}.png`);
    const size = (await import('@rulecad/printcheck'))
      .bounds(b.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const parts =
      b.parts.length > 1
        ? ` · ${b.parts.map((p) => (p.role === 'support' ? `${p.label} (faint)` : p.label)).join(', ')}`
        : '';
    await preview(b.parts, {
      title: `${title} ${version}${opt('part') ? `: ${b.parts[0].label}` : ''}`,
      meta: [`${size} mm`, b.object.material].filter(Boolean).join(' · ') + parts,
      out,
      explode: !!opt('explode'),
    });
    return console.log(out);
  }

  if (cmd === 'export') {
    const asStl = !!opt('stl'),
      out = paths.exports(d.project, `${d.name}@${version}${tag}.${asStl ? 'stl' : '3mf'}`);
    const fil = filaments(d.project); // one object, a part per part, each in its filament
    const name = `${d.name}${d.variant ? ` ${d.variant}` : ''}`;
    writeOutput(
      out,
      asStl
        ? stlFile(
            b.parts.map((p) => p.triangles),
            { name: `${d.project}/${name} ${version}` },
          ) // (one mesh, where it is drawn: a slicer puts an STL on its bed itself)
        : await threemf(
            [
              {
                name,
                parts: b.parts.map((p) => ({ name: p.label, triangles: p.triangles, slot: slotOf(fil, p.filament) })),
              },
            ],
            { material: printMaterial(d.project, b.object.material), bed: printBed(d.project) },
          ),
    );
    const notes = asStl ? stlNotes(b.parts) : filamentNotes(b.parts, fil);
    if (opt('open')) openInSlicer(out);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          { object: `${d.project}/${d.name}`, version, file: path.relative(WS, out), findings: notes },
          null,
          2,
        ),
      ); // (one object: the file is in it, not a line after)
    report(notes);
    return console.log(out);
  }

  if (cmd === 'link') return await printLinks(await links(d, b, set));

  if (cmd === 'show') {
    const light = b.object.mirror && !opt('part') ? await build(d, set, { mirror: true }) : b; // the object's mirror settings
    const shown = pick(light, { forMirror: true }); // the design itself, not what holds it up while printing, nor fine detail
    // The rules card: the variables marked show, one line each
    const items = b.entries
      .filter((e) => e.show)
      .slice(0, 6)
      .map((e) => `${e.label || e.name} ${fmt(e.value)} ${e.unit || ''}${e.set ? ' (set)' : ''}`.trim());
    await (
      await target('show')
    )({
      title: `${title} ${version}`,
      ttl: opt('ttl') || '10m',
      mesh: { polygons: shown.polygons },
      card: { title: `${title} rules`, items },
    });
    return await printLinks(await links(d, b, set));
  }

  console.log(HELP);
  process.exitCode = 1;
}

// ---------- boards ----------
// A circuit board (engine pcb): its checks are the board's (design rules, the fab's limits, the matrix), its preview is
// drawn from above as well as in 3D, and its export is the fab's zip plus KiCad's files, not a print file.
// cad set <project>/<object> name=value … [--unit mm] [--rule "…"] [--label "…"] [--new]: change (or add) variables,
// keeping the file's layout; refused if the variables wouldn't resolve
async function editVariables(ref) {
  const pairs = positional().slice(2);
  if (!ref || !pairs.length || pairs.some((p) => !p.includes('=')))
    throw new Error(
      'usage: cad set <project>/<object> name=value [name=value …] [--unit mm] [--rule "why"] [--label "Label"] [--new]',
    );
  const extra = Object.fromEntries(
    ['unit', 'rule', 'label'].filter((k) => typeof opt(k) === 'string').map((k) => [k, opt(k)]),
  );
  if (pairs.length > 1 && (extra.rule || extra.label))
    throw new Error(
      `--${extra.rule ? 'rule' : 'label'} describes one variable: set ${pairs.map((p) => p.split('=')[0]).join(' and ')} one at a time`,
    );
  // each value read by its variable's kind: text stays as typed (a legend 007), a number where the variable is one
  const vars = readObject(locate(ref)).variables || {};
  const changes = Object.fromEntries(
    pairs.map((p) => {
      const i = p.indexOf('='),
        name = p.slice(0, i).trim();
      return [
        name,
        { value: valueFor(Object.hasOwn(vars, name) ? vars[name] : undefined, p.slice(i + 1).trim()), ...extra },
      ];
    }),
  );
  const r = await setVariables(ref, changes, { create: !!opt('new'), dryRun: !!opt('dry-run') });
  if (opt('json')) return console.log(JSON.stringify(r));
  console.log(`${r.dryRun ? `dry run, nothing written: would set` : 'set'} ${r.changed.join(', ')} in ${rel(r.file)}`);
}

// cad add item --object tray --set legend=007: each value read by the object's variable's kind, as cad set reads it
// (text stays as typed); an object that can't be read yet leaves the values as parseValue reads them
function itemSet(ref) {
  let vars = {};
  try {
    if (typeof opt('object') === 'string')
      vars = readObject(locateIn(ref.split('/')[0], String(opt('object')).split(/[:@]/)[0])).variables || {};
  } catch {
    // (no such object: cad add names it when it checks the item)
  }
  return Object.fromEntries(
    Object.entries(sets()).map(([k, v]) => [k, valueFor(Object.hasOwn(vars, k) ? vars[k] : undefined, v)]),
  );
}

// cad add fit|joint|item|loop|pose|fasten|join <project>/<assembly> --key value …: add to an assembly, keeping its layout
async function editAssembly(what, ref) {
  const list = (k) =>
    typeof opt(k) === 'string'
      ? opt(k)
          .split(',')
          .map((x) => parseValue(x.trim()))
      : undefined;
  const pick = (keys) =>
    Object.fromEntries(
      keys
        .map((k) => [k, typeof opt(k) === 'string' ? parseValue(opt(k)) : undefined])
        .filter(([, v]) => v !== undefined),
    );
  const text = (keys) =>
    Object.fromEntries(keys.filter((k) => typeof opt(k) === 'string').map((k) => [k, String(opt(k))]));
  // (an item's at is a point, 1,2,3, or an address on a beam: --at x1.top@50%)
  const at = () =>
    typeof opt('at') !== 'string'
      ? {}
      : /^[a-z][\w-]*\./i.test(opt('at'))
        ? { at: String(opt('at')) }
        : { at: list('at') };
  let entry;
  if (what === 'fit')
    entry = {
      ...text(['a', 'b']),
      ...pick(['min', 'max']),
      ...(list('poses') ? { poses: list('poses').map(String) } : {}),
      ...text(['note', 'label']),
    };
  else if (what === 'joint')
    entry = {
      ...text(['id', 'type', 'parent', 'child', 'label', 'follow']),
      ...pick(['min', 'max', 'value', 'ratio']),
    };
  else if (what === 'beam') {
    if (typeof opt('profile') !== 'string')
      throw new Error(
        'usage: cad add beam <project>/<assembly> --id x1 --profile 2020-misumi-hfs5 --from 0,0,0 --to 300,0,0 [--roll 90] [--length 300] [--material al6063-t5], or --length 300 --at 0,0,0 --rotate 0,90,0',
      );
    entry = {
      ...text(['id']),
      beam: { profile: String(opt('profile')), ...pick(['length']), ...text(['material']) },
      ...(list('from') ? { from: list('from') } : {}),
      ...(list('to') ? { to: list('to') } : {}),
      ...pick(['roll']),
      ...at(),
      ...(list('rotate') ? { rotate: list('rotate') } : {}),
    };
  } else if (what === 'item')
    entry = {
      ...text(['id', 'object', 'assembly', 'variant']),
      ...at(),
      ...(list('rotate') ? { rotate: list('rotate') } : {}),
      ...(typeof opt('set') === 'string' ? { set: itemSet(ref) } : {}),
    };
  else if (what === 'loop') entry = text(['a', 'b', 'label']);
  else if (what === 'fasten' && opt('from-fits')) {
    // a holes fit and a fit that fastens, put as one fasten
    const s = await buildAssembly(ref),
      { fastenFromFits } = await import('../lib/fasten.mjs');
    const r = fastenFromFitsEdit(ref, fastenFromFits(s), {
      screw: typeof opt('screw') === 'string' ? opt('screw') : undefined,
      dryRun: !!opt('dry-run'),
    });
    if (opt('json')) return console.log(JSON.stringify(r));
    if (r.dryRun) console.log('dry run, nothing written:');
    for (const x of r.added)
      console.log(
        `${r.dryRun ? 'would add' : 'added'} a fasten to ${rel(r.file)} in place of its holes fit and its fit that fastens: ${JSON.stringify(x)}`,
      );
    return console.log(`check its screws: cad check ${ref}`);
  } else if (what === 'fasten') {
    // --screw "M3 cap" --through bracket --into base --at bracket.h1,bracket.h2 | --holes bracket.body [--nut [hex] --washer --length 12 --torque 0.5 --note …]
    const names = (k) =>
      typeof opt(k) === 'string'
        ? opt(k)
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : undefined;
    entry = {
      ...text(['screw']),
      through: names('through') ?? [],
      ...text(['into']),
      ...(names('at') ? { at: names('at') } : {}),
      ...text(['holes']),
      ...(opt('nut') ? { nut: opt('nut') === true ? true : String(opt('nut')) } : {}),
      ...(opt('washer') ? { washer: true } : {}),
      ...pick(['length', 'torque']),
      ...text(['note']),
    };
  } else if (what === 'join') entry = text(['kind', 'a', 'b', 'fitting', 'screw', 'note']);
  else if (what === 'pose') {
    // its name by --name, or by id= as other entries take theirs (a joint is never called id)
    const all = positional().slice(3),
      ids = all.filter((p) => /^id=/.test(p)),
      pairs = all.filter((p) => !/^id=/.test(p));
    if (ids.length + (typeof opt('name') === 'string' ? 1 : 0) > 1)
      throw new Error(
        `give the pose's name once: --name open or id=open (got ${[typeof opt('name') === 'string' ? `--name ${opt('name')}` : null, ...ids].filter(Boolean).join(' and ')})`,
      );
    const poseName = typeof opt('name') === 'string' ? opt('name') : ids.length ? ids[0].slice('id='.length) : '';
    if (!poseName || !pairs.length)
      throw new Error(
        'usage: cad add pose <project>/<assembly> --name open hinge=90 [joint=value …] (or id=open for --name)',
      );
    entry = {
      name: poseName,
      values: Object.fromEntries(
        pairs.map((p) => {
          const [k, v] = p.split('=');
          return [k.trim(), v.includes(',') ? v.split(',').map(parseValue) : parseValue(v)];
        }),
      ),
    };
  } else if (what === 'load') entry = { ...text(['joint']), ...pick(['mass', 'torque']), ...at(), ...text(['note']) };
  else if (what === 'guide' || what === 'wire') entry = { ...text(['id', 'kind', 'note']) };
  else
    throw new Error(
      'usage: cad add fit|joint|item|beam|loop|pose|fasten|join|guide|load|wire <project>/<assembly> --key value … [field=value …]',
    );
  // field=value pairs, for any field (nested by dots: motor.model=nema17), over the options
  if (what !== 'pose')
    for (const [k, v] of pairsOf(positional().slice(3), 'cad add')) {
      const keys = k.split('.');
      let o = entry;
      for (const x of keys.slice(0, -1)) o = o[x] ??= {};
      o[keys.at(-1)] = v;
    }
  const r = addToAssembly(ref, what === 'beam' ? 'item' : what, entry, { dryRun: !!opt('dry-run') });
  edited(
    r,
    'add',
    { added: entry },
    `${opt('dry-run') ? 'would add' : 'added'} ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} to ${rel(r.file)} (${r.changes[0].path})`,
  );
}

// name=value pairs from the command line, each value as cad set takes it; refused by name where one has no =
function pairsOf(list, what) {
  const bad = list.find((p) => !p.includes('='));
  if (bad) throw new Error(`${what}: "${bad}" isn't field=value`);
  return list.map((p) => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim(), parseSetting(p.slice(i + 1))];
  });
}
const rel = (f) => path.relative(WS, f).split(path.sep).join('/');
const shownValue = (v) =>
  v === undefined
    ? 'nothing'
    : JSON.stringify(v).length > 70
      ? `${JSON.stringify(v).slice(0, 67)}...`
      : JSON.stringify(v);
// What an edit did, as words or as data (--json): its changes, then its checks
function edited(r, command, extra = {}, head = null) {
  if (opt('json'))
    return console.log(
      JSON.stringify(
        {
          command,
          file: rel(r.file),
          written: r.written,
          ...(r.dryRun ? { dryRun: true } : {}),
          ...(r.made ? { made: r.made.map(rel) } : {}),
          ...extra,
          changes: r.changes,
          findings: r.findings,
        },
        null,
        2,
      ),
    );
  const verb = { set: 'set', add: 'added', remove: 'removed', make: 'made' },
    would = r.dryRun ? 'would be ' : '';
  console.log(
    `${r.dryRun ? 'dry run, nothing written: ' : ''}${head ?? `${rel(r.file)}${r.dryRun || r.written ? '' : ' (no change)'}`}`,
  );
  if (!head)
    for (const c of r.changes)
      console.log(
        `  ${would}${verb[c.op]} ${c.path}${c.op === 'set' ? `: ${shownValue(c.before)} → ${shownValue(c.after)}` : c.op === 'add' ? `: ${shownValue(c.after)}` : c.because ? ` (it ${c.because})` : ''}`,
      );
  report(r.findings);
}

// cad new <project> [--title --description --material --printer], cad new <project>/<assembly> --assembly [--frame ...]
async function newCommand(ref) {
  const dryRun = !!opt('dry-run'),
    str = (k) => (typeof opt(k) === 'string' ? opt(k) : undefined);
  if (!ref)
    throw new Error('usage: cad new <project>/<object>, cad new <project>, or cad new <project>/<assembly> --assembly');
  if (!ref.includes('/'))
    return edited(
      newProject(ref, {
        title: str('title'),
        description: str('description'),
        material: str('material'),
        printer: str('printer'),
        dryRun,
      }),
      'new',
    );
  let frame;
  // the frame's options go with --frame, and a join's fitting and screw with --join: none is dropped unsaid
  const FRAME_OPTS = ['inside', 'outside', 'profile', 'join', 'fitting', 'screw', 'estimate', 'feet', 'caps'],
    loose = FRAME_OPTS.filter((k) => opt(k) !== undefined);
  if (!opt('frame') && loose.length)
    throw new Error(
      `--${loose.join(', --')} ${loose.length === 1 ? 'is a frame option' : 'are frame options'}: give --frame box|portal|table|gantry|shelf with ${loose.length === 1 ? 'it' : 'them'}, or set the fields after with cad set ${ref} frame.<field>=…`,
    );
  const how = ['fitting', 'screw', 'estimate'].filter((k) => opt(k) !== undefined);
  if (opt('frame') && !str('join') && how.length)
    throw new Error(
      `--${how.join(' and --')} ${how.length > 1 ? 'say' : 'says'} how the join is made: give the join's kind with ${how.length > 1 ? 'them' : 'it'}, as --join blind`,
    );
  if (opt('frame')) {
    // a size is numbers in mm, one for each of the frame's sides, as 300,300,350
    const nums = (k) => {
      if (opt(k) === undefined) return undefined;
      const v = str(k)
        ?.split(',')
        .map((x) => parseValue(x.trim()));
      if (!v?.length || !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
        throw new Error(
          `--${k} is numbers in mm, the frame's width, depth and height, as --${k} 300,300,350 (a portal's width and height, as 500,400) (got ${JSON.stringify(opt(k))})`,
        );
      return v;
    };
    const join =
      str('join') && how.length
        ? {
            kind: str('join'),
            ...(str('fitting') ? { fitting: str('fitting') } : {}),
            ...(str('screw') ? { screw: str('screw') } : {}),
            ...(opt('estimate') ? { estimate: true } : {}),
          }
        : str('join');
    frame = Object.fromEntries(
      Object.entries({
        kind: str('frame'),
        inside: nums('inside'),
        outside: nums('outside'),
        profile: str('profile'),
        join,
        feet: str('feet'),
        caps: str('caps') != null ? parseSetting(str('caps')) : undefined,
      }).filter(([, v]) => v !== undefined),
    );
    if (opt('frame') === true || !frame.profile || (!frame.inside && !frame.outside))
      throw new Error(
        'usage: cad new <project>/<assembly> --assembly --frame box|portal|table|gantry|shelf --inside 300,300,350 (or --outside) --profile <set> [--join blind] [--feet levelling]',
      );
  }
  edited(
    newAssembly(ref, {
      title: str('title'),
      kind: str('kind'),
      description: str('description'),
      frame,
      fields: Object.fromEntries(pairsOf(positional().slice(2), 'cad new')),
      project: { material: str('material'), printer: str('printer') },
      dryRun,
    }),
    'new',
  );
}

// cad set <project>/<assembly> <address>=<value> …
function editFields(ref) {
  const pairs = pairsOf(positional().slice(2), 'cad set');
  if (!pairs.length)
    throw new Error(
      `usage: cad set ${ref} <address>=<value> … (x1.at=[0,0,20], joins.0.kind=bracket, frame.join.fitting=printed)`,
    );
  edited(setInAssembly(ref, Object.fromEntries(pairs), { dryRun: !!opt('dry-run') }), 'set');
}
// cad set <project> field=value …
function editProject(project) {
  const pairs = pairsOf(positional().slice(2), 'cad set');
  if (!pairs.length) throw new Error(`usage: cad set ${project} material=PETG printer=x1c title="…"`);
  edited(setProject(project, Object.fromEntries(pairs), { dryRun: !!opt('dry-run') }), 'set');
}
// Whether <project>/<object> names an object of the workspace (its .json and .js), as locate finds it
const objectThere = (ref) => {
  try {
    return !!locate(ref);
  } catch {
    return false;
  }
};
// cad remove <project>/<assembly> <address> [--with-refs], cad remove <project>/<object> <variable>, cad move <project>/<assembly> <id> --at | --to [--rotate]
async function removeOrMove(cmd, ref, what) {
  // a variable of an object: cad remove <project>/<object> <variable>
  if (cmd === 'remove' && what && ref?.includes('/') && !isAssembly(ref) && objectThere(ref))
    return edited(await removeVariable(ref, what, { dryRun: !!opt('dry-run') }), 'remove');
  if (!what || !isAssembly(ref))
    throw new Error(
      `usage: cad ${cmd} ${USAGE[cmd]}${ref && !isAssembly(ref) ? ` (there is no ${cmd === 'remove' ? 'assembly or object' : 'assembly'} ${ref})` : ''}`,
    );
  if (cmd === 'remove')
    return edited(removeFromAssembly(ref, what, { withRefs: !!opt('with-refs'), dryRun: !!opt('dry-run') }), 'remove');
  const list = (k) =>
    typeof opt(k) === 'string'
      ? opt(k)
          .split(',')
          .map((x) => parseValue(x.trim()))
      : undefined;
  const at = typeof opt('at') !== 'string' ? undefined : opt('at').includes(',') ? list('at') : parseValue(opt('at'));
  edited(
    moveInAssembly(ref, what, {
      at,
      to: typeof opt('to') === 'string' ? opt('to') : undefined,
      rotate: list('rotate'),
      dryRun: !!opt('dry-run'),
    }),
    'move',
  );
}

// cad why <project>/<object>.<name>: the value, and what it reads, down to the rules (estimates marked)
async function explainValue(ref) {
  const m = /^([^/]+\/[^.]+)\.(.+)$/.exec(ref || '');
  if (!m)
    throw new Error(
      'usage: cad why <project>/<object>.<variable> (or .<set>.<rule>), e.g. cad why keyboard/case.depth',
    );
  const tree = await why(m[1], m[2], { depth: Number(opt('depth')) || 12 });
  if (opt('json')) return console.log(JSON.stringify(tree, null, 2));
  const line = (n, pad) => {
    const about = n.kind ? `  [${n.kind === 'estimate' ? 'ESTIMATE' : n.kind}${n.source ? `: ${n.source}` : ''}]` : '';
    const where = n.via ? `  (${n.object})` : '';
    console.log(
      `${pad}${n.name} = ${fmt(n.value)}${n.unit ? ` ${n.unit}` : ''}${n.expr ? `  = ${n.expr}` : ''}${where}${n.seen ? '  (above)' : ''}${about}`,
    );
    if (!n.seen && n.rule && !pad) console.log(`  ${n.rule}`);
    if (n.problem) {
      // the result a problem variable picks, and what it is made from
      const q = n.problem,
        vals = Object.entries(q.variables);
      console.log(
        `${pad}  optimised from ${q.file}: ${q.title}, ${q.material}${
          q.set
            ? `, with ${Object.entries(q.set)
                .map(([k, v]) => `${k} = ${v}`)
                .join(', ')}`
            : ''
        }`,
      );
      console.log(`${pad}  rule sets: ${q.uses.join(', ')}`);
      if (vals.length)
        console.log(
          `${pad}  its values: ${vals.map(([k, v]) => `${k} = ${typeof v === 'number' ? fmt(v) : v}`).join(', ')}`,
        );
      if (q.parts.length) console.log(`${pad}  parts read: ${q.parts.join(', ')}`);
      if (q.assembly) {
        const A = q.assembly,
          bits = [
            ...(A.joints.length
              ? [`joints read: ${A.joints.map((j) => `${j.joint} at (${j.at.map(fmt).join(', ')})`).join(', ')}`]
              : []),
            ...(A.sweeps.length
              ? [
                  `swept: ${A.sweeps.map((w) => `${w.sweep} through ${w.through}, ${fmt(w.from)} to ${fmt(w.to)} in ${w.steps} steps`).join(', ')}`,
                ]
              : []),
          ];
        console.log(
          `${pad}  in the assembly ${A.name}, item ${A.item}${A.pose ? `, pose ${A.pose}` : ''}${bits.length ? `: ${bits.join('; ')}` : ''}`,
        );
      }
      if (q.anchors.length)
        console.log(
          `${pad}  anchors read: ${q.anchors.map((a) => `${a.anchor} at (${a.at.map(fmt).join(', ')})`).join(', ')}`,
        );
      console.log(`${pad}  filter ${fmt(q.filter.value)} mm: ${q.filter.from}`);
      console.log(
        `${pad}  ${q.made ? `kept in ${q.densities}` : `not made yet (cad optimise ${n.object.split('/')[0]}/${q.problem}); it will be kept in ${q.densities}`}: made again only when one of these, or the solver, changes`,
      );
    }
    for (const c of n.reads || []) line(c, `${pad}  `);
  };
  line(tree, '');
}

async function board(cmd, d, b, { title, version, tag }) {
  const pcb = await pcbEngine(),
    name = `${d.name}@${version}${tag}`;
  if (cmd === 'check') {
    say(`${title} ${version}`);
    const raw = rawNumbers(d, b);
    // The files first: the object's JSON, the workspace's own rule sets it uses and its problems, against their schemas
    const own = (f) => path.relative(WS, f),
      schemaProblems = fileFindings(d, readJson(d.json)); // (the file as written: the build adds to the object it reads)
    const failed = report(
      [
        ...(schemaProblems.some((x) => x.code === 'schema')
          ? schemaProblems
          : [{ level: 'pass', text: 'files match their schemas', code: 'schema' }, ...schemaProblems]),
        ...(b.units || []).map((u) => ({
          level: 'warn',
          text: `units: ${u.message}`,
          code: 'units',
          refs: { file: own(d.json), path: u.path, variable: u.name },
        })),
        ...rawFindings(raw),
        ...(await boardChecks(b, d)),
      ],
      { object: `${d.project}/${d.name}`, title, version },
    );
    if (b.object.orientation) say(`  ${b.object.orientation}`);
    process.exitCode = failed ? 1 : 0;
    return;
  }
  if (cmd === 'preview') {
    // (@rulecad/pcb writes each picture itself: made outside the workspace, then put in place, never through a link)
    const top = await madeElsewhere(paths.preview(d.project, `${d.name}${tag}-pcb.png`), (f) => pcb.png(b.circuit, f));
    const sch = await madeElsewhere(paths.preview(d.project, `${d.name}${tag}-schematic.png`), (f) =>
      pcb.schematicPng(b.circuit, f),
    );
    const size = (await import('@rulecad/printcheck'))
      .bounds(b.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const out = paths.preview(d.project, `${d.name}${tag}.png`);
    await preview(b.parts, { title: `${title} ${version}`, meta: `${size} mm · a circuit board`, out, explode: false });
    return console.log(`${top}\n${sch}\n${out}`);
  }
  // export: exports/<project>/<name>-fab.zip (Gerbers, drills, BOM, placement: upload it to JLCPCB as it is), KiCad's
  // board and schematic beside it, and the matrix for firmware
  const dir = paths.exports(d.project),
    { zip: zipOf } = await import('@rulecad/model-link');
  const fab = await pcb.fabFiles(b.circuit, d.name, { source: b.source }),
    zip = path.join(dir, `${name}-fab.zip`);
  writeOutput(zip, await zipOf(Object.entries(fab)));
  const written = [zip];
  for (const [f, t] of Object.entries(await pcb.kicadFiles(b.circuit, name, { source: b.source }))) {
    writeOutput(path.join(dir, f), t);
    written.push(path.join(dir, f));
  }
  if (b.matrix) {
    const f = path.join(dir, `${name}-matrix.json`);
    writeOutput(f, JSON.stringify(b.matrix, null, 2) + '\n');
    written.push(f);
  }
  const done = [
    {
      level: 'pass',
      text: `fab zip: ${Object.keys(fab).length} files (${Object.keys(fab).filter((f) => !/\.(csv|DRL)$/.test(f)).length} Gerber layers, 2 drill files, BOM, placement)`,
    },
  ];
  if (opt('json'))
    return console.log(
      JSON.stringify(
        { object: `${d.project}/${d.name}`, version, files: written.map((f) => path.relative(WS, f)), findings: done },
        null,
        2,
      ),
    );
  report(done);
  for (const f of written) console.log(f);
}

// ---------- assemblies ----------
async function assembly(cmd, ref) {
  const pose = typeof opt('pose') === 'string' ? opt('pose') : undefined;
  // A check reads the file against its schema first, and each id in it once: a mistake that would stop the build
  // (stopsBuild: anything but a key the schema does not list) is said as the findings that name its file and field,
  // before the build would fail on it (issue #523; any other command is refused by the build). A key the schema does
  // not list fails beside the other findings, as it always has.
  if (cmd === 'check') {
    const file = path.relative(WS, assemblyPath(ref)),
      json = readJson(assemblyPath(ref)),
      bad = [...schemaFindings(json, 'assembly', file), ...duplicateIds(json, file)].filter(stopsBuild);
    if (bad.length) {
      say(`${json && typeof json.title === 'string' ? json.title : ref}`);
      report(bad, { assembly: ref, kind: json?.kind || 'fit' });
      process.exitCode = 1;
      return;
    }
  }
  // --set item.variable=value: that item built at the value (an unknown item or variable is refused by name)
  const set = sets(),
    overrides = assemblyOverrides(ref, set),
    setTag = suffix(set); // (in file names, as an object's)
  const s = await buildAssembly(ref, [], overrides, { pose, progress: showProgress }),
    a = s.a,
    title = `${a.title || s.name}${pose ? ` (${pose})` : ''}${setTag ? ` (${setTag.slice(1)})` : ''}`;
  const versions = [...new Map(s.objects.map((o) => [o.objName, `${o.objName} ${o.version}`])).values()].join(', ');
  const rules = (ns) => Object.fromEntries(Object.keys(loadRuleSet(ns).rules).map((k) => [k, s.num(`${ns}.${k}`)]));
  const printed = s.parts.filter((p) => p.role !== 'reference');

  if (cmd === 'check') {
    say(`${title} (${a.kind || 'fit'}: ${versions})`);
    // Each pose (or the one asked for): what's the same in every pose is said once, the rest under the pose's name
    const findings = assemblyFindings(s, a, pose);
    if (opt('sweep'))
      findings.push(
        ...sweep(s, {
          joint: typeof opt('sweep') === 'string' ? opt('sweep') : undefined,
          steps: sweepSteps(),
          progress: showProgress,
        }),
      );
    if (a.kind === 'plate')
      findings.push(
        ...check(
          printed.flatMap((p) => p.triangles),
          rules(printerOf(s.project)),
          { parts: printed },
        ),
      );
    process.exitCode = report(findings, { assembly: ref, title, kind: a.kind || 'fit', ...(pose ? { pose } : {}) })
      ? 1
      : 0;
    return;
  }
  if (cmd === 'animate') {
    if (!s.gait) {
      // a motor turning what it drives: the gears cut across their shafts, the load's part turning with them
      const { driveSvg } = await import('../lib/drive.mjs'),
        out = paths.preview(s.project, `${s.name}${setTag}-drive.svg`);
      writeOutput(out, driveSvg(s, { title, ...(opt('turns') ? { turns: Number(opt('turns')) } : {}) }));
      return console.log(out);
    }
    const { gaitSvg, gaitData } = await import('../lib/animate.mjs'),
      { framesOf } = await import('../lib/gait.mjs'),
      r = framesOf(s);
    if (!r.frames.length)
      throw new Error(`${ref}'s gait has nothing to play: ${r.findings.map((x) => x.text).join('; ')}`);
    const svg = paths.preview(s.project, `${s.name}${setTag}-gait.svg`),
      json = paths.preview(s.project, `${s.name}${setTag}-gait.json`);
    writeOutput(
      svg,
      gaitSvg(s, r, { title: `${title}: ${typeof a.gait.pattern === 'string' ? a.gait.pattern : 'a gait'}` }),
    );
    writeOutput(json, JSON.stringify(gaitData(s, r)));
    console.log(svg);
    return console.log(json);
  }
  if (cmd === 'preview') {
    const check = !!opt('check'); // the check view: each motor's torque labelled at its joints, never on the rest view
    const out = paths.preview(
      s.project,
      `${s.name}${pose ? `-${pose}` : ''}${setTag}${opt('explode') ? '-exploded' : ''}${check ? '-check' : ''}.png`,
    );
    let marks = null;
    if (check) {
      if (!s.motion?.drives?.length)
        throw new Error(`${ref} has no motor: cad preview --check labels the torque a motor sends through its joints`);
      marks = (await import('../lib/motorsvg.mjs')).workMarks(s);
    }
    const size = (await import('@rulecad/printcheck'))
      .bounds(s.triangles)
      .size.map((n) => fmt(n))
      .join(' × ');
    const built = s.a.show === 'built'; // (show: built: references drawn solid, as the thing built)
    const faint = [
      ...new Set(
        s.parts
          .filter((p) => p.role !== 'part' && !(built && p.role === 'reference'))
          .map((p) => `${p.object || p.item}${p.role === 'support' ? ' supports' : ''}`),
      ),
    ]; // each kind once
    await preview([...s.parts, ...wireTubesOf(s)], {
      title: check ? `${title}: the motor at work` : title,
      meta: `${size} mm · ${versions}${faint.length ? ` · faint: ${faint.join(', ')}` : ''}`,
      out,
      explode: !!opt('explode'),
      marks,
      built,
    });
    // each motor at work beside it: its curve with the working point, and the torque through its train (said before
    // the picture, which stays the last line, for whatever reads it)
    if (s.motion?.drives?.length && !pose && !opt('explode') && !check) {
      const { motorWork, workCurve, trainSvg } = await import('../lib/motorsvg.mjs');
      for (const w of motorWork(s)) {
        for (const [kind, svg] of [
          ['curve', workCurve(w)],
          ['train', trainSvg(w)],
        ]) {
          const file = paths.preview(s.project, `${s.name}-${w.id}-${kind}.svg`);
          writeOutput(file, svg);
          console.log(file);
        }
      }
    }
    return console.log(out);
  }
  if (cmd === 'export') {
    if (a.kind !== 'plate')
      throw new Error(
        `${ref} is a fit assembly, for checking: export its objects, or make a plate (kind: plate) to print them together`,
      );
    const asStl = !!opt('stl'),
      out = paths.exports(s.project, `${s.name}${setTag}.${asStl ? 'stl' : '3mf'}`);
    // One object per printed thing (a keycap with its legend and supports), a part per part, each in its filament;
    // kept where the plate lays them out, the plate centred on the bed
    const fil = filaments(s.project),
      things = new Map();
    for (const p of printed) {
      if (!things.has(p.leaf)) things.set(p.leaf, []);
      things.get(p.leaf).push({ name: p.label, triangles: p.triangles, slot: slotOf(fil, p.filament) });
    }
    writeOutput(
      out,
      asStl
        ? stlFile(
            printed.map((p) => p.triangles),
            { name: `${s.project}/${s.name}` },
          )
        : await threemf(
            [...things].map(([name, parts]) => ({ name, parts })),
            { material: printMaterial(s.project, s.a.packed?.material), bed: printBed(s.project), title },
          ),
    );
    report(asStl ? stlNotes(printed) : filamentNotes(printed, fil));
    if (opt('open')) openInSlicer(out);
    return console.log(out);
  }
  const link = async () => {
    const model = await assemblyModel(s, {
      title,
      versions,
      filaments: filaments(s.project),
      noRules: !!opt('no-rules'),
      steps: opt('no-steps') ? false : opt('steps'),
    });
    // built with --set: the link says so, as an object's does (a.width=80,b.depth=20), and its downloads are named with it
    if (Object.keys(set).length)
      model.set = Object.entries(set)
        .map(([k, v]) => `${k}=${v}`)
        .join(',')
        .replace(/[^\w.=+,-]/g, '_');
    if (model.steps)
      say(
        `carries the drawing ${model.steps.name ?? '(unnamed)'} (${model.steps.b.length} blocks; --no-steps to leave it out)`,
      );
    const url = await linkTo(model, { target: linkTarget(), shortenable: hasTarget('shorten') });
    return {
      view: url,
      stl: `${url}&get=stl`,
      '3mf': `${url}&get=3mf`,
      src: model.src,
      size: url.length,
      title,
      version: '',
    };
  };
  if (cmd === 'link') return await printLinks(await link());
  if (cmd === 'show') {
    // Each shape once, placed for every copy: nine keys cost one keycap in the mirror's link. Built with each object's
    // mirror settings (fewer segments), so the display gets a lighter mesh; checks and links use the real one
    const m = await buildAssembly(ref, [], overrides, { mirror: true, pose });
    const placed = shapes(m.parts.filter((p) => p.role !== 'support' && p.mirror !== false));
    // The card: what the checks found, one short line each
    const items = checkAssembly(s)
      .filter((x) => x.card)
      .slice(0, 6)
      .map((x) => x.card);
    await (
      await target('show')
    )({
      title,
      ttl: opt('ttl') || '10m',
      mesh: { shapes: placed.shapes.map((x) => x.polygons), place: placed.place },
      card: { title: a.kind === 'plate' ? `${title}: ${versions}` : `${title}: checks`, items },
    });
    return await printLinks(await link());
  }
  throw new Error(`cad ${cmd} doesn't work on an assembly (check, preview, export, show, link do)`);
}

// The names a design reads (cad rules): its own variables, the rules their values rest on, the ones its code read
// (v.x1c.line) and the ones a hole or seat it drew rests on (v.fixings's pilot on x1c.pilot_m3), and the rules those
// rest on in turn (x1c.wall_min = line * 2). Not the rules a check reads on its own, such as the printer's bed: those
// are the printer's, whatever the design
function readByDesign(b) {
  const own = new Set(Object.keys(b.object.variables || {})),
    drawn = [...(b.fixings || []), ...(b.seats || [])].map((f) => f.refs?.rule).filter(Boolean),
    read = new Set(),
    next = [...b.entries.filter((e) => own.has(e.name) || e.used).map((e) => e.name), ...drawn];
  while (next.length) {
    const n = next.pop();
    if (read.has(n)) continue;
    read.add(n);
    next.push(...(b.deps?.[n] || []));
  }
  return read;
}

// The model as a link: full print precision (triangles), the rules card, and exactly which version it is.
async function links(d, b, set) {
  const s = d.tag ? { kind: null } : await since(d),
    fil = filaments(d.project);
  const version = d.version || b.object.version || '0.0.0';
  const src = `${d.project}/${d.name}${d.variant ? `:${d.variant}` : ''}@${version}${s.kind && s.kind !== 'first' ? '+changes' : s.kind === 'first' ? '+unreleased' : ''}`;
  const model = await objectModel(b, {
    title: `${b.object.title || b.object.name}${d.variant ? ` (${d.variant})` : ''}`,
    version,
    src,
    set: Object.keys(set).length
      ? suffix(set)
          .slice(1)
          .replace(/-(?=\w+=)/g, ',')
      : null,
    filaments: fil,
    noRules: !!opt('no-rules'),
  });
  const url = await linkTo(model, { target: linkTarget(), shortenable: hasTarget('shorten') });
  return {
    view: url,
    stl: `${url}&get=stl`,
    '3mf': `${url}&get=3mf`,
    src,
    size: url.length,
    title: model.title,
    version,
  };
}

// Where a link's data goes: a short link's Gist when one will be made (printLinks), else the link itself, which encode()
// holds to what a browser can open
const shortened = () => hasTarget('shorten') && ((opt('md') && !opt('long')) || opt('short'));
const linkTarget = () => (shortened() ? 'gist' : 'address');

// Short links: the model's data stored by the shorten target (a secret Gist), and a link that carries only its ID. The
// same model reuses its ID (.cache/links.json, by the data's hash). Without a shorten target, links stay long.
async function shorten(l) {
  if (!hasTarget('shorten')) return l;
  const token = l.view.split('#m=')[1],
    hash = (await import('node:crypto')).createHash('sha256').update(token).digest('hex').slice(0, 16);
  const file = paths.cache('links.json'),
    kept = readCacheJson(file),
    cache = kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
  if (!cache[hash]) {
    cache[hash] = await (await target('shorten'))(token, { desc: `model: ${l.src}` });
    writeCacheFile(file, JSON.stringify(cache, null, 2));
  }
  const url = `${VIEW}#s=${cache[hash]}`;
  return { ...l, view: url, stl: `${url}&get=stl`, '3mf': `${url}&get=3mf`, short: true };
}

// --md: one line of labelled Markdown links, the form agents paste into chat (CLAUDE.md, "Replies with links").
// Short (a Gist) unless --long; plain output is long (nothing uploaded) unless --short.
const TOO_LONG = 8000; // characters: past this, chat apps and email cut a link short or refuse it
async function printLinks(l) {
  if (shortened()) l = await shorten(l);
  // (on stderr, so that --md still prints one line to paste)
  if (viewNote()) console.error(viewNote());
  if (!l.short && l.view.length > TOO_LONG)
    console.error(
      `this link is ${(l.view.length / 1024).toFixed(0)} KB, too long for chat or email. ${
        hasTarget('shorten')
          ? 'Leave out --long for a short one.'
          : 'For short links, add "shorten": "gist" to "targets" in cad.config.json: each model you share is then stored in a secret GitHub Gist (needs the gh command, signed in).'
      }`,
    );
  // One link: the page picks which parts go in a download (all of them, one key, only the case)
  if (opt('md'))
    return console.log(
      `**${[l.title, l.version].filter(Boolean).join(' ')}**${l.src.includes('+') ? ' (not a release)' : ''}: [View and download](${l.view})`,
    );
  console.log(
    `${l.src}, ${l.short ? 'short links (data in a secret Gist)' : `${(l.size / 1024).toFixed(1)} KB links`}${l.src.includes('+') ? ' (not a release: the link shows it)' : ''}`,
  );
  // A long link is the whole model: printed only when asked for (--long), else written to a file (a link of a
  // keyboard is megabytes: in a terminal or an agent's context it's only noise)
  if (!l.short && !opt('long')) {
    const f = paths.cache('links', `${l.src.replace(/[^\w@.+-]+/g, '-')}.txt`);
    // (where .cache/links can't be written, a link in a cloned workspace's .cache, the links are printed instead)
    // (for the user to open: written as it is, never read back by cad)
    if (writeCacheFile(f, `view  ${l.view}\nstl   ${l.stl}\n3mf   ${l['3mf']}\n`, { signed: false }))
      return console.log(
        `  links in ${path.relative(WS, f)} (--md: one ${hasTarget('shorten') ? 'short ' : ''}link for chat; --long: print them)`,
      );
  }
  console.log(`  view  ${l.view}`);
  console.log(`  stl   ${l.stl}`);
  console.log(`  3mf   ${l['3mf']}`);
}

// ---------- versions ----------
const KINDS = ['patch', 'minor', 'major'];
const today = () => new Date().toISOString().slice(0, 10);

// Unreleased changes: compare with the last release. -> { last, kind, reasons } (kind null: nothing changed)
// A design that reads other objects is resolved with their numbers (each side with the objects it named then: a
// release with them as its tag holds them). And the files it read besides its own (`reads`, as the release recorded
// them: its helpers, and the rule sets v.fixings and v.frames read) are compared file by file, the design now with
// the same files as the release, so an edited helper or thread set counts as a change.
const snap = async (d, reads) =>
  snapshot(d, (await objectSets(d, readObject(d))).sets, reads ? readTexts(d, reads) : null);
async function since(d) {
  const last = tags(d.project, d.name).at(-1);
  if (!last) return { last: null, kind: 'first', reasons: [] };
  const was = materialise(d, last.version);
  return { last, ...compare(await snap(was, was.reads), await snap(d, was.reads)) };
}

// Only the design's own files (and its project's changelog and print log) may have uncommitted changes.
// A release commits only its own files, so other work in progress can stay as it is (another object, an assembly, the
// docs). What it can't release past is uncommitted shared code (lib/, bin/) or a rule or layout it uses: those would
// be in the build but not in the release.
// git names the files from the repository's root, which may be above the workspace (a workspace in a folder of a larger
// repository): only the workspace's own files are asked for (-- .), and named from the workspace.
function onlyChanged(allowed) {
  let porcelain, prefix;
  try {
    // (--ignore-submodules=dirty: a submodule's own git, with its own settings, is not asked what changed in it; a
    // submodule moved to another commit still counts)
    porcelain = git('status', '--porcelain', '--untracked-files=all', '--ignore-submodules=dirty', '--', '.');
    prefix = git('rev-parse', '--show-prefix');
  } catch (e) {
    if (/not a git repository/.test(e.stderr || e.message)) return; // (a dry run outside git: a release is refused first)
    throw e;
  }
  const dirty = porcelain
    .split('\n')
    .filter(Boolean)
    .map((l) => l.slice(3).replace(/^"|"$/g, ''))
    .map((f) => (f.startsWith(prefix) ? f.slice(prefix.length) : f));
  const shared = dirty.filter((f) => !allowed.includes(f) && /^(lib|bin)\//.test(f));
  if (shared.length)
    throw new Error(`commit shared code first (the release would build with it): ${shared.join(', ')}`);
}

// A release is a git commit and a tag, so before anything is written: git is there, the workspace is in a repository,
// and git has a name and email address to put on the commit. Each missing one is said in plain words, with what to run.
function releasable() {
  try {
    git('rev-parse', '--is-inside-work-tree');
  } catch (e) {
    if (e.code === 'ENOENT')
      throw new Error(
        'not released: a release is kept in git (a commit and a tag), and git is not installed on this computer. Install it (https://git-scm.com), then release again',
      );
    throw new Error(
      `not released: a release is kept in git (a commit and a tag), and ${WS} is not a git repository yet. Make it one and commit your designs (git init, then git add -A and git commit -m "My designs"), then release again`,
    );
  }
  try {
    git('var', 'GIT_AUTHOR_IDENT');
    git('var', 'GIT_COMMITTER_IDENT');
  } catch {
    throw new Error(
      'not released: git has no name and email address to put on the release. Run git config user.name "Your Name" and git config user.email "you@example.com" (add --global to use them in every repository), then release again',
    );
  }
}

// What git said when it refused, without its hints: the hook's own words, or git's reason
const gitSaid = (e) =>
  String(e.stderr || e.stdout || e.message)
    .split('\n')
    .map((l) => l.trim().replace(/^(fatal|error): /, ''))
    .filter((l) => l && !/^hint:/.test(l) && !/^Command failed/.test(l))
    .join('; ')
    .replace(/\.$/, '') || 'no reason given';

// The files a release is about to change, as they are now (null: not there yet), to put back if git refuses it
const keep = (list) => new Map(list.map((f) => [f, fs.existsSync(f) ? readOwnText(f) : null]));

// Commit the release's files and tag the commit. If git refuses either (a hook that fails, a tag that can't be
// signed), everything is put back as it was before the release: the commit (if it was made), what was staged, and the
// files in kept (its version and changelog), so that the release can simply be run again.
function commitAndTag(paths, subject, tag, message, kept) {
  const head = (() => {
    try {
      return git('rev-parse', '--verify', '-q', 'HEAD');
    } catch {
      return null; // (a repository with no commit yet)
    }
  })();
  let index = null;
  try {
    index = git('write-tree'); // what is staged now, to stage again
  } catch {
    // (an index git can't write as a tree: the release's files are unstaged instead)
  }
  let step = 'commit';
  try {
    gitAsByHand('add', '--', ...paths);
    gitAsByHand(
      'commit',
      '-q',
      '-m',
      subject,
      ...(opt('trailer') ? ['--trailer', opt('trailer')] : []),
      '--',
      ...paths,
    ); // only these, whatever else is staged
    step = 'tag';
    gitAsByHand('tag', '-a', tag, '-m', message);
  } catch (e) {
    let undone = true;
    try {
      if (step === 'tag') head ? git('reset', '-q', '--soft', head) : git('update-ref', '-d', 'HEAD');
      if (index) git('read-tree', index);
      else if (head) git('reset', '-q', '--', ...paths);
      else git('rm', '-q', '--cached', '--ignore-unmatch', '--', ...paths);
    } catch {
      undone = false;
    }
    for (const [f, text] of kept) text == null ? removeDesign(f) : writeDesign(f, text); // (never through a link)
    throw new Error(
      `not released: git refused the release's ${step} (${gitSaid(e)}). ${
        undone
          ? 'Your files are as they were before the release'
          : `Your files are as they were before the release, but git's own record may not be: see git status${step === 'tag' ? ' and git log' : ''}`
      }. Put that right, then release again`,
    );
  }
  if (opt('push'))
    try {
      gitAsByHand('push', '-q', 'origin', 'HEAD');
      gitAsByHand('push', '-q', 'origin', tag);
    } catch (e) {
      throw new Error(
        `released and tagged ${tag} here, but not pushed: git said ${gitSaid(e)}. Push it when you can: git push --follow-tags`,
      );
    }
}

// Add a release's entry at the top of its project's changelog. An entry for the same name and version that was never
// committed (left by a release that went wrong part way) is replaced, never repeated. One that was committed is a real
// release and stays: an object named as its project (lamp/lamp) has entries headed as the project's own (lamp 0.1.0).
function changelog(dir, heading, message, reasons) {
  const f = path.join(dir, 'CHANGELOG.md');
  const same = `## ${heading.slice(0, heading.indexOf(' ('))} (`,
    logFile = path.relative(WS, f).split(path.sep).join('/');
  const entries = (text) => text.replace(/^# .*\n+/, '').split(/^(?=## )/m);
  const committed = new Map(); // heading -> how many committed entries have it
  try {
    for (const e of entries(git('show', `HEAD:./${logFile}`)))
      if (e.startsWith(same)) committed.set(e.split('\n')[0], (committed.get(e.split('\n')[0]) || 0) + 1);
  } catch {
    // (no commit yet, or the changelog was never committed: every entry for this release is a leftover)
  }
  const old = fs.existsSync(insideWorkspace(f))
    ? entries(readOwnText(f))
        .filter((e) => {
          if (!e.startsWith(same)) return true;
          const h = e.split('\n')[0],
            n = committed.get(h) || 0;
          committed.set(h, n - 1);
          return n > 0;
        })
        .join('')
    : '';
  const entry = `## ${heading}\n\n${message}\n${reasons.length ? `\n${reasons.map((r) => `- ${r.text} (${r.kind})`).join('\n')}\n` : ''}`;
  writeDesign(f, `# ${path.basename(dir)} changelog\n\n${entry}\n${old}`); // (whole, never through a link: own-files.mjs)
  return logFile; // (git's terms: forward slashes)
}

// An object's print checks: printcheck's (kept by the build and the printer, lib/print-cache.mjs: `how.cached` says
// whether they were), and for parts printed in place, theirs (lib/inplace.mjs, run every time)
async function printChecks(b, d, how = {}) {
  const pr = printer(b, d),
    { findings: printed, cached: kept } = printFindings(b, pr);
  how.cached = kept;
  return b.object.printInPlace
    ? [...printed, ...(await (await import('../lib/inplace.mjs')).inPlaceChecks(b, pr, printed))]
    : printed;
}

async function releaseObject(d, { batch = false } = {}) {
  const message = opt('m');
  if (!message || message === true) throw new Error('say what changed: -m "Wider slot for a looser fit"');
  const object = readObject(d),
    b = await build(d);
  const raw = rawTexts(rawNumbers(d, b)),
    fails = (
      b.circuit
        ? await boardChecks(b, d) // boards: the board's checks (under the design's limits, where it is sandboxed)
        : b.object.role === 'reference'
          ? []
          : [...(await printChecks(b, d)), ...(b.mechanism?.findings || [])]
    ).filter((r) => r.level === 'fail'); // references aren't printed; a mechanism's own checks count
  if (raw.length || fails.length)
    throw new Error(`fix the check first: ${[...raw, ...fails.map((f) => f.text)].join('; ')}`);
  let { last, kind, reasons } = await since(d);
  if (!kind) throw new Error(`nothing has changed since ${last.version}`);
  const asked = opt('bump');
  if (asked && last) {
    if (!KINDS.includes(asked)) throw new Error('--bump is major, minor or patch');
    if (bigger(asked, kind) !== asked && !opt('force'))
      throw new Error(
        `the changes need at least a ${kind} release (${reasons
          .filter((r) => r.kind === kind)
          .map((r) => r.text)
          .join('; ')}); --force to override`,
      );
    kind = asked;
  }
  const version = last ? bump(last.version, kind) : object.version || '0.1.0';
  const tag = `${d.project}/${d.name}@${version}`;
  console.log(`${tag} (${kind}${last ? `, from ${last.version}` : ''})`);
  for (const r of reasons) console.log(`  ${r.kind.padEnd(5)} ${r.text}`);
  if (opt('dry-run')) return;
  const allowed = [
    ...files(d, object, b),
    `projects/${d.project}/CHANGELOG.md`,
    path.relative(WS, printsFile(d)).split(path.sep).join('/'),
  ];
  if (!batch) {
    releasable(); // releaseAll checked these first
    onlyChanged(allowed);
  }
  const kept = keep([d.json, path.join(d.dir, 'CHANGELOG.md')]);
  for (const f of kept.keys()) checkDesign(f); // (both held to the guard before either is written: own-files.mjs)
  writeDesign(d.json, setAt(readOwnText(d.json), ['version'], version)); // the object's own version (added, if it had none), nothing else
  const log = changelog(d.dir, `${d.name} ${version} (${kind}), ${today()}`, message, reasons);
  // (the tag records what the build read besides the design's own files: lib/versions.mjs readsLine)
  const notes = [b.circuit ? `engine: ${engineId()}` : '', readsLine(b)].filter(Boolean);
  commitAndTag(
    [...files(d, object, b), log].filter((f) => fs.existsSync(path.join(WS, f))),
    `${tag}: ${message}`,
    tag,
    `${kind}: ${message}${notes.length ? `\n\n${notes.join('\n')}` : ''}`,
    kept,
  );
  console.log(`tagged ${tag}${opt('push') ? ' and pushed' : ' (not pushed: --push, or git push --follow-tags)'}`);
}

// A project's project.json, or a plain word that there's no such project (and which there are)
function projectFile(project) {
  const pj = path.join(paths.project(project), 'project.json');
  if (!fs.existsSync(pj)) {
    const have = projects();
    throw new Error(
      `no project "${project}"${have.length ? ` (projects: ${have.join(', ')})` : ': cad new <project>/<object> starts one'}`,
    );
  }
  return pj;
}
// The workspace's projects: the folders under projects/ that hold a project.json (not a stray file, such as .DS_Store)
const projects = () =>
  fs.existsSync(paths.projects)
    ? fs
        .readdirSync(paths.projects)
        .filter((p) => isPlainName(p) && fs.existsSync(path.join(paths.project(p), 'project.json')))
        .sort()
    : []; // (a folder whose name isn't plain is not a project the tool can name)

async function releaseProject(project) {
  const message = opt('m');
  if (!message || message === true) throw new Error('say what this release is: -m "First full set"');
  const dir = paths.project(project),
    pj = projectFile(project);
  const p = readJson(pj),
    manifest = {};
  for (const name of p.objects) {
    const d = locateIn(project, name, `projects/${project}/project.json, its "objects"`),
      s = await since(d);
    if (!s.last) throw new Error(`${name} has no release yet: cad release ${project}/${name} -m "…"`);
    if (s.kind) throw new Error(`${name} has changes since ${s.last.version}: release it first`);
    manifest[name] = s.last.version;
  }
  const last = tags(project).at(-1);
  let kind = 'first',
    reasons = [];
  if (last) {
    const before = JSON.parse(
      git('cat-file', '-p', `refs/tags/${last.tag}`)
        .split('\n\n')
        .slice(1)
        .join('\n\n')
        .split('\n')
        .find((l) => l.startsWith('{')) || '{}',
    );
    for (const [name, v] of Object.entries(manifest)) {
      if (!before[name]) reasons.push({ kind: 'minor', text: `${name} ${v} added` });
      else if (before[name] !== v) {
        const k = tags(project, name)
          .filter((t) => newer(t.version, before[name]) && !newer(t.version, v))
          .reduce((m, t) => bigger(m, t.kind === 'first' ? 'patch' : t.kind || 'patch'), 'patch');
        reasons.push({ kind: k, text: `${name} ${before[name]} → ${v}` });
      }
    }
    for (const name of Object.keys(before))
      if (!manifest[name]) reasons.push({ kind: 'major', text: `${name} removed` });
    if (!reasons.length) throw new Error(`nothing has changed since ${project}@${last.version}`);
    kind = reasons.reduce((k, r) => bigger(k, r.kind), 'patch');
  }
  const version = last ? bump(last.version, kind) : p.version || '0.1.0';
  console.log(
    `${project}@${version} (${kind}): ${Object.entries(manifest)
      .map(([n, v]) => `${n}@${v}`)
      .join(', ')}`,
  );
  if (opt('dry-run')) return;
  releasable();
  onlyChanged([
    `projects/${project}/project.json`,
    `projects/${project}/CHANGELOG.md`,
    `projects/${project}/prints.jsonl`,
  ]);
  const kept = keep([pj, path.join(dir, 'CHANGELOG.md')]);
  for (const f of kept.keys()) checkDesign(f); // (both held to the guard before either is written: own-files.mjs)
  // The release's version and the versions of its objects (fields of the project schema), the rest of the file as it was
  writeDesign(pj, setAt(setAt(readOwnText(pj), ['version'], version), ['release'], manifest)); // (never through a link)
  const log = changelog(dir, `${project} ${version} (${kind}), ${today()}`, message, reasons);
  commitAndTag(
    [`projects/${project}/project.json`, log],
    `${project}@${version}: ${message}`,
    `${project}@${version}`,
    `${kind}: ${message}\n\n${JSON.stringify(manifest)}`,
    kept,
  );
  console.log(`tagged ${project}@${version}`);
}

// Release every object in a project that changed, then the project: the tree may hold changes only to their files.
async function releaseAll(project) {
  const pj = readJson(projectFile(project));
  const changed = [];
  for (const n of pj.objects) {
    const d = locateIn(project, n, `projects/${project}/project.json, its "objects"`);
    if ((await since(d)).kind) changed.push(d);
  }
  const allowed = new Set([
    `projects/${project}/project.json`,
    `projects/${project}/CHANGELOG.md`,
    `projects/${project}/prints.jsonl`,
  ]);
  for (const d of changed) for (const f of files(d, readObject(d), await build(d))) allowed.add(f);
  if (!opt('dry-run')) releasable(); // (before any object is released)
  onlyChanged([...allowed]);
  for (const d of changed) await releaseObject(d, { batch: true });
  if (!opt('dry-run')) await releaseProject(project);
}

// The object's variants, one a line: name, then its inputs
function variants(d) {
  const v = readObject(d).variants || {};
  if (opt('json')) return console.log(JSON.stringify({ object: `${d.project}/${d.name}`, variants: v }, null, 2));
  if (!Object.keys(v).length)
    return console.log(`${d.name} has no variants: add "variants": { "name": { …inputs } } to its .json`);
  for (const [n, set] of Object.entries(v))
    console.log(
      `${`${d.project}/${d.name}:${n}`.padEnd(32)} ${Object.entries(set)
        .map(([k, x]) => `${k}=${x}`)
        .join(', ')}`,
    );
}

// Two variants or releases side by side in one preview, the second to the right of the first
async function compareVariants(d, a, b) {
  if (!a || !b) throw new Error('usage: cad compare <project>/<object> <variant or version> <variant or version>');
  const one = async (x) => build(/^\d+\.\d+\.\d+$/.test(x) ? materialise(d, x) : { ...d, variant: x }, sets());
  const [A, B] = [await one(a), await one(b)];
  const { bounds } = await import('@rulecad/printcheck');
  const gap = (bounds(A.triangles).size[0] + bounds(B.triangles).size[0]) / 4,
    dx = bounds(A.triangles).hi[0] - bounds(B.triangles).lo[0] + gap;
  const moved = (p) => ({ ...p, triangles: p.triangles.map((t) => t.map(([x, y, z]) => [x + dx, y, z])) });
  const parts = [
    ...A.parts.map((p) => ({ ...p, item: a, label: `${a}: ${p.label}` })),
    ...B.parts.map((p) => moved({ ...p, item: b, label: `${b}: ${p.label}` })),
  ];
  const out = paths.preview(d.project, `${d.name}-${a}-vs-${b}.png`);
  await preview(parts, {
    title: `${A.object.title || d.name}: ${a} and ${b}`,
    meta: `${a} on the left, ${b} on the right`,
    out,
    explode: false,
  });
  console.log(out);
}

async function status(project) {
  if (!project && !projects().length)
    return console.log(`no projects in ${WS} yet: cad new <project>/<object> starts one`);
  for (const p of project ? [project] : projects()) {
    const pj = readJson(projectFile(p));
    console.log(`${p}${pj.version ? `@${pj.version}` : ''}`);
    for (const name of pj.objects) {
      const s = await since(locateIn(p, name, `projects/${p}/project.json, its "objects"`));
      console.log(
        `  ${name.padEnd(16)} ${s.last ? s.last.version.padEnd(8) : 'unreleased'} ${s.kind === 'first' ? '' : s.kind ? `changed since: needs a ${s.kind} release` : 'up to date'}`,
      );
    }
  }
}

async function machineCommand(what, ref) {
  if (!isAssembly(ref))
    throw new Error(`cad ${what} works on an assembly (<project>/<assembly>), and there is no "${ref}"`);
  const m = await import('../lib/machine.mjs'),
    s = await buildAssembly(ref);
  if (what === 'machine') {
    const out = m.machineOf(s),
      file = m.writeMachine(s, out);
    (await import('../lib/buildpage.mjs')).writeWiring(s);
    return console.log(opt('json') ? JSON.stringify(out, null, 2) : file);
  }
  const source = positional()[2],
    tol = opt('tol') != null ? Number(opt('tol')) : undefined;
  if (!source && !opt('calibrate') && s.gait && !s.task?.sheet) return gaitPlot(m, s, ref);
  if (!source && !opt('calibrate'))
    throw new Error(
      'usage: cad plot <project>/<assembly> <drawing.svg> [--calibrate], or cad plot <project>/<assembly> on an assembly with a gait',
    );
  const { sheetFrame } = await import('@rulecad/robots'),
    f = s.task?.sheet ? sheetFrame(s.task.sheet) : null;
  const svg = opt('calibrate') ? m.CALIBRATION(f?.width ?? 148, f?.height ?? 210) : fs.readFileSync(source, 'utf8'),
    base = `${s.name}-${opt('calibrate') ? 'calibration' : path.basename(source, path.extname(source))}`;
  const r = m.plot(s, svg, { tolerance: tol, name: base });
  const failed = !r.ok;
  if (opt('json')) {
    console.log(
      JSON.stringify(
        {
          ok: r.ok,
          findings: r.findings,
          ...(r.time ? { time: r.time } : {}),
          ...(r.ok ? { file: m.writePlot(s, r, base).file } : {}),
        },
        null,
        2,
      ),
    );
    process.exitCode = failed ? 1 : 0;
    return;
  }
  report(r.findings, { assembly: ref, title: `${ref}: ${base}` });
  if (r.ok) {
    const w = m.writePlot(s, r, base);
    console.log(path.relative(WS, w.file));
    console.log(path.relative(WS, w.preview));
  }
  process.exitCode = failed ? 1 : 0;
}

// A gait as a step file: --cycles (3), --period (s a cycle; default the gait's), --pose (where it starts and ends; default the one shown)
async function gaitPlot(m, s, ref) {
  const cycles = opt('cycles') != null ? Number(opt('cycles')) : 3,
    period = opt('period') != null ? Number(opt('period')) : undefined;
  if (!Number.isInteger(cycles) || cycles < 1)
    throw new Error(`--cycles is a whole number, 1 or more (got ${opt('cycles')})`);
  if (period != null && !(period > 0))
    throw new Error(`--period is the seconds of one cycle, above 0 (got ${opt('period')})`);
  const r = m.plotGait(s, { cycles, period, from: opt('pose') });
  if (opt('json')) {
    console.log(
      JSON.stringify(
        { ok: r.ok, findings: r.findings, time: r.time, ...(r.ok ? { file: m.writeGait(s, r).file } : {}) },
        null,
        2,
      ),
    );
    process.exitCode = r.ok ? 0 : 1;
    return;
  }
  report(r.findings, { assembly: ref, title: `${ref}: its gait` });
  if (r.ok) {
    const w = m.writeGait(s, r);
    console.log(path.relative(WS, w.file));
    console.log(path.relative(WS, w.preview));
  }
  process.exitCode = r.ok ? 0 : 1;
}

async function platesCommand(what, ref) {
  if (!isAssembly(ref))
    throw new Error(`cad ${what} works on an assembly (<project>/<assembly>), and there is no "${ref}"`);
  const s = await buildAssembly(ref);
  if (what === 'order') {
    const { orderOf, orderText, stepPictures } = await import('../lib/order.mjs'),
      { withPreload } = await import('../lib/slotnuts.mjs'),
      r = withPreload(s, orderOf(s));
    // a frame (beams with joins): from bars to a square frame, its sides built flat, nuts loaded before the join that would shut them in
    const frame = s.joins?.length ? await import('../lib/framebuild.mjs') : null,
      fb = frame ? frame.frameBuild(s) : null;
    if (opt('json')) {
      console.log(JSON.stringify(fb ? { ...r, frame: fb } : r, null, 2));
      if (r.stuck || fb?.stuck) process.exitCode = 1;
      return;
    }
    console.log(fb ? frame.frameBuildText(ref, fb) : orderText(ref, r));
    if (r.stuck || fb?.stuck) {
      process.exitCode = 1;
      return;
    }
    if (opt('preview') && fb) {
      for (const { n, parts } of frame.frameStepPictures(s, fb)) {
        const st = fb.steps[n - 1],
          out = paths.preview(s.project, `${s.name}-step-${String(n).padStart(2, '0')}.png`);
        await preview(parts, { title: `${s.a.title || s.name}: step ${n} of ${fb.steps.length}`, meta: st.text, out });
        console.log(path.relative(WS, out));
      }
      return;
    } // (numbered as the frame's build is)
    if (opt('preview')) {
      const pics = stepPictures(s, r);
      for (const [i, parts] of pics.entries()) {
        const st = r.steps[i],
          out = paths.preview(s.project, `${s.name}-step-${String(st.n).padStart(2, '0')}.png`);
        await preview(parts, {
          title: `${s.a.title || s.name}: step ${st.n} of ${r.steps.length}`,
          meta: st.text,
          out,
        });
        console.log(path.relative(WS, out));
      }
    }
    return;
  }
  const { platesOf, checkPlate } = await import('../lib/plates.mjs'),
    gap = opt('gap') != null ? Number(opt('gap')) : undefined;
  if (gap != null && !(gap > 0)) throw new Error(`--gap is a distance in mm, above 0 (got ${opt('gap')})`);
  // a frame's jigs (its beams' drill and tap guides, length stops and squaring corners) on beds of their own, in the
  // project's plastic: exports/<project>/<assembly>.jigs.3mf, as cad beams --jigs writes them (--no-jigs leaves them)
  const { cutListOf } = await import('../lib/beams.mjs'),
    jigs = !opt('no-jigs') && cutListOf(s) ? await (await import('../lib/jigs.mjs')).writeJigs(s) : null;
  let r;
  try {
    r = await platesOf(s, { write: true, gap });
  } catch (e) {
    if (e.code !== 'plates.empty' || !jigs?.jigs.length) throw e;
    r = { bed: null, gap: null, plates: [], touched: [], removed: [], findings: [] };
  } // (bought fittings only: the jigs are what it prints)
  const results = [];
  for (const p of r.plates.filter((x) => !x.stood))
    results.push({ name: p.name, findings: await checkPlate(`${s.project}/${p.name}`) });
  const jigRows = jigs
    ? {
        plates: jigs.plates.map((p) => ({ ...p, file: path.relative(WS, p.file) })),
        count: jigs.jigs.length,
        grams: +jigs.jigs.reduce((t, x) => t + x.grams, 0).toFixed(1),
        findings: jigs.findings,
      }
    : null;
  const fails = [...r.findings, ...results.flatMap((x) => x.findings), ...(jigs?.findings ?? [])].some(
    (x) => x.level === 'fail',
  );
  if (opt('json')) {
    console.log(
      JSON.stringify(
        {
          assembly: ref,
          bed: r.bed,
          gap: r.gap,
          plates: r.plates,
          repacked: r.touched,
          removed: r.removed,
          findings: r.findings,
          checks: results,
          ...(jigRows ? { jigs: jigRows } : {}),
        },
        null,
        2,
      ),
    );
    process.exitCode = fails ? 1 : 0;
    return;
  }
  report(r.findings);
  if (r.plates.length)
    say(
      `${ref}: ${r.plates.length} plate${r.plates.length === 1 ? '' : 's'}, parts ${r.gap} mm apart (the first layer's rule)`,
    );
  for (const p of r.plates)
    say(
      `  ${p.name}${p.stood ? ' (unchanged)' : ''}: ${p.material}, ${p.filament}, ${p.parts.length} part${p.parts.length === 1 ? '' : 's'}, ${p.grams} g, about ${p.minutes} min: ${p.parts.map((x) => x.id).join(', ')}`,
    );
  if (r.removed.length) say(`  removed ${r.removed.join(', ')} (nothing is on them now)`);
  for (const x of results) {
    const bad = x.findings.filter((y) => (y.level === 'fail' || y.level === 'warn') && y.code !== 'rules.estimate');
    say(`  ${x.name}: ${bad.length ? `${bad.length} to look at` : 'prints clean'}`);
    for (const y of bad) say(`    [${y.level}] ${y.text}`);
  }
  if (jigRows?.count) {
    say(
      `${ref}: ${jigRows.count} jig${jigRows.count === 1 ? '' : 's'} for its beams, ${jigRows.grams} g, on ${jigRows.plates.length} plate${jigRows.plates.length === 1 ? '' : 's'} of their own (cad beams ${ref} --jigs says what each is for)`,
    );
    for (const p of jigRows.plates)
      say(`  ${p.file}: ${p.material}, ${p.parts.length} part${p.parts.length === 1 ? '' : 's'}`);
    for (const f of jigRows.findings) say(`  [${f.level}] ${f.text}`);
  }
  process.exitCode = fails ? 1 : 0;
}

// The files a check of an object reads against their schemas: the object's JSON, the workspace's own rule sets it uses
// (for "printer", the project's printer's) and the problems it reads (rules: false leaves the rule sets out, for the
// check made before the build)
function fileFindings(d, object, { rules = true } = {}) {
  const own = (f) => path.relative(WS, f),
    names = (list) => (Array.isArray(list) ? list : []),
    setOf = (u) => {
      try {
        return ruleSetOf(u, d.project);
      } catch {
        return null; // (a printer that can't be named: the build says why)
      }
    },
    ruleFiles = rules
      ? names(object.uses)
          .filter((u) => typeof u === 'string' && !u.includes('/'))
          .map(setOf)
          .filter(Boolean)
          .map((u) => path.join(WS, 'rules', `${u}.json`))
          .filter((f) => fs.existsSync(f))
      : [];
  const problemFiles = [
    ...new Set(
      [
        ...Object.values(object.variables && typeof object.variables === 'object' ? object.variables : {})
          .filter((v) => v?.type === 'problem')
          .flatMap((v) => v.choice || [v.value]),
        ...names(object.analysis).map((a) => a?.problem),
      ]
        .filter((n) => isPlainName(String(n).split(':')[0]))
        .map((n) => problemFile(d.project, String(n).split(':')[0])),
    ),
  ].filter((f) => fs.existsSync(f));
  return [
    ...schemaFindings(object, 'object', own(d.json)),
    ...ruleFiles.flatMap((f) => ruleSetSchemaFindings(readJson(f), own(f))),
    ...problemFiles.flatMap((f) => schemaFindings(readJson(f), 'problem', own(f))),
  ];
}

// cad check --sweep --steps <n>: how many steps each joint is swept in, a whole number 1 or more (24 when not given)
function sweepSteps() {
  const v = opt('steps');
  if (v === undefined) return 24;
  const n = Number(v);
  if (v === true || !Number.isInteger(n) || n < 1)
    throw new Error(
      `--steps takes a whole number of steps, 1 or more, as --steps 24 (got ${v === true ? 'none' : `"${v}"`})`,
    );
  return n;
}

// An assembly's findings as cad check gives them: each pose (or the one asked for), what is the same in every pose
// said once and the rest under the pose's name, after its files' schema check. cad kit counts the same list
// (raw: the assembly as it would be written, checked in place of its file's)
function assemblyFindings(s, a, pose, raw) {
  const poses = pose ? [pose] : Object.keys(s.motion.poses);
  const file = path.join(paths.project(s.project), 'assemblies', `${s.name}.json`),
    layouts = new Set((a.items || []).map((i) => i.repeat?.layout).filter((l) => isPlainName(l))); // (object/name is a layout kept in an object; a name that is not plain is refused where the layout is read)
  const schemaProblems = [
    ...(raw || fs.existsSync(file) ? schemaFindings(raw ?? readJson(file), 'assembly', path.relative(WS, file)) : []),
    ...[...layouts]
      .map((l) => path.join(paths.project(s.project), 'layouts', `${l}.json`))
      .filter((f) => fs.existsSync(f))
      .flatMap((f) => schemaFindings(readJson(f), 'layout', path.relative(WS, f))),
  ];
  let findings = checkAssembly(s);
  if (poses.length > 1) {
    const each = poses.map((p) => [p, checkAssembly(s.at(p))]),
      same = (x) => each.every(([, list]) => list.some((y) => y.text === x.text && y.level === x.level));
    findings = [
      { level: 'pass', text: `${poses.length} poses checked: ${poses.join(', ')}`, code: 'poses', refs: { poses } },
      ...each[0][1].filter(same),
      ...each.flatMap(([p, list]) =>
        list
          .filter((x) => !same(x))
          .map((x) => ({
            ...x,
            text: `${p}: ${x.text}`,
            ...(x.card ? { card: `${p}: ${x.card}` } : {}),
            refs: { ...x.refs, pose: p },
          })),
      ),
    ];
  }
  findings.unshift(
    ...(schemaProblems.length
      ? schemaProblems
      : [{ level: 'pass', text: 'files match their schemas', code: 'schema' }]),
  );
  return findings;
}

// cad kit: the folder to build an assembly from, without the model (lib/kit.mjs)
async function kitCommand(ref) {
  if (!isAssembly(ref))
    throw new Error(`cad kit works on an assembly (<project>/<assembly>), and there is no "${ref}"`);
  // (laying out its plates reads the printer's rule set: a fresh workspace gets its own copy in rules/, as cad plates
  // gives it, and the kit says which it copied)
  const rulesDir = path.join(WS, 'rules'),
    had = new Set(fs.existsSync(rulesDir) ? fs.readdirSync(rulesDir) : []);
  const s = await buildAssembly(ref),
    { writeKit } = await import('../lib/kit.mjs');
  const r = await writeKit(s, assemblyFindings(s, s.a, undefined), { pictures: !!opt('pictures'), preview });
  const copied = (fs.existsSync(rulesDir) ? fs.readdirSync(rulesDir) : [])
    .filter((f) => f.endsWith('.json') && !had.has(f))
    .map((f) => `rules/${f}`);
  const shown = {
    assembly: ref,
    dir: path.relative(WS, r.dir),
    files: r.files,
    copied,
    plates: r.plates.map(({ name, material, filament, parts, grams, minutes, file, issues }) => ({
      name,
      material,
      filament,
      parts: parts.length,
      grams,
      minutes,
      file,
      issues,
    })),
    jigs: r.jigs,
    sheets: r.sheets,
    steps: r.steps,
    warnings: r.findings.map((f) => f.text),
  };
  if (opt('json')) return console.log(JSON.stringify(shown, null, 2));
  say(`${ref}: the kit to build it from, in ${shown.dir}${path.sep}`);
  say(
    `  README.md: what the checks say, what to buy, what to print${r.sheets.length ? ', the cut list, the drilling and tapping' : ''}${r.steps ? `, and the build in ${r.steps} steps` : ''}`,
  );
  say('  buy.csv: the shopping list');
  for (const p of shown.plates)
    say(
      `  ${p.file}: ${p.material}, ${p.parts} part${p.parts === 1 ? '' : 's'}, ${p.grams} g, about ${p.minutes} min${p.issues.length ? ` (${p.issues.length} to look at)` : ''}`,
    );
  for (const p of r.jigs?.plates ?? []) say(`  ${p.file}: ${r.jigs.count} jigs for the beams, ${p.parts} parts`);
  for (const x of r.sheets) say(`  ${x.file}: mark ${x.mark} (${x.items.join(', ')})`);
  const pics = r.files.filter((f) => f.startsWith('pictures/'));
  if (pics.length) say(`  pictures/: ${pics.length} pictures (the whole, and the steps of the build)`);
  for (const w of shown.warnings) say(`  warning: ${w}`);
  for (const f of copied)
    say(
      `and copied ${f} into this workspace: the rule set its plates were laid out by, yours to keep and edit (the next kit reads your copy)`,
    );
}

// cad frame --size --write: the design it would write, built and checked as cad check checks it; refused, naming the
// failing checks (each code and how many, the first three in full), where any check would fail
async function refuseFailing(ref, next) {
  const n = await buildAssembly(ref, [], {}, { assembly: next }),
    failing = assemblyFindings(n, n.a, undefined, next).filter((x) => x.level === 'fail');
  if (!failing.length) return;
  const count = new Map();
  for (const x of failing) count.set(x.code ?? 'check', (count.get(x.code ?? 'check') ?? 0) + 1);
  const codes = [...count].map(([c, k]) => (k > 1 ? `${c} x${k}` : c)).join(', '),
    first = failing
      .slice(0, 3)
      .map((x) => x.text)
      .join('; ');
  throw new Error(
    `${ref}: with the sized profiles written in, cad check would fail ${failing.length} check${failing.length > 1 ? 's' : ''} (${codes}), so nothing is written. The first: ${first}. Fix what they name in the design, or leave the profile that breaks them out of frame.size.profiles, then size again`,
  );
}

// cad frame: a generated frame as it expands, and --expand writes the expansion into the assembly, to edit by hand
async function frameCommand(ref) {
  if (!isAssembly(ref))
    throw new Error(`cad frame works on an assembly (<project>/<assembly>), and there is no "${ref}"`);
  const { expandFrame, frameText } = await import('../lib/framegen.mjs');
  const file = assemblyPath(ref),
    raw = readJson(file);
  if (opt('size')) {
    const { frameSizing, sizingText, writeSizing, sizeOption } = await import('../lib/framesize.mjs'),
      { placeItems, jointValues, mul } = await import('@rulecad/model-link');
    const s = await buildAssembly(ref),
      r = frameSizing(s, { placeItems, jointValues, mul }, sizeOption(s) ?? undefined);
    if (!r)
      throw new Error(`${ref} has no frame to size: its beams need joins between them, or "frame": { "supports" }`);
    const rows = r.rows,
      out = {
        assembly: ref,
        ok: r.ok,
        total: r.total,
        drawn: r.drawn,
        tried: r.tried,
        search: r.search,
        groups: rows,
        limits: r.limits,
        unchecked: r.unchecked,
      };
    if (opt('write')) {
      if (!r.ok)
        throw new Error(
          `${ref}: no profile in the list meets every limit, so nothing is written (cad frame ${ref} --size says how near it comes)`,
        );
      // the profiles drawn are already the ones chosen: nothing to write, and a generated frame stays generated
      if (rows.every((x) => !x.roll && x.drawn.length === 1 && x.drawn[0] === x.profile.replace(/^profile-/, ''))) {
        if (opt('json'))
          return console.log(JSON.stringify({ ...out, file: rel(file), written: false, unchanged: true }, null, 2));
        console.log(sizingText(r).join('\n'));
        return console.log(
          `nothing written: every beam already has the profile chosen for it, so ${rel(file)} stays as it is`,
        );
      }
      const next = writeSizing(raw, raw.frame?.kind != null ? expandFrame(raw, s.num).a : raw, r);
      await refuseFailing(ref, next);
      if (opt('dry-run')) {
        // the sizing and the checks above, nothing written
        if (opt('json'))
          return console.log(JSON.stringify({ ...out, file: rel(file), written: false, dryRun: true }, null, 2));
        console.log(sizingText(r).join('\n'));
        return console.log(`dry run, nothing written: would write ${rel(file)}, which cad check passes`);
      }
      writeDesign(file, `${JSON.stringify(next, null, 2)}\n`); // (whole, never through a link: own-files.mjs)
      if (opt('json')) return console.log(JSON.stringify({ ...out, file: path.relative(WS, file) }, null, 2));
      console.log(sizingText(r).join('\n'));
      return console.log(
        `wrote ${path.relative(WS, file)}: ${rows.reduce((t, x) => t + x.beams.length, 0)} beams given their profiles${raw.frame?.kind != null ? ' (the generated frame written out expanded, as --expand does, as a generator takes one profile)' : ''}; their lines are kept (a deeper beam that would stand past the end of the one it meets moves along it), so check the joins and ends of any beam that changed size`,
      );
    }
    if (opt('json')) return console.log(JSON.stringify(out, null, 2));
    return console.log(
      `${ref}: ${sizingText(r).join('\n')}\n(cad frame ${ref} --size --write writes these profiles into the assembly)`,
    );
  }
  if (raw.frame?.kind == null)
    throw new Error(
      `${ref} asks for no generated frame: give it "frame": { "kind": "box", "inside": [300, 300, 350], "profile": "2020-misumi-hfs5", "join": "blind" }`,
    );
  const s = await buildAssembly(ref),
    m = s.generated,
    out = expandFrame(raw, s.num).a;
  if (opt('expand') && opt('dry-run')) {
    if (opt('json'))
      return console.log(
        JSON.stringify(
          { assembly: ref, file: rel(file), written: false, dryRun: true, frame: m, expanded: out },
          null,
          2,
        ),
      );
    return console.log(
      `dry run, nothing written: would write ${rel(file)}: the ${m.kind} as ${m.beams.length + (m.moving ? 1 : 0)} beams, ${m.joins.length} joins and ${m.ends.length + m.panels.length} fittings`,
    );
  }
  if (opt('expand')) {
    writeDesign(file, `${JSON.stringify(out, null, 2)}\n`); // (whole, never through a link: own-files.mjs)
    if (opt('json'))
      return console.log(JSON.stringify({ assembly: ref, file: path.relative(WS, file), frame: m }, null, 2));
    return console.log(
      `wrote ${path.relative(WS, file)}: the ${m.kind} as ${m.beams.length + (m.moving ? 1 : 0)} beams, ${m.joins.length} joins and ${m.ends.length + m.panels.length} fittings, to edit by hand (its "frame" keeps only how it is solved)`,
    );
  }
  if (opt('json')) return console.log(JSON.stringify({ assembly: ref, frame: m, expanded: out }, null, 2));
  console.log(
    `${ref}: ${frameText(m).join('\n')}\n(cad frame ${ref} --expand writes these into the assembly, to edit by hand)`,
  );
}

async function listCommand(what, ref) {
  if (!isAssembly(ref))
    throw new Error(`cad ${what} works on an assembly (<project>/<assembly>), and there is no "${ref}"`);
  const s = await buildAssembly(ref, [], assemblyOverrides(ref, sets())); // (--set item.variable=value, as cad check)
  if (what === 'list') {
    const { shoppingList, listText } = await import('../lib/list.mjs'),
      l = shoppingList(s);
    return console.log(opt('json') ? JSON.stringify(l, null, 2) : listText(ref, l));
  }
  if (what === 'beams' && opt('jigs')) {
    const { writeJigs, jigsText } = await import('../lib/jigs.mjs'),
      r = await writeJigs(s),
      rel = (f) => path.relative(WS, f);
    const shown = { ...r, plates: r.plates.map((p) => ({ ...p, file: rel(p.file) })) };
    if (opt('preview') && r.parts.length) {
      const out = paths.preview(s.project, `${s.name}-jigs.png`);
      await preview(
        r.parts.flatMap((o) =>
          o.parts.map((p) => ({ name: p.name, label: p.name, role: 'part', triangles: p.triangles })),
        ),
        {
          title: `${s.a.title || s.name}: jigs`,
          meta: `${r.jigs.length} jigs on ${r.plates.length} plate${r.plates.length === 1 ? '' : 's'}`,
          out,
        },
      );
      shown.preview = rel(out);
    }
    delete shown.parts;
    process.exitCode = r.findings.some((f) => f.level === 'fail') ? 1 : 0;
    if (opt('json')) return console.log(JSON.stringify(shown, null, 2));
    console.log(jigsText(ref, shown));
    if (shown.preview) say(shown.preview);
    return;
  }
  if (what === 'beams') {
    const { writeBeamSheets } = await import('../lib/beams.mjs'),
      sheets = writeBeamSheets(s);
    if (opt('json'))
      return console.log(
        JSON.stringify(
          sheets.map((x) => ({ ...x, file: path.relative(WS, x.file) })),
          null,
          2,
        ),
      );
    if (!sheets.length) return console.log(`${ref} has no beams`);
    for (const x of sheets) say(`  mark ${x.mark} (${x.items.join(', ')}), 1:${x.scale}: ${path.relative(WS, x.file)}`);
    const { writeFrameShape, writeFrameMode } = await import('../lib/framecheck.mjs'),
      sag = writeFrameShape(s),
      mode = writeFrameMode(s);
    if (sag)
      say(
        `  the frame's sag, drawn ${+sag.scale.toPrecision(3)} times its size (a check view): ${path.relative(WS, sag.file)}`,
      );
    if (mode)
      say(
        `  the frame's lowest mode, ${+mode.Hz.toPrecision(3)} Hz, animated (a check view): ${path.relative(WS, mode.file)}`,
      );
    return;
  }
  const { wiresFor } = await import('../lib/assembly.mjs'),
    { wiringSheet } = await import('../lib/wires.mjs'),
    rows = wiresFor(s);
  if (opt('json'))
    return console.log(
      JSON.stringify(
        rows.map(({ route, ...r }) => r),
        null,
        2,
      ),
    );
  if (!rows.length) return console.log(`${ref} has no "wires"`);
  if (opt('out')) {
    writeOutput(path.resolve(opt('out')), wiringSheet(rows) + '\n'); // (inside the workspace, never through a link)
    return console.log(`wrote ${opt('out')}`);
  }
  const { writeWiring } = await import('../lib/buildpage.mjs'),
    file = writeWiring(s);
  console.log(wiringSheet(rows));
  say(path.relative(WS, file));
}

// cad coupons: the kit's coupons as a project of this workspace's own, projects/coupons, with the MEASURE.md that says
// how to read each and the cad measured command that writes it back. Copied, never linked: the maker prints and keeps
// them as they are, and a workspace that has the project already keeps it (a newer kit's comes in under another name)
function couponsCommand() {
  const to = paths.project('coupons'),
    from = path.join(TOOL, 'templates', 'coupons');
  checkDesign(to, { folder: true }); // (never copied through a link, a dangling one included: own-files.mjs)
  if (fs.existsSync(to))
    throw new CadError(
      'coupons.exists',
      "projects/coupons is here already, and is kept as it is: to get the kit's newest, rename yours first (projects/coupons-old) and run cad coupons again",
    );
  copyDesignFolder(from, to);
  say(
    'made projects/coupons: the fixings, holds and slot coupons, and MEASURE.md, which says how to print and read each and the command that writes it back',
  );
  say('  npx cad export coupons/fixings-coupon (and holds-coupon, slot-coupon): each as a 3MF to print');
  say(
    `  npx cad measured printer.pilot_m3=<figure>: a result written back into rules/${printerOf(null)}.json, for every design here to follow`,
  );
  say('  npx cad measured --export: what you measured, as a change to send to the kit');
}

// cad measured [<project>/<assembly>] <name>=<value> …: with an assembly, its checks run either side and what moved is
// said; without one (the first word a name=value, or no word at all for --export and --strike), a rule measured on a
// coupon is written all the same, into the workspace's ledger
async function measuredCommand(ref) {
  const { recordMeasured, assumptions, assumptionsTable, writeTable, ledgerLines, strikeLedger, exportMeasured } =
    await import('../lib/measured.mjs');
  const onto = ref && ref.includes('/') ? ref : null;
  if (opt('export')) return exportCommand(exportMeasured);
  if (opt('table') && !onto)
    throw new CadError(
      'measured.usage',
      'usage: cad measured <project>/<assembly> --table: the figures that assembly rests on (a table is of one assembly)',
    );
  if (opt('table')) {
    if (opt('json')) return console.log(JSON.stringify(await assumptions(ref), null, 2));
    const table = await assumptionsTable(ref);
    if (opt('out')) {
      writeTable(path.resolve(opt('out')), table);
      return console.log(`wrote the table to ${opt('out')}`);
    }
    return console.log(table);
  }
  if (args.includes('--strike')) return strikeCommand(onto, strikeLedger);
  const values = Object.fromEntries(
    positional()
      .slice(onto ? 2 : 1)
      .map((x) => {
        const i = x.indexOf('=');
        if (i < 1)
          throw new Error(
            `usage: cad measured [<project>/<assembly>] <name>=<value> … (got "${x}"): an assembly is <project>/<assembly>`,
          );
        const v = x.slice(i + 1).trim();
        // (Number('') is 0: an empty figure would be written as 0, the most trusted kind)
        if (!v)
          throw new CadError(
            'measured.value',
            `${x.slice(0, i)} has no figure after its "=": give the one measured (${x.slice(0, i)}=0.25)`,
          );
        return [x.slice(0, i), Number(v)];
      }),
  );
  const r = await recordMeasured(onto, values, {
    unit: opt('unit'),
    source: opt('source'),
    rule: opt('rule'),
    force: !!opt('force'),
  });
  if (opt('json')) return console.log(JSON.stringify({ entries: r.entries, moved: r.moved }, null, 2));
  for (const l of ledgerLines(r.entries)) say(l);
  for (const m of r.moved)
    say(
      m.figure
        ? `  ${m.figure}: ${Number(m.from.toFixed(4))} ${m.unit} to ${Number(m.to.toFixed(4))} ${m.unit}`
        : `  ${m.code}: ${m.text}`,
    );
  if (!onto)
    say(
      `  kept in ledger.jsonl (cad history shows it); give an assembly first to see what it moves there (cad measured <project>/<assembly> ${Object.keys(values)[0]}=…)`,
    );
  else if (!r.moved.length) say('  nothing the checks say has moved');
}

// cad measured --export: what this workspace measured that the kit lacks, as a diff of the kit's rule sets to send it
function exportCommand(exportMeasured) {
  const r = exportMeasured();
  if (opt('json')) return console.log(JSON.stringify(r, null, 2));
  if (!r.sets.length && !r.alone.length)
    return say(
      'nothing measured here that the kit lacks: cad measured writes a figure from a coupon (cad coupons adds them), and this lists it once it is',
    );
  if (r.diff) process.stdout.write(r.diff);
  // (on stderr, so the diff alone goes to a file: cad measured --export > measured.diff)
  for (const a of r.alone)
    console.error(
      `${a.file} is a set the kit has no file for; send its measured figures as they are: ${a.rules.map((x) => `${x.name} = ${x.value}${x.unit ? ` ${x.unit}` : ''}`).join(', ')}`,
    );
  if (r.sets.length)
    console.error(
      `${r.sets.reduce((t, x) => t + x.rules.length, 0)} measured figure(s) the kit lacks, as a change to ${r.sets.map((x) => x.file).join(', ')}: send it to https://github.com/JoniBach/rulecad/issues with the printer and plastic you printed in`,
    );
}

// cad measured <project>/<assembly> --strike <date> <name>: a row taken out of the ledger (a slip written as measured).
// The rule set it went into is a file of its own: the command says what it still holds, and leaves it as it is
// (with no assembly, a row written without one: the workspace's ledger)
async function strikeCommand(ref, strikeLedger) {
  const date = opt('strike'),
    names = positional().slice(ref ? 2 : 1);
  if (names.length !== 1)
    throw new CadError(
      'measured.usage',
      `usage: cad measured [<project>/<assembly>] --strike <date> <name>[=<figure>]: the date and the name of the row to take out, as cad history${ref ? ` ${ref}` : ''} shows them`,
    );
  const r = strikeLedger(ref, date, names[0]);
  if (opt('json')) return console.log(JSON.stringify(r, null, 2));
  say(
    `struck ${r.struck.length === 1 ? 'a row' : `${r.struck.length} rows`} from ${ref ? `projects/${ref.split('/')[0]}/` : ''}ledger.jsonl:`,
  );
  for (const l of r.lines) say(`  ${l}`);
  if (r.rule) say(r.rule.said);
}

async function ledger(project, name) {
  const { readLedger, ledgerLines } = await import('../lib/measured.mjs');
  const rows = readLedger(project).filter((e) => !name || e.assembly === name); // (project null: the workspace's)
  return { rows, lines: ledgerLines(rows) };
}

async function history(ref) {
  // cad history alone: the figures written with no assembly (cad measured x1c.pilot_m3=2.9), the workspace's ledger
  if (!ref) {
    const { rows, lines } = await ledger(null);
    if (opt('json')) return console.log(JSON.stringify({ ledger: rows }, null, 2));
    if (!lines.length)
      return say(
        "nothing measured here without an assembly yet (cad measured x1c.pilot_m3=<value>); cad history <project> shows a project's",
      );
    say('measured on coupons, predicted against measured:');
    for (const l of lines) say(`  ${l}`);
    return;
  }
  const [project, name] = ref.split('/');
  if (name && isAssembly(ref)) {
    const { rows, lines } = await ledger(project, name);
    if (opt('json')) return console.log(JSON.stringify({ assembly: ref, ledger: rows }, null, 2));
    if (!lines.length) return say(`${ref}: nothing measured yet (cad measured ${ref} <name>=<value>)`);
    say('predicted against measured:');
    for (const l of lines) say(`  ${l}`);
    return;
  }
  if (!name) {
    const { rows, lines } = await ledger(project);
    if (lines.length && !opt('json')) {
      console.log('predicted against measured:');
      for (const l of lines) console.log(`  ${l}`);
    }
    if (opt('json'))
      return console.log(JSON.stringify({ project, releases: tags(project).reverse(), ledger: rows }, null, 2));
    for (const t of tags(project).reverse()) console.log(`${t.tag}  ${t.date}  ${t.kind}  ${t.message}`);
    return status(project);
  }
  const d = locate(ref),
    done = prints(d);
  const s = await since(d);
  if (opt('json'))
    return console.log(
      JSON.stringify(
        {
          object: ref,
          unreleased: s.kind && s.last ? { kind: s.kind, reasons: s.reasons.map((r) => r.text) } : null,
          releases: tags(d.project, d.name)
            .reverse()
            .map((t) => ({ ...t, prints: done.filter((x) => x.version === t.version) })),
        },
        null,
        2,
      ),
    );
  if (s.kind && s.last) {
    console.log(`unreleased (needs ${s.kind}):`);
    for (const r of s.reasons) console.log(`  ${r.text}`);
  }
  for (const t of tags(d.project, d.name).reverse()) {
    console.log(`${t.version.padEnd(8)} ${t.date}  ${t.kind.padEnd(5)}  ${t.message}`);
    for (const p of done.filter((x) => x.version === t.version))
      console.log(
        `         printed ${p.date} in ${p.material}: ${p.result}${p.note ? `, ${p.note}` : ''}${p.set ? ` (${p.set})` : ''}`,
      );
  }
}

async function diff(d, from, to) {
  if (!from) throw new Error('usage: cad diff <project>/<object> <from> [<to>]');
  const A = materialise(d, from),
    B = to ? materialise(d, to) : d;
  const r = compare(await snap(A, A.reads), await snap(B, B.reads || A.reads));
  console.log(`${d.project}/${d.name} ${from} → ${to || 'now'}: ${r.kind ? `a ${r.kind} change` : 'no changes'}`);
  for (const x of r.reasons) console.log(`  ${x.kind.padEnd(5)} ${x.text}`);
}

function printed(d) {
  const result = opt('result');
  if (!['ok', 'failed'].includes(result))
    throw new Error('--result ok or --result failed (and --note "what happened")');
  const object = readObject(d),
    released = tags(d.project, d.name).map((t) => t.version),
    version = opt('version') || released.at(-1) || object.version;
  if (opt('version') && version !== object.version && !released.includes(version))
    throw new Error(
      `${d.name} has no version ${version} (${released.length ? `releases: ${released.join(', ')}` : `unreleased, at ${object.version}`})`,
    );
  const entry = {
    date: today(),
    object: d.name,
    version,
    ...(opt('set') ? { set: opt('set') } : {}),
    material: opt('material') || object.material,
    result,
    ...(opt('note') ? { note: opt('note') } : {}),
  };
  fs.appendFileSync(insideWorkspace(printsFile(d)), JSON.stringify(entry) + '\n'); // (never through a link: rules.mjs)
  console.log(`logged in ${path.relative(WS, printsFile(d))}: ${d.name}@${version} ${result}`);
}

// How long a command that failed waits for work still in hand to finish before it lets it go, in milliseconds
const LET_GO = 5000;
main().catch(async (e) => {
  if (opt('json'))
    console.log(
      JSON.stringify(
        { error: errorData({ ...e, message: e.message, code: e.code, file: e.file && path.relative(WS, e.file) }) },
        null,
        2,
      ),
    );
  else
    console.error(
      `${e.message}${e.file ? ` (${path.relative(WS, e.file)}${e.line ? `:${e.line}` : ''}${e.path ? `: ${e.path}` : ''})` : ''}`,
    );
  // Nothing of this command is left running in the workspace once it returns (a script may move or remove the folder
  // straight after, which Windows refuses while a process sits in it): a command that ends by itself waits in
  // sandbox.mjs; this one may still have work in hand (a board's thread, say), so it waits here
  process.exitCode = 1;
  await endSandbox();
  // and then ends as a command that succeeds does, when Node has nothing left to do, not by process.exit: on Node 24
  // process.exit can wait for ever on V8's helper threads, a compile running on one as it exits (nodejs/node#64274).
  // It held a test's `cad check` that was refused a second after it started, having loaded Manifold's WASM, until
  // the test stopped it eight minutes on (issue #798). Work still in hand after a few seconds is let go: process.exit,
  // as before, from a timer that doesn't itself keep the command running
  setTimeout(() => process.exit(1), LET_GO).unref();
});
