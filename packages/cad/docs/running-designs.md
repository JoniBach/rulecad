# How designs run: the library, engines and the sandbox

Part of [the `cad` reference](../README.md): the core as a library, the two geometry engines, and how a design is kept
to making shapes.

<!-- contents -->
**Contents**

- [Hosts](#hosts)
  - [cad's core in a browser](#cads-core-in-a-browser)
- [Status, releases and links as a library](#status-releases-and-links-as-a-library)
- [Checks as a library](#checks-as-a-library)
- [Engines](#engines)
- [Sandbox](#sandbox)
  - [Reading files](#reading-files)
  - [Links out of the workspace](#links-out-of-the-workspace)
  - [What comes back](#what-comes-back)
  - [Limits](#limits)
  - [Boards in the sandbox](#boards-in-the-sandbox)
- [Trust, asked once](#trust-asked-once)
- [Programs cad starts](#programs-cad-starts)
<!-- /contents -->

## Hosts

The core (resolve, build, check, edit) reads and writes through a host (`lib/host.mjs`), and that module uses nothing
of Node's, so the core loads in a browser too (below).

Node's host, `nodeHost` (`lib/host-node.mjs`, imported from `@rulecad/cad/host-node`), is Node's file system, with what
only Node can do for a build: the sandbox a design runs in, loading a trusted design in the tool's own process, and
finding the kit's packages where npm put them. It is the
host in Node unless another is set, as package.json's `"imports"` lead `#default-host` there in Node (a browser's
bundler takes `lib/web/no-host.mjs`, a host with no files, in its place).

`memoryHost(files, { root, outside })` is a workspace in memory, which reads what is not in it (the tool's own
packages, the kit's rule sets) through `outside`: Node's file system in Node unless said.

`useHost(h)` switches the process's host; a workspace opened with its own host (`openWorkspace(root, host)`, see A
workspace in a program in the README) uses that one, so two workspaces never share one.

A host given in part (`useHost({ name: 'editor', writeText })`) takes what it leaves out from the default host, but
never Node's ways to run, load or hash a design from the disc (`runDesign`, `runMemoryDesign`, `loadModule`,
`importsOf`, `hashFile`) unless it reads files as Node's host does: a host that reads a workspace of its own has no
sandbox until it is given one, and runs a design only when the caller trusts it (`build(d, {}, { trusted: true })`).
So the sandbox never runs the design file on the disc in place of the text a host holds.

Nor is such a host named `node`, the name the core gives Node's file system with its trust list: it is `custom` unless
it names itself.

### cad's core in a browser

The core set, `@rulecad/cad/host`, `/workspace`, `/design`, `/schema`, `/edit`, `/explain` and `/links`, loads in a
browser through a bundler (esbuild, Vite, Rollup: any that reads a package's `"imports"` with the `browser`
condition). Each of Node's modules the core names is a `#` import there: in Node it is Node's own, and in a browser a
stand-in in `lib/web/` that does the same without Node (paths, hashes) or refuses, saying it needs Node (the disc,
threads, programs, the sandbox, the board engine).

`packages/cad/test/browser-core.test.mjs` bundles the set and fails on any of Node's modules in it, and
`test/cad-core.browser.mjs` builds the template's box in headless Chrome.

A page holds its files in memory: the workspace in one memory host, and the kit's files the core reads (the rule sets
of `@rulecad/rules`, cad's `schemas/` and `templates/`, and cad's `build-digest.json`, which its package holds) in
another, at `/node_modules/<package>/<file>`, given as the workspace's `outside`. The page's import map names
`@jscad/modeling` (and `manifold-3d`, for a workspace whose engine is Manifold), which the designs import too. A page
has no sandbox: its host has no `runDesign`, so a design is built there only when the page trusts it.

<!-- no-run: it is a page's script, bundled for a browser, with the kit's files fetched into memory -->
```js
import { memoryHost } from '@rulecad/cad/host';
import { openWorkspace } from '@rulecad/cad/workspace';
import { locate, build } from '@rulecad/cad/design';

const { kit, workspace } = await (await fetch('/files.json')).json(); // { path: text } of each
const outside = memoryHost(kit, { root: '/node_modules' });
const w = openWorkspace('/ws', memoryHost(workspace, { root: '/ws', outside }));
const d = locate('home/box', { workspace: w });
const b = await w.run(() => build(d, {}, { trusted: true })); // only a design the page trusts
```

Run each call in the workspace (`w.run`, or a function's `workspace` option), or set its host with `useHost`: outside
both, the core reads the page's default host, which holds nothing. Boards, optimisation and the finite elements'
threads need Node and are refused in a page.

The model-link building (`lib/links.mjs`) and the joints' data for the page (`motionData`) are in the library too, so
other programs make the same links without the CLI: `import { memoryHost, useHost } from '@rulecad/cad/host'`
(`nodeHost` from `@rulecad/cad/host-node`), and likewise `/design`, `/assembly`, `/links`, `/edit`, `/explain`, `/schema`, `/errors`, `/optimise`, `/rules`,
`/workspace`, `/versions`, `/layout`, `/preview`, `/targets`, `/threemf`, `/check`, `/status`, `/releases`.

The edits (`@rulecad/cad/edit`: `setVariables`, `newObject`, `addToAssembly` and the rest) read and write through the
host too, so they run on a workspace in memory. On Node's file system a design file is still never written through a
link.

## Status, releases and links as a library

What `cad status`, `cad diff`, `cad release`, `cad history` and `cad link` work out is returned as data by functions
the command prints, so a program gets it without running the command:

- `@rulecad/cad/status`: `status(project?)` gives `{ workspace, projects: [{ project, version, objects: [{ name, last,
  kind, reasons }], unlisted }] }`.
  - `kind` is `first` for an object never released, `null` when it is up to date, else the release its changes need.
  - `unlisted` is the designs in the project's `objects/` that its `project.json` does not name, which `cad status`
    prints on a line of their own, `not listed in project.json`; `unlisted(project, listed)` gives those alone.
  - `since(d)` gives one object's `{ last, kind, reasons }`; `diff(d, from, to?)` compares two releases, or one with
    the object now; `projects()` lists the workspace's projects.
- `@rulecad/cad/releases`: `release(ref, { message, bump, force, dryRun, push, trailer, all }, { onPlan, onTagged })`
  releases an object or a project (a git commit and a tag each) and gives `{ releases: [{ tag, kind, from, reasons,
  objects?, tagged, pushed }] }`; `onPlan` and `onTagged` are told of each release as it goes. `history(ref)` gives an
  object's releases (with the prints logged of each) and what is unreleased, or a project's releases.
- `@rulecad/cad/links`: `link(ref, { set, noRules, target })` builds an object and gives its links (`{ view, stl, 3mf,
  src, size, title, version }`). `objectLink(d, b, set, options)` and `assemblyLink(s, options)` do the same for what
  is built already, `shortLink(l)` makes a link short through the workspace's shorten target, and
  `linkTarget({ md, long, short })` says whether `cad link` would.

A workspace in memory keeps no git, so there each object is unreleased.

<!-- no-run: it reads a cad workspace that holds an object home/box, so it runs in one, not in a folder of its own -->
```js
import { status } from '@rulecad/cad/status';
import { link } from '@rulecad/cad/links';
const { projects } = await status();
const { view } = await link('home/box');
```

## Checks as a library

What `cad check` finds is put together in one place, `@rulecad/cad/check`. The command uses it for an object, a board
and an assembly, and `cad release` uses it to decide whether a release may go ahead (it is refused on any finding that
fails).

A program gets the same findings without running the command:

- `checkObject(d, b, { set })`, given an object as `locate` finds it and `build` builds it (`@rulecad/cad/design`);
- `checkAssembly(s, { pose, sweep })`, given an assembly as `buildAssembly` builds it (`@rulecad/cad/assembly`).

Each gives `{ about, findings }`, what `cad check --json` prints. `about` is the rest of what it prints: the object or
assembly, its title and version. The command adds `format`, `command`, `subject` and `kind`, gives an assembly's
`kind` as `assemblyKind`, and a finding's box-shaped `at` as `box` ([What `--json`
answers](../README.md#what---json-answers)).

They print nothing; an object's analyses write their reports next to the previews, as `cad check` does.

<!-- no-run: it reads a cad workspace that holds an object home/box, so it runs in one, not in a folder of its own -->
```js
import { locate, build } from '@rulecad/cad/design';
import { checkObject } from '@rulecad/cad/check';
const d = locate('home/box');
const { about, findings } = await checkObject(d, await build(d, {}));
```

Each of these subpaths ships its types (a `.d.mts` beside each module), so an editor shows what a function takes and
gives, and a TypeScript program is checked against them. A finding is the kit's one `Finding` type:

```ts
import { buildAssembly } from '@rulecad/cad/assembly';
import { checkAssembly } from '@rulecad/cad/check';
import type { Finding } from '@rulecad/cad/check';

const s = await buildAssembly('home/hinge');
const { findings } = await checkAssembly(s, { sweep: true });
const faults: Finding[] = findings.filter((f) => f.level === 'warn' || f.level === 'fail');
console.log(faults.map((f) => `${f.code ?? ''} ${f.text}`).join('\n'));
```

## Engines

Designs get `v.ops` (union, subtract, intersect). They are Manifold's (faster, watertight; `npm install manifold-3d@4`)
with `"engine": "manifold"` in the object's JSON, `CAD_ENGINE=manifold` for one run, or `"engine": "manifold"` in
cad.config.json for the workspace (a new workspace has it, and manifold-3d in its package.json); JSCAD's otherwise.

Where the workspace asks for Manifold and manifold-3d isn't installed, designs are built with JSCAD and cad says so
once; an object that asks for it by name is refused until it is installed. An object's `"engine": "jscad"` keeps it on
JSCAD in a Manifold workspace (`CAD_ENGINE` still sets every design for one run).

## Sandbox

A design (a board design's too) runs in a separate Node process under Node's permission model, with none of your
environment (no tokens), and an import hook on top to keep it to making shapes. What it can do there depends on the
Node it runs on:

| A design … | Node 22.13 to 22.14 | Node 22.15 to 24 | From Node 25 | What holds it |
|---|---|---|---|---|
| writes or deletes files | never | never | never | Node's permission model (no `--allow-fs-write`) |
| starts programs or loads addons | never | never | never | the permission model (no `--allow-child-process` or `--allow-addons`) |
| starts threads | never | never | never | the permission model (`--allow-worker` only where the hook needs one), and the runner, which shuts Node's modules to the design |
| reads files | only its project's files and the packages below, by importing them | the same | the same | the import hook, and below it the permission model (Reading files, below) |
| imports | the packages below and its project's files: never Node's own modules, never a CommonJS file (`.cjs`, or `require` and `module.exports`), and never the assembly and plate files cad writes itself (a `.json` file directly in the project's `assemblies/` folder, or a path through one) | the same | the same | the import hook, and the runner, which shuts Node's own modules to the CommonJS loader before the design loads; those that reach the network, other programs or workers (`net`, `http`, `dns`, `child_process`, `worker_threads`, `vm` and the rest) load for no one at all, the tool's own code included |
| sends over the network | no way the tests know of | the same | never | from Node 25 the permission model (no `--allow-net`); before it, rulecad's runner alone (`fetch` and its kin are gone, none of Node's modules that reach the network loads, whoever asks, and the design's standard streams are plain ones with no socket behind them) |

The packages a design may import are <!-- ALLOWED -->`@jscad/modeling`, `@rulecad/shapes`, `@rulecad/flexures`,
`@rulecad/gears`, `@rulecad/motors`, `@rulecad/frames`, `@rulecad/fixings`, `@rulecad/fea`, `@rulecad/topopt`,
`@rulecad/robots`, `@rulecad/printcheck`, `@rulecad/fit`, `@rulecad/variables`, `@rulecad/keyboard-layout`,
`@rulecad/versions`<!-- /ALLOWED --> (the hook's own list, `ALLOWED` in `lib/sandbox-hooks.mjs`, kept in
`lib/sandbox-allowed.mjs`), and no `node:` modules by `import` or `require()`.

A design and its project's files are ES modules (`import` and `export`): a CommonJS file of the project is refused
before it runs, with `designs can't load …: it is a CommonJS file`, as one could reach Node's own modules past the
hook.

The rule behind the list: JSCAD, and the packages of the kit that load with none of Node's own modules anywhere in
what they import, themselves or through another package of the kit, but for three left out below for reasons of their
own (`@rulecad/rules`, `@rulecad/smooth` and `@rulecad/model-link`). A package on the list works sums out and makes
shapes, and hands a design no file, no program, no thread and no network.

One thing from outside the kit is as it was: `@rulecad/shapes` and `@rulecad/flexures` load Manifold (`manifold-3d`),
which reads its own WASM file once. The runner loads it before the design runs, it is never read again, and a design
can't import it by name.

- **By its names.** One of the kit's packages is imported by its own name or by a subpath it offers
  (`@rulecad/fea/frame`, `@rulecad/gears/diagram`, `@rulecad/topopt/codes`), not by a file's path inside it. A subpath
  that needs Node or starts a thread is not offered to a design: `@rulecad/fea/threads` (worker threads), and the
  `/worker` subpath of `@rulecad/fea`, `@rulecad/fit`, `@rulecad/printcheck` and `@rulecad/topopt` (a Web Worker).
- **Left out, each for a reason the refusal gives.** `@rulecad/cad` is the tool itself. `@rulecad/pcb` reads files,
  and a board design is handed it as `v.pcb`. `@rulecad/rules` has no fixed list of modules, a kept build is keyed
  only by the sets the helpers read, and a design is given its values as `v`. `@rulecad/model-link` makes links to
  models and can ask the network for one. cad does not depend on `@rulecad/smooth`. The viewer and `create-rulecad`
  are a page and a command.
- **Left out whole.** A few modules of the packages left out would pass the rule above: the lists of codes of cad, pcb
  and model-link, cad's `./errors`, model-link's `./matrix`, and smooth. The test below names them, so that each is a
  decision.
- **Nothing from outside the kit.** Any other package is refused, and no setting allows one. A workspace that needs
  one turns the sandbox off for its own designs (`"sandbox": false`, counted once you have run `cad trust`), and they
  then run with your rights: see [Trust, asked once](#trust-asked-once).

A name that is not allowed is refused with `design.sandbox`, naming it and what is allowed, such as `designs can't
import "@rulecad/fea/threads": of @rulecad/fea a design may import only @rulecad/fea, @rulecad/fea/frame, …`.

The list is held to the kit's code. `test/sandbox-docs.test.mjs` walks everything each allowed name imports, and fails
if any of it reaches one of Node's modules, an import made as it runs (`import()`), code made from text (`eval`), the
network or a package from outside the kit. What is let through is written there file by file, with why: JSCAD,
Manifold from the two files that load it, and the three lists of rule sets of fixings, frames and motors, which load a
set by its full name when asked.

The test also fails if a module of the kit passes that walk and is neither on the list nor left out with its reason. A
kept build is keyed by the code of every package of the kit on the list, so an upgrade of one builds again.

Before Node 25 what keeps a design off the network is rulecad's own runner, in the design's own process, not Node:
cad says so once a run, `designs are kept off the network on Node 24 by rulecad alone, not by Node itself: use Node
25 or above for designs you did not write`. Run only designs you trust, as with any code; from Node 25 Node itself
holds the writing, programs and network rows.

`test/sandbox-docs.test.mjs`, `test/sandbox-loader.test.mjs` and `test/sandbox.test.mjs` try the writing, reading,
importing, programs and network rows, and the ways round them, on the Node they run on; the other rows rest on the
Node flags they name.

### Reading files

The import hook keeps a design to its project's files and the packages above. The WASM the packages load is loaded
before the design runs, so no option or global a design changes can lead it to another file.

Below the hook, the permission model holds a design that finds a way round it (through an allowed package's own
CommonJS code, say) to the same folders. Of the workspace, that is only:

- the design's own project: the folder its `objects` folder is in. A design file anywhere but
  `projects/<project>/objects/<name>.js` (directly in `projects/<name>/`, say) is refused before it runs, with
  `design.place`;
- its `package.json`;
- and the design's own cache folders, never another project's.

Outside the workspace it may read the tool, the `node_modules` folders above them and the packages designs use.

The permission model follows a link wherever it leads. So a link anywhere in the project, its `node_modules` too,
that leads to another project or out of the workspace stops the design before it runs. So does a design file, its
`objects` folder or the project folder itself that is a link to anything outside the project (copy the design into its
project instead). A cache folder that holds a link is not read.

The sandbox reads by real paths: a `node_modules` link spelled through another link, as macOS spells its temporary
folders through `/tmp` and `/var`, is refused by name (make the link with the real path).

### Links out of the workspace

A link inside the workspace that leads out of it is refused before the design runs, and whenever rulecad reads one of
the workspace's own files, with `workspace.outside` and the link's name. That is a design's file, a folder of its
project or a rule set in `rules/` that is a link to a file elsewhere, which a workspace cloned from someone else can
hold. So no file of yours elsewhere is read into a build or a model link.

A kept result in `.cache/` that is such a link is not read but made afresh. A link anywhere in `.versions/` (where a
released version is unpacked to build it) stops the command, named, with nothing written or removed through it.

What cad makes for you (the prints, kits, sheets and step files in `exports/`, the pictures, drawings and reports in
`.preview/`) is written, replaced and removed only inside the workspace, the same way. A link on the way (either
folder, a project's folder in one, a kit's folder, one of the files) stops the command with `output.link`, naming it,
with nothing written or removed through it: remove the link, and cad makes a folder of the workspace's own in its
place. A picture that Chrome or the board engine draws is made in a temporary folder outside the workspace and only
then put in place.

The designs cad makes or adds to among your own (a new object, project or assembly, an assembly's plates, an imported
layout, a cloned board's rule set and models, a measured rule set and outline, a figure written by `cad measured`, the
coupons project), and AGENTS.md, are held to the same. A link on the way, or a file with a second name elsewhere (a
hard link), stops the command with `design.link`, naming it, before anything is written.

To share a file between workspaces, copy it into each, or put it in a package and install that (the workspace's own
`node_modules` is the packages', and may link anywhere). A target named in cad.config.json is held to the same, by its
real path.

An import of a package must lead inside that package. A file of JSCAD is named by its path there
(`@jscad/modeling/src/primitives/index.js`), never with `..`, `.`, `node_modules`, a backslash, `%` or `~`; one of the
kit's packages only by the names above.

The file an import finds must be the package's own, as rulecad finds it, or one in the project, so no path or link
climbs out of it to another file. For one of the kit's packages it must also be the module one of its allowed names
leads to, checked by the file itself, whatever a design made of the check of the name. A file of such a package may in
turn import only what that package depends on (its own tests' tools are refused).

### What comes back

A design gets its values as data and returns its parts; what it prints (`console.log`) comes out on stderr.

What comes back is checked before it is used, since the design could have written it itself: a reply that is not one
rulecad makes stops the build with a `design.sandbox` message.

The only files written from a reply are the cache's slow stages. Each goes in the design's own folder of
`.cache/stages/`, under a name of the form the cache makes, and at most 40 of them, 256 MB in all, a build: a design
that makes more is built all the same, the rest made again next time, and a reply that hands back more is refused.

No other design reads that folder, nor a later version of this one. The folder is named by the design's code as cad
reads it: its file, the files it imports and any `node_modules` folder in its project. So stages a design handed back
are read only while those read the same, and a design that imports a file by a path built as it runs keeps none.

Each design's folder holds at most 512 MB, and `.cache/stages/` 2 GB in all: past a folder's limit its own oldest
files go, past the whole cache's the oldest of any design's. So many designs, or one built again and again, can't fill
the disk either (a stage that goes is worked out again next time).

### Limits

A design may run for an hour (3600 s) and its JavaScript may hold 4096 MB, its process 512 MB more in all (Node
itself, typed arrays, WebAssembly memory, output not yet sent). Past any limit its process is stopped and the build
fails with `design.time` or `design.memory`, naming the design, so a design that loops for ever or fills memory
without end can't hang the command or take the machine down with it.

If the command itself is stopped from outside (its terminal closed, its job cancelled), a small guard process it
starts ends the design's process with it, so no design is left running. A command that comes to its own end, pass or
fail, first waits until the design's process and the guard have gone: nothing of it is left in the workspace's folder,
which a script can move or remove the moment the command returns (Windows refuses while a process still sits in a
folder).

What a design sends back is kept only up to its memory limit, and what it prints only its last megabyte, so it can't
fill the tool's own process either. A slow design that needs more raises them in cad.config.json (`"designTimeout"`
in seconds, `"designMemory"` in megabytes; above the defaults, once the workspace is trusted with `cad trust`) or with
`CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY`, which win.

A workspace that trusts its designs sets `"sandbox": false` in cad.config.json (or `CAD_TRUST=1`); its designs then
run in the tool's own process, without either limit.

### Boards in the sandbox

Board designs (`"engine": "pcb"` in the object's JSON) run in the sandbox too, with the board engine. The sandbox may
then also read `@rulecad/pcb` and the packages it loads, and the design reaches the engine only as `v.pcb`. It hands
back its board's Circuit JSON, which is checked like the rest of a reply before the tool makes the board's solid and
files from it; the solid and the board's checks are made within the design's time and memory limits.

The routes the autorouter finds come back the same way. They are written to the design's own folder of
`.cache/routes/`, read back by that board alone, each under a name of the form the route cache makes. A route cache
you share between workspaces with `RULECAD_ROUTE_CACHE` is read, never written, from the sandbox; these folders hold
at most 128 MB each, 512 MB in all. A board build takes a little longer for it (a second process starts and loads the
engine).

## Trust, asked once

What a workspace asks to run outside the sandbox isn't done until you run `cad trust` in it: `"sandbox": false`, or a
target that is a module of its own (in cad.config.json). Only the kit's own targets, by their exact names (today only
`gist`), run without asking. Every other target name, with or without a slash or an extension, is the workspace's own
code, and one outside the workspace's folder is never run.

`cad trust` records the folder and what it asked for, in words such as "designs run outside the sandbox", in your own
list (`~/.config/rulecad/trusted.json`, or `$CAD_TRUSTED`). So a workspace cloned from elsewhere can't turn the
sandbox off or run its own code on its first command; one that later asks for more is asked again. A trusted workspace
runs only its own designs in the tool's process: one from another folder (a path to it, or a link out) is refused.

A workspace held in memory (`memoryHost`, for tests and later a browser or an editor's server) runs its designs in the
same sandbox, through the host's `runDesign` (a copy of the design's project in a temporary folder, removed after). It
runs them in the tool's own process only when `build` is called with `{ trusted: true }`. (`test/sandbox.test.mjs`,
`test/target-trust.test.mjs`, `test/board-trust.test.mjs` and `test/sandbox-limits.test.mjs` try each of these.)

## Programs cad starts

cad itself starts a few of your computer's programs: git (for versions: `status`, `link`, `show`, `history`, `diff`,
`compare` and `release`, and `check` or `build` of a release such as `home/tray@1.2.3`), `gh` (short links through a
GitHub Gist) and the file browser (`open`, `explorer` or `xdg-open`, for `--open`).

It finds each in the folders on your PATH and starts it by the full path it found, never through a shell. It never
takes one from the workspace's own folder (where Windows looks first for a program named without its folder), from a
folder of PATH inside the workspace (npm puts the workspace's `node_modules/.bin` there), or from a PATH entry that is
not a full path, such as `.`. On Windows only a `.com` or `.exe` is taken. If one is not found, cad says which, and
that it should be installed or its folder added to PATH.

None of them is waited for without end:

- git reading a workspace is given a minute;
- what waits on a server or on you is given five: `git push`, `gh` making a Gist, and a release's commit and tag, whose
  hooks and signing run as by hand;
- Node checking a design's file for the line of a syntax error is given ten seconds, and the error is said without its
  line where that runs out;
- the file browser of `--open` alone has no limit: on a computer with no desktop it is the slicer itself, open until
  you close it.

A program that has not finished by then is stopped, and cad says in one sentence which
program it was and what cad was doing (`program.stalled`): most often git or gh is held up by a slow or broken network,
or waits for a password it has no way to ask for.

To give them longer, set `CAD_PROGRAM_SECONDS` to a number of seconds,
the limit for every program (`0` for no limit: a very slow network, a pre-commit hook that runs for minutes).

git is started with `GIT_TERMINAL_PROMPT=0`, so one with no saved sign-in for a server fails at once and says so,
rather than waiting at a prompt for a name and password that nobody sees when a program runs cad. So `cad release
--push` needs a sign-in git can use without asking (a credential helper, an SSH key in an agent); to have git ask at
the terminal as before, set `GIT_TERMINAL_PROMPT=1` yourself, which cad leaves as you set it.

A workspace that comes with its `.git` folder (in an archive, or copied) brings git's settings and hooks with it, and
those can name programs for git to run. The git commands cad runs to read a workspace (its releases, what has changed
since) run none of them: each is started with git's file system monitor off, its hooks looked for where there are
none, no pager, nothing written back to git's index, and every filter and diff program git's settings name switched
off.

A release is different: `cad release` commits, tags and pushes as `git commit`, `git tag` and `git push` do by hand, so
the repository's own hooks (such as pre-commit), filters, signing and push settings run, as they do for your own
commits. So before you release in a workspace that came from someone else with its `.git` folder, look at its settings
(`git config --list --show-origin`) and its `.git/hooks` folder, or start its git afresh (move `.git` aside, then
`git init`). (`test/workspace-programs.test.mjs` tries each of these.)
