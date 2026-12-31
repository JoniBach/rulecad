// The table of cad's commands: one row per command, which drives `cad help`, `cad help <command>`, the check of each
// command line and, in lib/cad-command.mjs, which function runs it (issue #497). Before it, a command or an option was written
// into seven places by hand (the help text, five lists and an if chain), and every option was taken by every command,
// so one a command never read was passed over without a word (`cad status home --torque 5` printed the status).
//
// A row: name (two words for a form with its own options, as `rules update`), usage (what follows the name), min (how
// many words it needs after its name: a usage line otherwise), options (the options it takes, by name: their kinds are
// in OPTIONS), dryRun (true, or a function of the options for a command that takes --dry-run only in some forms),
// clash (a name it is given is refused where it is both an assembly and an object), hint (what to say, by option,
// where an option is refused: --set on the commands that build an assembly as its file says), and help (its lines in
// `cad help`, as they are printed). A new command is a row here and its run function in lib/cad-command.mjs's RUN.
// This module reads nothing and writes nothing: the tests read the table as data (test/commands.test.mjs).
import { CadError, near } from './errors.mjs';

/**
 * Every option there is, and its kind: a flag stands alone; a value takes the word after it (--name value, or -m for
 * the one-letter -m), or is joined to it by an = (--name=value); an optional value may be left out, and after it a
 * field=value is a field to set (cad new frame/box --assembly title=Box) and a name with a / in it is what the command
 * is about (cad check --sweep home/lidded-box), not its value. `many`: given as often as wanted, each value kept
 * (--allow-host).
 * `about`: what `cad help <command>` says of it, where the command's own help does not.
 * @type {Record<string, { kind: 'flag' | 'value' | 'optional', many?: boolean, about?: string }>}
 */
export const OPTIONS = {
  // shared by the commands they apply to (SHARED below)
  json: { kind: 'flag', about: 'the output as data' },
  set: {
    kind: 'value',
    about: 'name=value,name=value: variables that have a tweak range (item.name=value in an assembly)',
  },
  part: { kind: 'value', about: 'only that part' },
  pose: { kind: 'value', about: "an assembly's pose by its name" },
  progress: { kind: 'flag', about: 'what a long build, sweep or check is doing, on one line, wherever it goes' },
  trailer: { kind: 'value', about: 'a line added to the release commit ("Co-Authored-By: …")' },
  'dry-run': { kind: 'flag', about: 'say what it would write, and write nothing' },
  // the rest, each taken by the commands whose rows name it
  a: { kind: 'value' },
  all: { kind: 'flag' },
  'allow-host': { kind: 'value', many: true },
  along: { kind: 'value' },
  assembly: { kind: 'optional' },
  at: { kind: 'value' },
  b: { kind: 'value' },
  bump: { kind: 'value' },
  calibrate: { kind: 'flag' },
  caps: { kind: 'value' },
  check: { kind: 'flag' },
  child: { kind: 'value' },
  cycles: { kind: 'value' },
  depth: { kind: 'value' },
  description: { kind: 'value' },
  estimate: { kind: 'flag' },
  expand: { kind: 'flag' },
  explode: { kind: 'flag' },
  export: { kind: 'flag' },
  fails: { kind: 'flag', about: 'only the warnings and failures, and the tally' },
  feet: { kind: 'value' },
  fitting: { kind: 'value' },
  follow: { kind: 'value' },
  force: { kind: 'flag' },
  frame: { kind: 'value' },
  fresh: { kind: 'flag' },
  from: { kind: 'value' },
  'from-fits': { kind: 'flag' },
  gap: { kind: 'value' },
  holes: { kind: 'value' },
  id: { kind: 'value' },
  inside: { kind: 'value' },
  into: { kind: 'value' },
  jigs: { kind: 'flag' },
  join: { kind: 'value' },
  joint: { kind: 'value' },
  kind: { kind: 'value' },
  label: { kind: 'value' },
  length: { kind: 'value' },
  licence: { kind: 'value' },
  license: { kind: 'value' },
  line: { kind: 'value' },
  list: { kind: 'flag' },
  long: { kind: 'flag' },
  m: { kind: 'value' },
  mass: { kind: 'value' },
  material: { kind: 'value' },
  max: { kind: 'value' },
  md: { kind: 'flag' },
  min: { kind: 'value' },
  name: { kind: 'value' },
  new: { kind: 'flag' },
  'no-jigs': { kind: 'flag' },
  'no-models': { kind: 'flag' },
  'no-pictures': { kind: 'flag' },
  'no-rules': { kind: 'flag' },
  'no-steps': { kind: 'flag' },
  note: { kind: 'value' },
  nut: { kind: 'optional' },
  object: { kind: 'value' },
  open: { kind: 'flag' },
  out: { kind: 'value' },
  outside: { kind: 'value' },
  parent: { kind: 'value' },
  period: { kind: 'value' },
  pictures: { kind: 'flag' },
  place: { kind: 'value' },
  poses: { kind: 'value' },
  preview: { kind: 'flag' },
  printer: { kind: 'value' },
  profile: { kind: 'value' },
  push: { kind: 'flag' },
  ratio: { kind: 'value' },
  result: { kind: 'value' },
  roll: { kind: 'value' },
  rotate: { kind: 'value' },
  rule: { kind: 'value' },
  rules: { kind: 'value' },
  samples: { kind: 'value' },
  screw: { kind: 'value' },
  short: { kind: 'flag' },
  size: { kind: 'flag' },
  source: { kind: 'value' },
  steps: { kind: 'value' },
  stl: { kind: 'flag' },
  strike: { kind: 'value' },
  sweep: { kind: 'optional' },
  table: { kind: 'flag' },
  through: { kind: 'value' },
  title: { kind: 'value' },
  to: { kind: 'value' },
  tol: { kind: 'value' },
  torque: { kind: 'value' },
  ttl: { kind: 'value' },
  turns: { kind: 'value' },
  type: { kind: 'value' },
  unit: { kind: 'value' },
  value: { kind: 'value' },
  variant: { kind: 'value' },
  version: { kind: 'value' },
  washer: { kind: 'flag' },
  watch: { kind: 'optional' },
  'with-refs': { kind: 'flag' },
  write: { kind: 'flag' },
};

// The options a design's commands share: built at --set, one --part, an assembly's --pose, --progress for a long build
const DESIGN = ['set', 'part', 'pose', 'progress'];
// A link's options (cad link, and cad show, which prints the link too)
const LINK = ['md', 'long', 'short', 'no-rules', 'steps', 'no-steps'];
// What an edit takes: --dry-run shows it, --json says what changed and the checks
const EDIT = ['dry-run', 'json'];
// cad optimise's live view (and cad preview's of a problem's run)
const WATCH = ['watch', 'allow-host', 'fresh', 'json'];

/** The options several commands share, and the commands that take each (shown by cad help). */
export const SHARED = ['json', 'set', 'part', 'pose', 'progress', 'trailer', 'dry-run'];
/**
 * Whether a row takes an option: the options its row names, and no other. --json is one of them only where the command
 * answers with data: a row that names it prints what it found as JSON, `{ format, command, subject, kind, … }`
 * (schemas/check-output.schema.json), and one that does not refuses it (option.not-taken), the refusal itself as data,
 * so that a program that asks for data never reads words with exit 0 (issue #505). Before, every command took --json,
 * and those that answer in words passed it over.
 * @param {Row} row @param {string} k
 */
export const takes = (row, k) => row.options.includes(k);

// What cad says where --set is given to a command that builds an assembly as its file says
const asFiled = (cmd, ref) =>
  `cad ${cmd} builds ${ref} as its file says and takes no --set: try the value with cad check ${ref} --set <item>.<variable>=<value>, then write it into the file with cad set`;

/**
 * @typedef {{ name: string, also?: string[], group: string, usage: string, min?: number, options: string[],
 *   dryRun?: boolean | ((o: Record<string, any>) => boolean), clash?: boolean,
 *   hint?: Record<string, (cmd: string, ref: string) => string>, help: string }} Row
 */

/** The commands, in the order `cad help` gives them. @type {Row[]} */
export const COMMANDS = [
  {
    name: 'new',
    group: 'design',
    usage: '<project>/<object>, <project>, or <project>/<assembly> --assembly',
    options: [
      ...EDIT,
      'title',
      'description',
      'material',
      'printer',
      'assembly',
      'kind',
      'frame',
      'inside',
      'outside',
      'profile',
      'join',
      'fitting',
      'screw',
      'estimate',
      'feet',
      'caps',
    ],
    dryRun: true,
    help: `  cad new <project>/<object>        start a design from the template (makes the project if needed)
  cad new <project>                 a project: its project.json [--title …] [--description …] [--material PLA] [--printer x1c]
  cad new <project>/<assembly> --assembly   an empty assembly that checks [--title …] (makes the project if needed); with
                                    --frame box|portal|table|gantry|shelf --inside 300,300,350 (or --outside) --profile <set>
                                    [--join blind] [--fitting printed] [--estimate] [--feet levelling] [--caps false]: a generated frame`,
  },
  {
    name: 'coupons',
    group: 'design',
    usage: '',
    options: ['json'],
    help: `  cad coupons                       the kit's test prints as projects/coupons: the fixings, holds and slot coupons, and
                                    MEASURE.md, which says how to read each and the cad measured command that writes it back`,
  },
  {
    name: 'import-kle',
    group: 'design',
    usage: '<layout.json> <project>/<name>',
    options: ['force'],
    // (no --json: it writes a layout and says so in words, issue #505)
    help: `  cad import-kle <file> <project>/<name>   a keyboard layout from keyboard-layout-editor.com, into layouts/`,
  },
  {
    name: 'clone',
    group: 'design',
    usage: '<board.kicad_pcb | GitHub link> <name>',
    options: ['source', 'licence', 'license', 'force', 'no-models'],
    help: `  cad clone <board.kicad_pcb | GitHub link> <name>   a published circuit board into rules/<name>.json, to redraw by rules [--source, --licence]`,
  },
  {
    name: 'agents',
    group: 'design',
    usage: '[topic]',
    options: ['force', 'list', 'json'],
    help: `  cad agents [topic]                AGENTS.md: how an AI agent should design in this workspace; with a topic (frames, gears,
                                    boards…), its note into agents/ [--list: the topics] [--force: over one edited here]`,
  },
  {
    name: 'trust',
    group: 'design',
    usage: '',
    options: ['json'],
    help: `  cad trust                         allow what this workspace's cad.config.json asks (no sandbox, its own targets)`,
  },
  {
    name: 'rules',
    group: 'design',
    usage: '<project>/<object> [--all]',
    min: 1,
    clash: true,
    options: ['all', 'json', 'set'],
    help: `  cad rules <project>/<object>      every variable and each rule it reads: value, the rule behind it, its source
                                    [--all: every rule of the sets it uses too]`,
  },
  {
    name: 'rules check',
    group: 'design',
    usage: '[set …]',
    options: ['json'],
    help: `  cad rules check [set …]           rule sets held to what makes them traceable (exit 1 on a failure) [--json]; notes,
                                    never failures: an alias in "interface", what the kit's set has that your copy lacks or
                                    has newer, and a copy that is the kit's word for word`,
  },
  {
    name: 'rules update',
    group: 'design',
    usage: '<set>',
    options: ['dry-run', 'json'],
    dryRun: true,
    help: `  cad rules update <set>            your copy in rules/ brought up to the kit's: its newer figures and new rules, keeping
                                    your measured figures, those you checked since, and rules of your own [--dry-run] [--json]`,
  },
  {
    name: 'rules list',
    group: 'design',
    usage: '[word]',
    options: ['part', 'json'],
    help: `  cad rules list [word]             the rule sets there are, yours in rules/ and the kit's: name, part, what each is, its rules
                                    by kind; a word keeps those with it in their name, part or description [--part motor] [--json]`,
  },
  {
    name: 'rules find',
    group: 'design',
    usage: '<word>',
    options: ['part', 'json'],
    help: `  cad rules find <word>             the same, for a word: cad rules find nema --part motor`,
  },
  {
    name: 'rules draw',
    group: 'design',
    usage: '<set>',
    options: ['out'], // (no --json: a drawing to look at, issue #505)
    help: `  cad rules draw <set>              a dimension drawing of what a set says a part mounts by, .preview/rules/<set>.svg, to
                                    compare with its datasheet [--out file]`,
  },
  {
    name: 'rules draft',
    group: 'design',
    usage: '<name> --from <file.pdf>, or profile|slot|slot_nut|printer <name>',
    options: ['from', 'force', 'json'],
    help: `  cad rules draft <name> --from <file.pdf>   the figures in a datasheet's text, into rules/<name>.json for you to name and
                                    check (all kind estimate). For a PDF with text in it: a part's sheet (a motor, a bearing, a
                                    profile) or a plastic's (MPa, GPa, °C, g/cm³, mm/s, %; a figure ± its spread, or a range
                                    190-230, gets that range). GPa and kPa are written as MPa, Ω as ohm. A scanned sheet has
                                    no text to read
  cad rules draft profile|slot|slot_nut <name>   every field a beam's profile, a slot family or a slot nut has, to fill from its sheet
  cad rules draft printer <name>    a printer of your own, rules/<name>.json: the X1C's rules, every figure an estimate to
                                    set from your printer's specification and the coupons (docs/guides/your-printer.md)`,
  },
  {
    name: 'values',
    group: 'design',
    usage: '<project>/<object> [names…]',
    min: 1,
    clash: true,
    options: ['json', 'set'],
    help: `  cad values <project>/<object> [names…]   the object's variables, resolved [--json]`,
  },
  {
    name: 'set',
    group: 'design',
    usage: '<project>/<object> name=value …, <project>/<assembly> <address>=<value> …, or <project> field=value …',
    min: 1,
    clash: true,
    options: [...EDIT, 'unit', 'rule', 'label', 'new'],
    dryRun: true,
    help: `  cad set <project>/<object> name=value …   change variables, keeping the file's layout [--unit, --rule, --label, --new to add one] [--dry-run]
  cad set <project>/<assembly> <address>=<value> …   change an assembly's fields: an entry's by its id or place (x1.at=[0,0,20],
                                    joins.3.kind=bracket), or its own (title=…, frame.join.fitting=printed, frame.inside=[300,300,400]);
                                    a value is JSON, a [list, of, names] or text
  cad set <project> field=value …   change a project's own fields: title, description, material, printer, filaments.<name>.slot`,
  },
  {
    name: 'add',
    group: 'design',
    usage:
      'fit|joint|item|beam|loop|pose|fasten|join|guide|load|wire <project>/<assembly> --key value … [field=value …]',
    min: 2,
    clash: true,
    options: [
      ...EDIT,
      'a',
      'b',
      'min',
      'max',
      'poses',
      'note',
      'label',
      'id',
      'type',
      'parent',
      'child',
      'follow',
      'value',
      'ratio',
      'profile',
      'length',
      'material',
      'from',
      'to',
      'roll',
      'at',
      'rotate',
      'object',
      'assembly',
      'variant',
      'set',
      'name',
      'joint',
      'mass',
      'torque',
      'screw',
      'through',
      'into',
      'holes',
      'nut',
      'washer',
      'from-fits',
      'kind',
      'fitting',
    ],
    dryRun: true,
    help: `  cad add fit|joint|item|beam|loop|pose|guide|load|wire <project>/<assembly> --a … --b … --min … [field=value …]
                                    add to an assembly, keeping its layout; any field as field=value (motor.model=nema17);
                                    a pose by its name, --name open or id=open, then its joints' values (hinge=90)
  cad add fasten <project>/<assembly> --screw "M3 cap" --through bracket --into base --at bracket.h1,bracket.h2
                                    a screwed joint (or --holes bracket.body for the part's own holes) [--nut [hex|square|lock]]
                                    [--washer] [--length 12] [--torque 0.5] [--note …]
  cad add fasten <project>/<assembly> --from-fits   a fasten in place of a holes fit and a fit that fastens the same parts
                                    (the screw read from them, or --screw "M2 cap")
  cad add join <project>/<assembly> --kind blind --a y1.a --b x1.back@120   two beams joined: the end of a against b's face
                                    [--screw "M5 button"] [--fitting printed|<bought set>] [--note …]`,
  },
  {
    name: 'move',
    group: 'design',
    usage: '<project>/<assembly> <id> --at x,y,z | --to <address> [--rotate x,y,z] [--dry-run]',
    min: 1,
    clash: true,
    options: [...EDIT, 'at', 'to', 'rotate'],
    dryRun: true,
    help: `  cad move <project>/<assembly> <id> --at x,y,z | --to x1.top@50% [--rotate 0,0,90]   move an item (a beam by its ends
                                    moves both) or a guide (--to x3.top, --at 100 along it)`,
  },
  {
    name: 'remove',
    group: 'design',
    usage:
      '<project>/<assembly> <id | list.n | id.field> [--with-refs] [--dry-run], or <project>/<object> <variable> [--dry-run]',
    min: 1,
    clash: true,
    options: [...EDIT, 'with-refs'],
    dryRun: true,
    help: `  cad remove <project>/<assembly> <id | list.n | id.field>   take an entry or a field out; refused, naming them, while other
                                    entries name it, unless --with-refs takes them out too
  cad remove <project>/<object> <variable>   take a variable out of an object; refused, naming them, while anything reads it
  Every edit (new, set, add, move, remove): checked against the schema and what it could break before it is written,
  refused by name with nothing written; --dry-run shows it without writing (also add fasten --from-fits, frame --expand and
  frame --size --write; any other command refuses --dry-run); --json says what changed, and the checks`,
  },
  {
    name: 'why',
    group: 'design',
    usage: '<project>/<object>.<variable>',
    min: 1,
    clash: true,
    options: ['json', 'depth'],
    help: `  cad why <project>/<object>.<name>  what a value reads, down to the rules and their sources [--json] [--depth N:
                                    how many levels down, 0 for the value alone]`,
  },
  {
    name: 'check',
    group: 'design',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: ['json', ...DESIGN, 'sweep', 'steps', 'fails'],
    help: `  cad check <project>/<object>      raw numbers in the design, then printability (exit 1 on a failure), ending with a
                                    tally [--json: findings as data] [--fails: only the warnings and failures]`,
  },
  {
    name: 'preview',
    group: 'design',
    usage: '<project>/<object>, or <project>/problems/<problem>',
    min: 1,
    clash: true,
    options: [...DESIGN, 'explode', 'check', ...WATCH],
    help: `  cad preview <project>/<object>    six views as a PNG in .preview/ (prints the path); an assembly with a motor also gets
                                    its curve and its train as SVGs, and --check labels the torque at each joint it drives
  cad preview <project>/problems/<problem>  a problem's result and its run, step by step, as a page that needs no
                                    server (or the run live, with --watch [port], and --allow-host as for cad optimise)`,
  },
  {
    name: 'animate',
    group: 'design',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: [...DESIGN, 'turns'], // (no --json: pictures and a page to play, issue #505)
    help: `  cad animate <project>/<object>    a lamina mechanism's sequence, or an assembly's gait, start to finish, in .preview/: an animated SVG, the
                                    data (shapes, forces, energies, strains each frame, JSON) and a page that plays it; an
                                    assembly with a motor or gears: the drive turning them, cut across the shafts [--turns n]`,
  },
  {
    name: 'optimise',
    also: ['optimize'],
    group: 'design',
    usage: '<project>/<problem>',
    min: 1,
    clash: true,
    options: WATCH,
    help: `  cad optimise <project>/<problem>  the stiffest layout for a problem in the project's problems/ (name:variant for a
                                    variant): a picture in .preview/, the result kept for designs [--fresh] [--json]
                                    [--watch [port]: a live view of it at http://127.0.0.1:8090/, with a stop button]
                                    [--allow-host <name>: open the live view by that name too, a Tailscale name say];
                                    each run is kept to watch again: <problem>-run.html in .preview/`,
  },
  {
    name: 'export',
    group: 'design',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: ['json', ...DESIGN, 'stl', 'open'],
    help: `  cad export <project>/<object>     a 3MF for Bambu Studio in exports/ (any slicer opens it), centred on the bed, its
                                    material named [--stl: an STL instead, for PrusaSlicer, Cura and the like]
                                    [--open: open it in Bambu Studio]`,
  },
  {
    name: 'show',
    group: 'design',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: [...DESIGN, 'ttl', ...LINK, 'json'],
    help: `  cad show <project>/<object>       the model on display through your show target, with its rules [--ttl 10m]`,
  },
  {
    name: 'link',
    group: 'design',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: [...DESIGN, ...LINK, 'json'],
    help: `  cad link <project>/<object>       links to open the model in a browser, and to download its STL or 3MF
                                    [--md: one labelled Markdown link, for chat (the page downloads any parts): short unless --long]
                                    [--short: the model's data in a secret GitHub Gist, so links are ~80 characters]
                                    [--no-rules: leave out the Rules panel's list of values and their sources]
                                    [--steps file.steps.json | --no-steps: the drawing a machine's link carries, by default the newest cad plot wrote]
  Assemblies with joints: check checks every pose; --pose <name> picks one (check, preview, show, link)
                                    [--sweep [joint]: move each joint (or one) through its range, looking for collisions]
                                    [--steps 24: how many steps a sweep takes]`,
  },

  {
    name: 'status',
    group: 'versions',
    usage: '[project]',
    options: ['json'],
    help: `  cad status [project]              each object's version, and whether it has changes since its last release
                                    (and, on a line of their own, the designs in objects/ that project.json does not list)`,
  },
  {
    name: 'release',
    group: 'versions',
    usage: '<project>[/<object>] -m "what changed"',
    min: 1,
    clash: true,
    options: ['m', 'bump', 'force', 'dry-run', 'push', 'trailer', 'all', 'json'],
    dryRun: true,
    help: `  cad release <project>/<object> -m "what changed" [--bump major|minor|patch] [--dry-run] [--push]
      check it, compare with the last release, suggest the bump, then commit, tag and log it in CHANGELOG.md
  cad release <project> -m "…"      a project release: records the version of each object
  cad release <project> --all -m "…"   release every object that changed (each with this message), then the project`,
  },
  {
    name: 'history',
    group: 'versions',
    usage: '<project>[/<object>]',
    clash: true,
    options: ['json'],
    help: `  cad history <project>[/<object>]  releases, with what changed and what was printed (cad history alone: the figures
                                    written with no assembly)`,
  },
  {
    name: 'diff',
    group: 'versions',
    usage: '<project>/<object> <from> [<to>]',
    min: 1,
    clash: true,
    options: ['json'],
    help: `  cad diff <project>/<object> <from> [<to>]   what changed between two releases (or a release and now)`,
  },
  {
    name: 'printed',
    group: 'versions',
    usage: '<project>/<object> --result ok|failed',
    min: 1,
    clash: true,
    options: ['result', 'note', 'material', 'version', 'set', 'json'],
    help: `  cad printed <project>/<object> --result ok|failed [--note "…"] [--material PETG] [--version 0.1.0]`,
  },

  {
    name: 'machine',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json'],
    hint: { set: asFiled },
    help: `  cad machine <project>/<assembly>  the machine as plain data: axes, steps, limits, homing, the task, in exports/`,
  },
  {
    name: 'plot',
    group: 'build',
    usage: '<project>/<assembly> [<drawing.svg>]',
    min: 1,
    clash: true,
    options: ['json', 'calibrate', 'tol', 'cycles', 'period', 'pose'],
    hint: { set: asFiled },
    help: `  cad plot <project>/<assembly> <drawing.svg>   plans a drawing on the machine: a step file in exports/, an animation in
                                    .preview/, and any stroke refused [--calibrate: the calibration drawing] [--tol 0.1] [--json]
  cad plot <project>/<assembly>     on an assembly with a gait: its cycle as a step file in exports/ for the streamer, from a pose and
                                    back to it, and a picture of each axis through the run in .preview/ [--cycles 3] [--period s] [--pose <start>] [--json]`,
  },
  {
    name: 'order',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'preview'],
    hint: { set: asFiled },
    help: `  cad order <project>/<assembly>    the order it goes together in, each step with its fasteners; a frame from bars to square: cut, drill, sides built flat, nuts to load, joins with their torque, diagonals [--preview: an exploded picture of each step in .preview/]`,
  },
  {
    name: 'plates',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'gap', 'no-jigs'],
    hint: { set: asFiled },
    help: `  cad plates <project>/<assembly>   every printed part on beds, by material and filament, spaced by the first-layer rule: written as plate assemblies and checked; a changed part re-packs only its plate; a frame's jigs on plates of their own [--gap mm] [--no-jigs] [--json]`,
  },
  {
    name: 'kit',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'pictures'],
    hint: { set: asFiled },
    help: `  cad kit <project>/<assembly>      the folder to build it from without the model, in exports/: README.md (checks, what to buy and print, cut list, drilling, the build step by step), buy.csv, the plates' 3MFs, the jigs, each beam's sheet [--pictures] [--json]`,
  },
  {
    name: 'list',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'set'],
    help: `  cad list <project>/<assembly>     what it takes to build: bought parts by set, the beams' cut list and bars to buy, every screw, nut and insert in packs, wire, printed parts in grams [--json]`,
  },
  {
    name: 'frame',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'expand', 'size', 'write', 'dry-run'],
    dryRun: (o) => !!(o.expand || (o.size && o.write)),
    hint: { set: asFiled },
    help: `  cad frame <project>/<assembly>    a generated frame ("frame": { "kind": "box", "inside": [..] }): its size, its beams by length, its joins and ends
                                     --expand: written into the assembly as its beams, joins and end fittings, to edit by hand [--json] [--dry-run]
                                     --size: any frame's beams, by group, each given the lightest profile from frame.size.profiles that meets
                                     its limits, as a table naming the limit that set each; --write writes the profiles in [--json] [--dry-run]`,
  },
  {
    name: 'beams',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'set', 'jigs', 'preview'],
    help: `  cad beams <project>/<assembly>    a cut-and-drill sheet for each mark of beam (beams that are the same share one), to scale, written to exports/ [--json]
                                     --jigs: the jigs its beams take, as a plate in exports/ (a drill guide per distinct hole across a beam, a tap
                                     guide per tapped end, a cut-length stop per length, a squaring corner per square join), each marked with its beam [--preview]`,
  },
  {
    name: 'wires',
    group: 'build',
    usage: '<project>/<assembly>',
    min: 1,
    clash: true,
    options: ['json', 'set', 'out'],
    help: `  cad wires <project>/<assembly>    the wiring sheet: each wire's length, gauge and ends, written to exports/ [--out wiring.md] [--json]`,
  },
  {
    name: 'measured',
    group: 'build',
    usage: '[<project>/<assembly>] <name>=<value> …, or --export',
    clash: true,
    options: ['json', 'export', 'table', 'out', 'strike', 'unit', 'source', 'rule', 'force'],
    hint: { set: asFiled },
    help: `  cad measured <project>/<assembly> <name>=<value> …   a measurement, where the estimate was: a rule (x1c.press=0.08) or a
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
                                    caliper goes in your copy of its set (slot-8.opening=8.1), checked as a slot`,
  },
  {
    name: 'measure',
    group: 'build',
    usage:
      '<model.stl|model.3mf> [--along x] [--at 10,50] [--line 0.6,2.5] [--rules <name> --source <url>], or <beam.stl|3mf|section.dxf> --profile <name>',
    options: [
      'along',
      'at',
      'line',
      'rules',
      'source',
      'licence',
      'license',
      'force',
      'no-pictures',
      'profile',
      'tol',
      'json',
    ],
    help: `  cad measure <model.stl|3mf>       a model from elsewhere, measured: size, the stretches along its length with the same
                                    cross-section, and each section's shape, with a drawing in .preview/measure/
                                    [--along x|y|z] [--at 10,50: sections there too] [--line 0.6,2.5;4.6,2.5: where lines
                                    along it are inside] [--rules <name> --source <url> --licence "…": draft rules]
  cad measure <beam.stl|3mf|section.dxf> --profile <name>   a beam's profile from a model of it, or a DXF of its
                                    section: its outline to rules/outlines/<name>.json, its slots (opening, lip, width,
                                    depth) and bores as a draft profile set, each slot matched to a known slot family or
                                    drafted as a new one, and a drawing of what was found [--source <url> --licence "…"]
                                    [--tol 0.1: how close a slot must be to a family, mm] [--along x|y|z] [--force]`,
  },
  {
    name: 'match',
    group: 'build',
    usage: '<project>/<object> <model.stl|model.3mf>',
    min: 1,
    clash: true,
    options: ['set', 'part', 'tol', 'place', 'at', 'samples', 'no-pictures', 'json'],
    help: `  cad match <project>/<object> <model.stl|3mf>   how closely the design matches a model: both ways, signed, with the
                                    worst places and sections through them [--tol 0.2 (default: the printer's fit)]
                                    [--place "rz90 t1,2,3": how to lay the model over the design, else it is fitted]
                                    [--at 10,50: sections there too] [--samples 20000]
  --no-pictures                     measure, match: the report only, no drawings (no Chrome needed)`,
  },

  {
    name: 'variants',
    group: 'variants',
    usage: '<project>/<object>',
    min: 1,
    clash: true,
    options: ['json'],
    help: `  cad variants <project>/<object>   the object's variants: named sets of inputs, built as <project>/<object>:<variant>`,
  },
  {
    name: 'compare',
    group: 'variants',
    usage: '<project>/<object> <a> <b>',
    min: 1,
    clash: true,
    options: ['set', 'json'],
    help: `  cad compare <project>/<object> <a> <b>   two variants (or releases, 1.2.0) side by side in one preview`,
  },
  {
    name: 'help',
    group: 'variants',
    usage: '[command]',
    options: [],
    help: `  cad help [command]                this, or one command's forms and every option it takes`,
  },
];

const HEAD = 'cad: JSCAD designs you can trace, check, share and print (rulecad)';
const FOOT = `  <project>/<object>:<variant>      any command works on a variant: cad export keyboard/keycap:legend-f

  <project>/<object>@<version>      any command but release works on a release: cad export keyboard/keycap@0.1.0
  --set name=value,name=value       change variables that have a tweak range (check, preview, export, show, link, and
                                    the commands that read a design's values)
  --set item.name=value             on an assembly: that item's variable (check, preview, export, show, link, list), or
                                    item.item.name inside an item that is an assembly itself
  --part <name>                     only that part (check, preview, export, link): e.g. --part cap
  --explode                         preview: parts moved apart, so each can be seen
  --trailer "Co-Authored-By: …"     added to release commits (for agents)
  An option a command does not take is refused by name: cad help <command> lists those it takes
  cad --version                     this tool's version`;

/** Every command word, aliases with them (for the did-you-mean). */
export const NAMES = [...new Set(COMMANDS.flatMap((r) => [r.name.split(' ')[0], ...(r.also || [])]))];

/** The row of a command line's words (its first two, for a form such as `rules update`), or undefined. @param {string[]} pos */
export function rowOf(pos) {
  const [a, b] = pos,
    two = COMMANDS.find((r) => r.name === `${a} ${b}`);
  return two || COMMANDS.find((r) => r.name === a || (r.also || []).includes(a));
}

/** `cad help`: every row's lines, in groups, then what holds for every command. */
export function helpText() {
  const groups = [...new Set(COMMANDS.map((r) => r.group))];
  return [
    HEAD,
    '',
    ...groups.flatMap((g) => [...COMMANDS.filter((r) => r.group === g).map((r) => r.help), '']),
    FOOT,
    `  --json                            the answer as data; ${jsonText()}`,
  ].join('\n');
}

/** The commands that answer with data (--json), in words: those whose rows name it; every other refuses it. */
export function jsonText() {
  const no = COMMANDS.filter((r) => !r.options.includes('json')).map((r) => r.name);
  return `every command but cad ${no.slice(0, -1).join(', ')} and ${no.at(-1)} takes it: those answer in words`;
}

// An option as cad help <command> names it: --json, --bump <value>, --sweep [value], -m <value>
const shown = (k) => {
  const d = OPTIONS[k],
    name = k === 'm' ? '-m' : `--${k}`;
  return d.kind === 'flag' ? name : d.kind === 'optional' ? `${name} [value]` : `${name} <value>`;
};

/** `cad help <command>`: each of its forms, and the options it takes. @param {string} word */
export function commandHelp(word) {
  const rows = COMMANDS.filter((r) => r.name.split(' ')[0] === word || (r.also || []).includes(word));
  if (!rows.length) {
    const guess = near(word, NAMES);
    throw new CadError(
      'command.unknown',
      `no command "${word}"${guess ? ` (did you mean "${guess}"?)` : ''}: cad help lists them`,
    );
  }
  return rows
    .flatMap((r) => [
      r.help,
      `  usage: cad ${r.name} ${r.usage}`.trimEnd(),
      `  takes: ${
        [
          ...r.options.map(
            (k) => `${shown(k)}${OPTIONS[k].about && SHARED.includes(k) ? ` (${OPTIONS[k].about})` : ''}`,
          ),
        ].join(', ') || 'no options'
      }${r.options.includes('json') ? '' : '; it answers in words, and refuses --json'}${typeof r.dryRun === 'function' ? `; --dry-run only as ${dryRunForms(r)}` : ''}`,
      '',
    ])
    .join('\n')
    .trimEnd();
}

// Where a form takes --dry-run only with other options (cad frame --expand, or --size --write)
const dryRunForms = (r) => (r.name === 'frame' ? 'frame --expand and frame --size --write' : r.name);

/** The commands that take --dry-run, in words: cad new, set, add, …, frame --expand and frame --size --write */
export function dryRunsText() {
  const names = COMMANDS.filter((r) => r.dryRun).map((r) => (typeof r.dryRun === 'function' ? dryRunForms(r) : r.name));
  return `the commands that take one are cad ${names.join(', ')}`;
}

// What cad says of an option the command does not take
function notTaken(row, k, o, pos) {
  const cmd = row.name,
    name = k === 'm' ? '-m' : `--${k}`;
  if (k === 'dry-run')
    return `cad ${cmd}${o.size ? ' --size' : ''} takes no --dry-run, so nothing is run: ${dryRunsText()}`;
  if (row.hint?.[k]) return row.hint[k](cmd, pos[cmd.split(' ').length] ?? `<project>/<assembly>`);
  const others = COMMANDS.filter((r) => r.options.includes(k)).map((r) => `cad ${r.name}`),
    own = row.options;
  // (--json where a command answers in words: what it does instead, so a program knows not to wait for data)
  if (k === 'json') return `cad ${cmd} takes no --json: it answers in words, never data (--json: ${jsonText()})`;
  const whose = others.length
    ? ` (${others.length > 3 ? `${others.slice(0, 3).join(', ')} and others` : others.join(' and ')} ${others.length > 1 ? 'take' : 'takes'} it)`
    : '';
  return `cad ${cmd} takes no ${name}${whose}: ${own.length ? `it takes ${own.map((x) => (x === 'm' ? '-m' : `--${x}`)).join(', ')} (cad help ${cmd.split(' ')[0]} says what each does)` : 'it takes no options'}`;
}

/**
 * A command line read against the table: its row, its words (the command's first) and its options, each read once by
 * its kind. A word that is no command, an option no command takes (or one written with one dash, -x: only -m is), one
 * this command does not take, an option with no value where it needs one (or a flag given one: --json=yes), and
 * --dry-run where the command would pass it over are each refused by name, with a code
 * (command.unknown, option.unknown, option.not-taken, option.value). Words and options may come in any order: cad
 * check --json keyboard/case. An option's value follows it, or is joined to it by an =: --bump minor, --bump=minor.
 * @param {string[]} args the command line after `cad`
 * @returns {{ row: Row, cmd: string, pos: string[], o: Record<string, any> }}
 */
export function parse(args) {
  const { pos, o, given, valued } = read(args),
    word = pos[0],
    row = word === undefined ? undefined : rowOf(pos);
  if (!row) {
    const guess = word === undefined ? null : near(word, NAMES);
    throw new CadError(
      'command.unknown',
      `no command "${word ?? args[0]}"${guess ? ` (did you mean "${guess}"?)` : ''}: cad help lists them`,
    );
  }
  for (const k of given) {
    const dash = /^-[^-]/.test(k), // (a word of one dash, -x, as it was given)
      name = dash ? k : k === 'm' ? '-m' : `--${k}`;
    if (dash || !OPTIONS[k]) {
      const bare = dash ? k.slice(1) : k,
        guess =
          dash && OPTIONS[bare] ? bare : (near(bare, row.options) ?? (dash ? null : near(bare, Object.keys(OPTIONS))));
      throw new CadError(
        'option.unknown',
        `no option ${name}${guess ? ` (did you mean --${guess}?)` : ''}: cad help ${row.name.split(' ')[0]} lists the options of cad ${row.name}`,
      );
    }
    if (!takes(row, k)) throw new CadError('option.not-taken', notTaken(row, k, o, pos));
    if (valued.has(k))
      throw new CadError('option.value', `${name} takes no value: give it alone (got ${valued.get(k)})`);
    if (OPTIONS[k].kind === 'value' && !OPTIONS[k].many && o[k] === undefined)
      throw new CadError('option.value', `${name} needs a value after it`);
  }
  if (o['dry-run'] && typeof row.dryRun === 'function' && !row.dryRun(o))
    throw new CadError('option.not-taken', notTaken(row, 'dry-run', o, pos));
  return { row, cmd: word, pos, o };
}

// The words and options of a command line, each option read by its kind (the first of one given twice; each of one
// taken many times), and every option's name as given, known or not, to be checked once the command is known. An
// option's value may be joined to it by an = (--bump=minor is --bump minor), for every option that takes one; a flag
// given one that way is noted in `valued`, to be refused by name
function read(args) {
  const pos = [],
    o = {},
    given = [],
    valued = new Map();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    // one dash and a letter, as -x or -json: no option but -m is written so (refused once the command is known)
    if (/^-[a-z]/i.test(a) && a !== '-m') {
      given.push(a);
      continue;
    }
    if (!a.startsWith('--') && a !== '-m') {
      pos.push(a);
      continue;
    }
    const eq = a === '-m' ? -1 : a.indexOf('='),
      k = a === '-m' ? 'm' : a.slice(2, eq < 0 ? undefined : eq),
      joined = eq < 0 ? undefined : a.slice(eq + 1), // (the value written onto the option: --bump=minor)
      d = OPTIONS[k],
      next = args[i + 1];
    given.push(k);
    if (!d) continue; // (refused once the command is known: its own options are the ones to guess from)
    if (d.kind === 'flag' && joined !== undefined) valued.set(k, a);
    // a value is the word after it, unless that is an option; after an optional value, a field=value is a field to
    // set and a name with a / in it (or a \, a path on Windows) is what the command is about (cad check --sweep
    // home/lidded-box), not its value
    const takesNext =
      joined === undefined &&
      d.kind !== 'flag' &&
      !!next &&
      !next.startsWith('--') &&
      !(d.kind === 'optional' && /[=/\\]/.test(next));
    const none = d.kind === 'value' ? undefined : true; // (no value where one is needed: refused)
    const v = takesNext ? next : d.kind !== 'flag' && joined ? joined : none;
    if (takesNext) i++;
    if (d.many) (o[k] ??= []).push(v);
    else if (!Object.hasOwn(o, k)) o[k] = v;
  }
  return { pos, o, given, valued };
}
