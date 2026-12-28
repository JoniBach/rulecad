# rulecad review: cad, the command, workspace, values, edits and releases (unit cad-cli)

Reviewed 27 November 2026 at commit e71ed25, in a worktree of the repository.

Files finished: every file in scope has been read (see Coverage at the end). The report is complete.

## What this unit is

The `cad` command (packages/cad/bin/cad.mjs, 1,414 lines) and the library modules behind its everyday work:
finding the workspace, resolving rule sets and designs, `values` and `why`, the edit commands (`new`, `set`, `add`,
`move`, `remove`), JSON edits that keep a file's layout, schema checks, releases (`status`, `release`, `history`,
`diff`, `printed`), links, `cad clone`, the kit and shopping list, and a machine's task checks.

## How the review was done

- A scratch workspace was made from packages/create-rulecad/template (its `gitignore` renamed, a package.json added,
  its own git repository): scratch/cad-cli/ws. A second, ws-clone, stands in for a
  workspace cloned from elsewhere. Two more sit outside the repository under /tmp/rulecad-review/scratch/cad-cli/
  (sub: a workspace in a subfolder of a git repository; nogit: one outside git).
- `CAD` below is `node packages/cad/bin/cad.mjs`, run inside the workspace named.
- Probe scripts are in scratch/cad-cli/: probe-schema.mjs, probe-jsonedit.mjs, probe-cache.mjs, probe-math.mjs.
- "Reproduced" means run and seen here. "Read" means the code shows it and it was not run. "Suspected" is marked so.
- No tracked file was changed, nothing was committed or pushed in the review checkout, and no test file was run whole.

## Assessment

The editing half of this unit is good work. Every one of the ten commands in the README's "Projects and assemblies,
by command" block ran as written. A wrong value, a misspelt name, a variable that refers to itself, a beam that a
generated frame owns: each is refused in plain words, with a code, a file and a path for programs, and nothing
written. Edits keep a file's layout to the byte. `cad why` traces a number to its rule and source in one command.
The sums in scope agree with independent references.

Three things hold it back.

First, the build cache and the release commands give wrong answers in cases the kit's own starter template sets up.
The cache does not see a file a design imports, so a part can be checked and exported stale. Releases do not see what
a design reads outside its `uses` (a thread set through `v.fixings`, an imported helper, another object's numbers), a
released design that imports a sibling file cannot be rebuilt, a workspace in a subfolder of its git repository
breaks after its first release, and a project release leaves a project.json that `cad set` then refuses.

Second, names taken from a workspace's own JSON are trusted. A rule-set name with `../` in it makes `cad check`
write a file outside the workspace, and the trust question can be avoided two ways.

Third, the command file has grown from about 870 lines to 1,414 in three weeks with the structure the earlier review
asked to change: an `if` chain, six hand-kept lists, the check and release logic inside the bin. A front end would
have to start a process for each call.

## Scores (1 poor, 2 weak, 3 acceptable for a 0.x library, 4 good, 5 excellent)

| Dimension | Score | Why |
|---|---|---|
| correctness | 2 | Edits, values and the sums are right; the build cache and the release commands are wrong in five reproduced, plausible cases |
| api_design | 3 | One clear way to name things and one result shape for edits, but 40 commands in one flat list, options checked globally, and `--json` honoured by some commands only |
| robustness | 2 | Typos and bad values are refused by name with nothing written; names from files are not checked (a write outside the workspace), trust has two gaps, git failures come out raw |
| tests | 3 | A large behaviour-led suite that replays the tutorial and examples; releases, the cache and hostile names are barely covered, in one 7,386-line file that takes over an hour |
| docs | 3 | README examples run as written and the help is accurate; one block ends in a failing design, three claims do not hold, and the help is a 123-line wall |
| maintainability | 2 | cad.mjs is an if chain with six parallel lists, lines up to 694 characters, and logic a library should own; the earlier review's advice is still open |

## Strengths

1. The README's edit commands work as written. README.md:77-86, ten commands, run in order in the scratch workspace:
   all ten succeeded and printed what the table at README.md:89-97 says.
2. Refusals are specific and safe. `CAD set home/box width=5000` gives "not changed: width = 5000 is outside its
   range, 40 to 160 (change the range first if it should go there)"; `wall=inset` gives `"wall" refers back to
   itself`; `x3.roll=90` on a generated frame names the two ways out. `git status` showed nothing written each time.
3. JSON edits keep the file. lib/jsonedit.mjs kept CRLF line endings, tabs, four-space indents, a `×` escape and
   strings holding braces and quotes byte for byte (probe-jsonedit.mjs); 20 edits to a 437 KB file took 1.1 s.
4. Errors are data. `CadError` carries a code, a file and a JSON path; with `--json` a refusal is
   `{ "error": { code, message, file, path } }` (seen for var.unknown, edit.address, schema, json).
5. `cad why` is a real asset: `CAD why home/box.inset` prints the expression, the rule in words, and each rule it
   reads with its kind and source, marking what was already explained.
6. One way to name things: `<project>/<object>`, `:variant`, `@version`, and an address inside an assembly
   (`x1.at`, `joins.3.kind`, `frame.supports["z1.a"]`), used the same way by every command.
7. The bump logic says why. `CAD release home/box --bump patch` gives "the changes need at least a major release
   (interface width 65 → 70); --force to override"; ranges on `uses` and `requires` are checked with plain messages.
8. The documents are tested. test.mjs replays every command in TUTORIAL.md and EXAMPLES.md and fails on any failing
   or warning line (test.mjs:1953-1972, 2124, 2141); the workflow runs on Linux, macOS and Windows.
9. The sums in scope are right (see References): the typo distance, the turn a part gets before analysis, the error
   budget's lever arms and its worst-case sum.

## Findings, most severe first

### F1. CRITICAL (security). A rule-set name with `../` in a workspace's own JSON makes `cad check` write a file outside the workspace
Where: packages/cad/lib/rules.mjs:13-22 (loadRuleSet); the name comes from workspace.mjs:48-51 and design.mjs:299.
Confidence: reproduced.

loadRuleSet(name) finds `path.join(dir, name + '.json')` in the workspace's rules/ or the kit's folder, and when it
found the kit's copy it writes that text to `path.join(WS, 'rules', name + '.json')`. The name is never checked. It
is read from files a workspace carries: project.json "printer", cad.config.json "printer".

Repro, in scratch/cad-cli/ws-clone, with scratch/cad-cli/evil-set.json holding `{ "name": "evil", "rules": { ... } }`:

    projects/p/project.json:
      { "name": "p", "material": "PLA", "printer": "../../scratch/cad-cli/evil-set", "objects": ["block"] }
    CAD check p/block
      copied the ../../scratch/cad-cli/evil-set rule set into rules/../../scratch/cad-cli/evil-set.json: yours to keep and edit
    find ../scratch -type f
      ../scratch/cad-cli/evil-set.json          (a new file outside the workspace, with that content)

In a normal install the kit's sets are at `<workspace>/node_modules/@rulecad/rules`, three folders below the
workspace, and rules/ is one below. So `"printer": "../../../A/B"` copies `<workspace>/A/B.json`, a file the cloned
repository supplies, to `<workspace>/../../A/B.json`: two folders above the workspace. For a workspace cloned to
`~/Projects/<name>` that is the home folder: `~/.cursor/mcp.json`, `~/.claude/settings.json`,
`~/.config/rulecad/trusted.json` and the like, wherever the file is not there yet. An existing file is not
overwritten (it is read as the "rule set" instead). The design sandbox and `cad trust` do not come into it.
`cad check` triggers it, and `cad release` runs the same print checks. `status`, `values`, `rules`, `preview`,
`export` and `link` were run with the same project.json and planted nothing. With a global install the offsets
differ and the source is not a file the repository controls.

From reading: on Windows an object's `"uses": ["..\\..\\x"]` goes the same way (it holds no forward slash, so it is
taken as a set's name), and versions.mjs:60 materialise() writes `.versions/.../rules/<name>.json` by the same name.

Impact: anyone who runs `cad check` in a workspace or project folder they were given can have a file planted outside it.
Fix: one name check (`/^[a-z0-9][a-z0-9_-]*$/i`) at the top of loadRuleSet and peekRuleSet, and the same for project,
object, layout and problem names in locate(), layoutPath() and problemFile(). Add a test that a name with a separator
is refused. Effort: S.

### F2. HIGH. The build cache does not see files a design imports, so a part is checked and exported stale
Where: packages/cad/lib/design.mjs:229. Confidence: reproduced.

A build's cache key holds the design's own .js text, its values, the rule text and the tool's code. It does not hold
the project files that .js imports, which the sandbox allows (lib/sandbox-hooks.mjs:1, AGENTS.md:77). The starter
template does this: template/projects/home/objects/lid.js:4 `import { corners } from './box.js'`; 10 designs in
examples/bench import sibling helpers.

Repro in scratch/cad-cli/ws (probe-cache.mjs builds home/lid and prints the largest |x| among its hole vertices):

    node ../probe-cache.mjs                  {"cached":true,"holeXmax":29.21}
    edit corners() in box.js to `w / 2 - inset - inset`   (the screws move 5 mm in)
    node ../probe-cache.mjs                  {"cached":true,"holeXmax":29.21}     stale
    CAD_NO_CACHE=1 node ../probe-cache.mjs   {"cached":false,"holeXmax":24.17}    right

Then, with box.js restored to git's copy and the working tree clean, the cache still held the other lid:

    CAD check home/lidded-box
      ✗ Lid screwed to the box, 4 M3 cap screws: the axis meets solid box 1.6 mm deep: no hole lies near      (exit 1)
    CAD export home/lid
      writes exports/home/lid@0.1.0.3mf with its holes 5 mm from where the source puts them

Nothing in the output says the build was cached. Only `CAD_NO_CACHE=1` or deleting .cache/builds puts it right.

Impact: a maker who edits a shared helper prints the old part; a check can pass or fail on a part that is not the source's.
Fix: put the design's imports in the key. The sandbox's import hook already sees every resolved import: hand the list
back with the parts and keep it in the cache entry, as `fixed` is kept; or hash every .js and .mjs under the project
folder. Add a test that edits a helper. Effort: S.

### F3. HIGH. Releases do not see what a design reads outside its "uses": a thread set, an imported helper, another object's numbers
Where: packages/cad/bin/cad.mjs:999-1004 (since), lib/versions.mjs:44-47 and 102-109. Confidence: reproduced.

`since()` compares two snapshots: the object's JSON, the resolved entries of the sets in "uses", the .js text and
layouts. The kit tells every design to draw screw holes with `v.fixings` and to list no thread set
(object.schema.json, "uses"; AGENTS.md, "Shapes").

Repro 1, a thread set. `cp <kit>/m3.json rules/m3.json`, then set `rules.clearance.value` from 3.4 to 4.4:

    CAD check home/lid          an M3 clearance hole drawn 4.5 mm: it rests on m3.clearance (4.4 mm), a measured rule   (it was 3.5 mm)
    CAD status home             lid              0.1.0    up to date
    CAD release home/lid -m "wider holes" --dry-run      nothing has changed since 0.1.0     (exit 1)
    CAD diff home/lid 0.1.0     home/lid 0.1.0 → now: no changes

Repro 2, a helper. After editing corners() in box.js, which moves the lid's holes, `CAD status home` gives the box
"needs a patch release" and the lid "up to date".

Repro 3, another object. lid.json has `"uses": ["x1c", "home/box"]` and its plate is `v.box.width` wide. After
`CAD set home/box width=70` and `CAD release home/box -m "Wider box"` (1.0.0, "major interface width 65 → 70"),
`CAD status home` gives "lid 0.1.0 up to date" and `CAD release home/lid --dry-run` "nothing has changed since
0.1.0". Both sides of the comparison are resolved against today's box, so lid@0.1.0 is now a 70 mm lid.

From reading: a release does not record the thread sets or the project's material that `v.fixings` read
(fixingsContext, design.mjs:161-177, uses `d.rulesDir` for a release, which holds only the "uses" sets), so a release
rebuilt later takes the kit's thread figures of that day.

Impact: "up to date" is said of parts whose holes or size have changed; the versions' promise about what fits does not hold for them.
Fix: have a build report what it read (the sets `v.fixings` touched, the material, imported files, the versions of
objects it uses) and make files(), materialise() and snapshot() work from that list. Effort: M.

### F4. HIGH. A released design that imports a sibling file cannot be rebuilt, the starter template's lid included
Where: packages/cad/lib/versions.mjs:44-66 (files, materialise). Confidence: reproduced.

A release commits and later writes out the .js, the .json, the rule sets in "uses" and the layouts. An imported
helper is neither committed by the release nor written to .versions/.

    CAD release home/lid -m "First lid"      tagged home/lid@0.1.0
    CAD check home/lid@0.1.0
      Cannot find module '.../ws/.versions/home/lid@0.1.0/box.js' imported from .../.versions/home/lid@0.1.0/lid.js    (exit 1)

README.md:250 says "so any release can be rebuilt (`cad export keyboard/keycap@1.0.0`)" and the help says "any
command but release works on a release". `cad compare` with a version and `"uses": ["home/lid@0.1.0"]` go through
the same code. The release test (test.mjs:2325-2347) uses one object with no imports.

Impact: the first release a newcomer makes from the template's lid cannot be exported, checked or compared again.
Fix: materialise the project's own code as it was at the tag (every file the design imports, or the project's .js and
.mjs files), commit those with the release, and add the template's lid to the release test. Effort: M.

### F5. HIGH. In a workspace that is a subfolder of its git repository, the first release works and every release command after it fails
Where: packages/cad/lib/versions.mjs:54. Confidence: reproduced.

`git show <tag>:<path>` is given the path relative to the workspace; git reads a path after `tag:` from the
repository's root.

Repro in /tmp/rulecad-review/scratch/cad-cli/sub (`git init` at sub/, the workspace at sub/designs/):

    CAD new shed/peg; git add -A; git commit; CAD release shed/peg -m "First peg"      tagged shed/peg@0.1.0
    CAD status
      Command failed: git show shed/peg@0.1.0:projects/shed/objects/peg.json
      fatal: path 'designs/projects/shed/objects/peg.json' exists, but not 'projects/shed/objects/peg.json'
      hint: Did you mean ... 'shed/peg@0.1.0:./projects/shed/objects/peg.json'?                      (exit 1)

`CAD link shed/peg --md`, `CAD history shed/peg`, `CAD diff shed/peg 0.1.0`, `CAD release shed/peg --dry-run` and
`CAD export shed/peg@0.1.0` fail the same way. `cad check` still works. Only deleting the tag by hand gets them
back. The kit's own examples (examples/bench, examples/thin-picro) are workspaces inside a larger repository.

Impact: anyone who keeps designs in a folder of a larger repository loses status, release and link after one release.
Fix: `git show <tag>:./<path>`, as git's hint says, in materialise() and taggedEngine(); a test with a nested
workspace. Tags are also one namespace for a repository, so two workspaces in it share release names. Effort: S.

### F6. HIGH. After `cad release <project>`, `cad set <project> ...` is refused for ever
Where: packages/cad/bin/cad.mjs:1104-1105; schemas/project.schema.json. Confidence: reproduced.

A project release writes `version` and `release` into project.json. The project schema has
`additionalProperties: false` and neither field. The file is also re-serialised whole, so the one-line "objects"
list is laid out again, where every other edit keeps the layout.

    CAD release home --all -m "Everything"       tagged home@0.1.0
    CAD set home material=PETG
      not changed: project.json: version: not allowed here (allowed: $schema, name, title, description, material, printer, objects, filaments)   (exit 1)

An editor that reads "$schema" marks the file too. The way round is to edit the file by hand, which AGENTS.md tells
agents not to do.

Impact: a released project's material, printer and filaments can no longer be changed by command.
Fix: add `version` and `release` to the schema, write them with setAt, and add a project release to the tests. Effort: S.

### F7. HIGH (security). A design that calls itself a board runs outside the sandbox, with no trust asked
Where: packages/cad/lib/design.mjs:246-258. Confidence: reproduced.

`const pcb = object.engine === 'pcb' ? await pcbEngine() : null; if (!pcb && sandboxed() ...) runSandboxed(...) else host.loadModule(d.js)`.
The object's own .json decides whether its .js is sandboxed.

Repro in ws-clone (cad.config.json `{ "printer": "x1c", "targets": {} }`, no `cad trust`, CAD_TRUST unset). One .js,
which imports node:fs and writes a marker file to the temporary folder as it loads, under two .json files:

    CAD check p/plain      designs can't import "node:fs": a design only makes shapes (no files, network or programs)    (no file written)
    CAD check p/thing      (its .json has "engine": "pcb")
                           the marker is written: "written by a design at load, as <user>, HOME has 32 entries"
    CAD trust              this workspace asks for nothing outside the sandbox: nothing to trust

It needs @rulecad/pcb to be installed: an optional peer, there for anyone who makes boards, or brought by a cloned
workspace's package.json. README.md:389 does say "Board designs (engine pcb) run in the tool's process". README.md:390-393
then says "a workspace cloned from elsewhere can't turn the sandbox off on its first command", and the earlier review
(docs/review-2026-11.md:137) marks that fixed. A project folder copied into one's own workspace does it too.
(The two test designs were deleted from ws-clone after the run.)

Impact: for anyone with the board engine installed, the sandbox protects nothing a hostile design does not want it to.
Fix: count `"engine": "pcb"` designs among what a workspace asks, and refuse to run one until `cad trust`. Later, run
board designs in the child process with the engine loaded there. Effort: S for the gate, M for the child.

### F8. HIGH (security). A target named without a slash or a .js ending runs in the tool's process with no trust asked
Where: packages/cad/lib/workspace.mjs:61 (asks) against lib/targets.mjs:17-19. Confidence: reproduced.

asks() counts a target as the workspace's own code only when its name holds a `/` or ends in .mjs or .js. target()
decides another way: anything that is not a file in lib/targets/ is imported from the workspace.

Repro in ws-clone, with a module file named `show` at its root that writes a marker file as it loads:

    cad.config.json "targets": { "show": "targets/show.mjs" }
      CAD show p/block     this workspace asks for the show target targets/show.mjs ... run cad trust once     (right)
    cad.config.json "targets": { "show": "show" }
      CAD trust            this workspace asks for nothing outside the sandbox: nothing to trust
      CAD show p/block     runs it: the marker file is written, exit 0

`CAD trust` also said "nothing to trust" for `"show": "..\\ws-clone\\show"` (a Windows path). From reading, "show.cjs"
is passed the same way. The `shorten` target goes through the same code, and `cad link --md`, which AGENTS.md tells
an agent to run, calls it. The trust test (test.mjs:1548) uses a name with a slash.

Impact: the fix for "a cloned workspace is trusted on its first command" can be stepped round with one config line.
Fix: one shared rule: a target is the kit's own only if its name matches `/^[a-z0-9-]+$/` and lib/targets/<name>.mjs
exists; every other is asked. Test a name with no slash. Effort: S.

### F9. MEDIUM. cad's schema check ignores eight JSON Schema keywords the shipped schemas use
Where: packages/cad/lib/schema.mjs:25-59. Confidence: reproduced.

The validator handles type, enum, pattern, properties, required, additionalProperties, items, prefixItems, minItems,
maxItems, anyOf and $ref. A count over schemas/*.json finds also: oneOf 7, minimum 8, maximum 4, minProperties 1,
exclusiveMinimum 1, minLength 1, const 1, uniqueItems 1. They are passed over without a word.

probe-schema.mjs, each returning `[]` (valid) from validate():

    frame.join: 5                       (oneOf: a string or an object)
    guides[0].carriages: 99 and 0       (minimum 1, maximum 8)
    frame.shelves: -3                   (minimum 1)
    frame.printed.infill: 7             (maximum 1)
    frame.supports: {}                  (minProperties 1)
    joins[0].fitting: ""                (minLength 1)
    beam.printed.pull: 0                (exclusiveMinimum 0)

In problem.schema.json:169, `"anyOf": [{ "$ref": "#/$defs/expr" }, { "const": false }]` accepts any value at all,
since an alternative with only `const` has nothing the validator reads (from reading). Also seen: an object's version
pattern `^\d+\.\d+\.\d+` has no `$`, so "1.2.3abc" passes; a filament's slot says "1 to 16" in words only, so 99
and -1 pass.

Impact: `cad check` prints "files match their schemas" for files an editor reading the same schema marks wrong.
Fix: implement the eight keywords (about 30 lines) and add a test that walks every schema and fails on a keyword
the validator does not know. Effort: S.

### F10. MEDIUM. Edits accept values and names that the next `cad check` refuses outright
Where: packages/cad/lib/edit.mjs:191-264 and 278-302. Confidence: reproduced.

The edit commands say each edit is "checked against the schema and what it could break before it is written".

    CAD set bench/box2 guides.0.carriages=99     ✓ matches the assembly schema         (written)
    CAD check bench/box2                         guide 1: carriages is how many carriages ride the rail, a whole number from 1 to 8 (got 99)
                                                 (exit 1; the whole check is lost, the error has code "error" and no file or path)
    CAD add item bench/rig --id b2 --object nothere --dry-run
                                                 ✓ the names in items.1 are all in bench/rig    (there is no object "nothere")
    CAD set bench/box loads.0.mass=abc           accepted; so is =-8
    CAD set bench/box 'frame.inside=[1e9,300,400]'   accepted: "outside 1000000040 x 340 x 458.5 mm"
    CAD set bench filaments.legend.slot=99       accepted; so is -1

`frame.printed=7` is accepted by the edit and then reported by `cad check` as a failing finding with a good message,
which is the better of the two behaviours.

Impact: an agent told to trust the edit commands writes an assembly that will not build, and learns it one command later.
Fix: after the schema check, run the same cheap readers the build runs on the touched entry (an item's object exists,
a guide's fields, numbers that must be numbers), and turn the build's thrown refusals into findings with a file and
path. Effort: M.

### F11. MEDIUM. The README's own block of edit commands ends in an assembly that `cad check` refuses
Where: packages/cad/README.md:77-86. Confidence: reproduced.

The ten commands run as written and each prints "✓ the frame expands". Then:

    CAD check bench/box
      join 1: a blind join of profile-2020-misumi-hfs5 x 300 to profile-2020-misumi-hfs5 x 458.5: a blind join has no fitting to choose: its screws hold it. Leave fitting out     (exit 1)

Line 84 sets `frame.join.fitting=printed` on the blind join that line 80 made, and README.md:99-102 uses the same
pair to explain how a text becomes an object. The test suite pins the edit (test.mjs:1357-1358) and never checks
the result. With the fitting taken out again, the rail that line 82 adds fails two checks (ten slide-in nuts shut
in x3's top slot between two joins).

Impact: a reader who follows the reference's first worked block has a design that will not check, and no hint why.
Fix: use a bracket join in the block (or drop the fitting), give the rail `nut=drop-in`, and replay this block in the
tests as TUTORIAL.md and EXAMPLES.md are replayed, ending with `cad check`. Effort: S.

### F12. MEDIUM. `--json` is honoured by some commands only, and `cad set` on an object answers in its own shape
Where: packages/cad/bin/cad.mjs:169-176, 483, 683, 1145-1155, 1392-1408. Confidence: reproduced.

Options are one flat list for every command, so `--json` is accepted everywhere. Run with `--json` in the scratch
workspace, these printed their usual text and exit 0: `status`, `diff`, `release` and `release --dry-run` (which
AGENTS.md tells an agent to run to learn the bump), `printed`, `link`, `trust`, `agents`. Errors do come out as
`{ "error": ... }`, so one command gives JSON when it fails and text when it works.

`CAD status home --torque 5 --washer --bump major --json` runs as plain status: an option that belongs to another
command is passed over, where a misspelt one is refused.

`CAD set home/box width=65 --json` prints `{"file":"/Users/.../box.json","changed":["width"],"written":true}`: an
absolute path, no command, no before and after, no findings. README.md:109-111 promises `{ command, file, written,
dryRun, changes: [{ op, path, before, after }], findings }` for the edit commands, and the assembly and project
edits give it. In words it says "set width in ..." when the value was already that (JSON: written false).

Impact: an agent or a front end cannot read status, a bump or a link as data, the three things it most needs.
Fix: a table of options per command (see F18); JSON from status, diff, release, printed and link; `cad set` on an
object through the same `edited()` as the rest. Effort: M.

### F13. MEDIUM. A failed release is left half done, and git's own errors reach the user raw
Where: packages/cad/bin/cad.mjs:1016-1029, 1056-1062. Confidence: reproduced.

The object's version and the changelog are written before the commit. With a pre-commit hook that refuses:

    CAD release home/soap-tray -m "Wider tray"
      Command failed: git commit -q -m home/soap-tray@0.1.1: Wider tray -- projects/home/objects/soap-tray.js ...
    git status --short      M  projects/home/CHANGELOG.md / M  projects/home/objects/soap-tray.json   ("version": "0.1.1", no tag)
    (hook removed) CAD release home/soap-tray -m "Wider tray"      tagged home/soap-tray@0.1.1
    CHANGELOG.md now has "## soap-tray 0.1.1 (patch), 2026-11-27" twice

A missing git identity or a signing failure would do the same (read). Outside git (nogit; `npm create rulecad` does
not run `git init`) the dry run says "shed/peg@0.1.0 (first)" and the release itself says "Command failed: git
status --porcelain --untracked-files=all / fatal: not a git repository".

From reading: onlyChanged() (cad.mjs:1010-1014) guards uncommitted files under `lib/` and `bin/` of the workspace,
folders a workspace no longer has; uncommitted helper files in the project are not looked at.

Impact: a newcomer's first release fails with git's words, and a retry leaves a doubled changelog.
Fix: check for a repository and an identity first and say what to do; write the version and changelog, commit, and on
failure put both files back; make changelog() replace an entry of the same heading. Effort: S.

### F14. MEDIUM. `cad check` on an assembly prints hundreds of lines with no tally, and the failures sit among the passes
Where: packages/cad/bin/cad.mjs:224-228 (report). Confidence: reproduced.

`CAD check bench/box2` (a generated 12-beam box with one rail): 275 lines, 178 passes, 98 notes, 3 failures at lines
265, 272 and 274, lines up to 703 characters, and no closing line saying how many failed. There is no option to show
only what needs attention. The object check (14 lines for the template's box) reads well.

Impact: a maker scrolls past a wall of ticks to find three crosses; an agent spends its context on passes.
Fix: end with a tally ("178 pass, 98 notes, 3 fail"), print failures and warnings last or first, and add `--fails`
(or make the short form the default for assemblies, with `--all` for the rest). Effort: S.

### F15. MEDIUM. A text variable set from the command line is turned into a number
Where: packages/cad/lib/edit.mjs:17 (parseValue), bin/cad.mjs:681. Confidence: reproduced.

home/tag was given `"legend": { "value": "A", "type": "text", "max": 3 }`.

    CAD set home/tag legend=007      set legend in projects/home/objects/tag.json       (the file now has "value": 7)
    CAD set home/tag legend=1e3      not changed: legend is at most 3 characters        (it was read as 1000)

So "00", "007", "1.0" and ".5" cannot be set as text by the command. A choice of strings goes the same way
(`style=1` writes the number 1).

Impact: keycap legends and other text inputs that look like numbers are changed without a word.
Fix: read the variable's type first; keep the text as typed for `text`, `anchor`, `layout`, `problem` and string
choices. Effort: S.

### F16. MEDIUM. The print-time estimate reads the x1c rule set whatever the project's printer is
Where: packages/cad/lib/list.mjs:30, 49, 72 (`loadRuleSet('x1c')`). Confidence: reproduced.

With the project's printer set to a copy of x1c whose `print_flow` is a quarter, `CAD list home/lidded-box --json`
gives the same minutes as before (19, 12 and 31). The text calls it "an estimate from volume and the printer's
flow". From reading: a material with no rule set is weighed at 1.25 g/cm³ and flagged `densityAssumed` in the JSON
only; the text does not say so.

Impact: on any printer but the X1C, the minutes on `cad list` and in the kit's README are another printer's.
Fix: `printerOf(s.project)` in the three places; say in the text when the density was assumed. Effort: S.

### F17. MEDIUM. The tests are thin exactly where this review found the faults, and the suite is one 70-minute file
Where: packages/cad/test.mjs. Confidence: read.

One test covers releases (test.mjs:2325-2347): one object with no dependencies, first release, a patch, an old
export, a diff. Nothing covers a project release, `--all`, a major or minor bump through the command, `--bump` and
`--force`, `printed`, `status` after a release, a design with `uses` on another object, a design that imports a
helper, a workspace below its repository's root, or a failed commit. The earlier review said the same of this code
on 6 November. No test changes an imported helper and builds again. No test gives a rule-set, project or target name
with a separator in it. The file is 7,386 lines with about 140 tests; a full run had not finished after 70 minutes
here, and the workflow takes about two hours.

Impact: F2 to F8 would each have been caught by one short test; slow tests make such tests costly to add.
Fix: a tests/ folder by area (cli, edits, releases, security, frames ...), run in parallel by the workflow; add the
cases above first. Effort: M.

### F18. MEDIUM. cad.mjs is an if chain with six hand-kept lists, and it has grown by two thirds since this was last said
Where: packages/cad/bin/cad.mjs. Confidence: read.

Dispatch is a chain of `if (cmd === ...)` in main() (lines 478-669), with a second level inside (`assembly()`,
`board()`, `listCommand()`). A new command or option means touching, by hand: the HELP text (lines 42-164),
COMMANDS (167), OPTIONS (169-176), FLAGS (190), OPTIONAL (193), USAGE (182-185), takesDryRun and its sentence
(179-180), then the chain. Options are global: 142 calls to `opt('...')` are spread through 67 functions, so no
command function can be called with arguments from a program. 107 lines are over 200 characters, the longest 694.
The schema-and-lint block is still written twice (lines 599-610 and 817-826), and the copies differ: the board's
lint finding has no code and it leaves out the no-rule warnings. The file was about 870 lines at the earlier review
(docs/review-2026-11.md:154-159), which asked for a table per command and for the analysis and release code to move
to lib/; it is 1,414 now, with 27 commits since.

Impact: each new command costs more than the last, and F12 (options passed over, `--json` uneven) follows from the shape.
Fix: one table: `{ name, group, summary, usage, positionals, options: { name: { takesValue, optional } }, json, dryRun, run(args) }`.
Generate the help, `cad help <command>`, the did-you-mean lists and the option check from it; move each `run` into
lib/commands/. Do it before the next large feature. Effort: L.

### F19. MEDIUM. What a front end needs is only inside the command file, and the workspace is fixed when the module loads
Where: packages/cad/bin/cad.mjs; lib/workspace.mjs:24-33; lib/edit.mjs. Confidence: read.

Only in the bin, so reachable only by starting a process (about 1.1 to 1.5 s before any work, against 0.17 s for
node alone, measured on a loaded machine):
- an object's check as a list of findings (schema, units, no-rule, lint, print checks, mechanism, fixings, analyses:
  lines 597-622), and the analyses themselves (365-434);
- an assembly's findings across poses (1227-1240);
- status, since, release, history, diff and the print log (993-1155, 1366-1408);
- link building with its version stamp, and short links (946-991);
- the export's file naming and filament notes (644-654).

In the library: `WS` and `config` are constants worked out from the current folder as workspace.mjs is imported, so
a long-running server cannot open a second workspace or see an edited cad.config.json. edit.mjs uses `fs` directly
(26 times) and never the `host` seam, so edits cannot run on memoryHost; versions.mjs and schema.mjs likewise.
memoryHost rewrites imports of two packages only, in single quotes. The package's `exports` leave out jsonedit,
list, kit and task.

Impact: a local web IDE would spawn the command for each check, or re-implement about 500 lines of the bin.
Fix: `checkObject(ref)`, `checkAssemblyAll(ref)`, `status()`, `release()`, `linkFor(ref)` in lib/, returning data; a
`workspace(dir)` object passed in instead of module constants; edits through `host`. Effort: L.

### F20. LOW. An option whose value may be left out swallows the name after it
Where: packages/cad/bin/cad.mjs:193-204. Confidence: reproduced.

`CAD check --sweep home/lidded-box` prints `usage: cad check <project>/<object>`: the reference is taken as
--sweep's value. From reading, `--watch` and `--nut` go the same way. README.md:67 says "Options go before or after
the names", and `--assembly` has a special case for this (cad.mjs:488).

Fix: with a table per command, an optional value is taken only when it cannot be the command's reference. Effort: S.

### F21. LOW. removeAt drops the next key too when that key is written with an escape
Where: packages/cad/lib/jsonedit.mjs:103, 108. Confidence: reproduced.

The start of the next member is found with `text.lastIndexOf(JSON.stringify(key), ...)`, which is -1 when the file
spells the key another way. In probe-jsonedit.mjs, removing `a` from the text `{ "a": 1, "bA": 2 }` (the second
key written with a `\u` escape) gives `{ }`: the key "bA" is lost. Valid JSON comes back, so the schema check may
pass. Also seen: setAt on a file with a key written twice changes the first, where JSON.parse reads the last.

Fix: have the scanner record where each key starts and use that. Effort: S.

### F22. LOW. Small things seen while driving the command
Confidence: each reproduced unless marked.

- `CAD status home | head -2` ends in a Node stack trace (`Error: write EPIPE ... at status (cad.mjs:1152)`).
- `CAD add pose bench/rig --name open j9` gives "Cannot read properties of undefined (reading 'includes')" (cad.mjs:719).
- A project.json with no "objects" (the schema allows it): `CAD status bare` gives "pj.objects is not iterable".
- `CAD new home/a/b` makes projects/home/objects/a.{js,json}; the `/b` is dropped without a word.
- `CAD export "home/tag:../../../up"`, with a variant of that name in the .json, writes exports/up.3mf: a variant's
  name goes into file names unchecked, where a `--set` value is cleaned (the earlier review's fix).
- `CAD why home/box.inset --depth 0` and `--depth abc` print the whole tree (cad.mjs:790, `Number(...) || 12`).
- `CAD release home/box --bump=minor -m x` gives "no option --bump=minor: cad help lists them": the `--name=value`
  form is not taken, and the message does not say so.
- `CAD why home/box.insett` gives `no variable or rule "insett"` with no suggestion, where commands, options, schema
  keys and `v.` names all have one. near() offers any name within two letters whatever the length, so an unknown
  one-letter option always gets a suggestion (`--x`: "did you mean --m?").
- `CAD_WORKSPACE=/nonexistent CAD status` gives "no projects in /nonexistent yet", exit 0.
- cad.config.json has no schema: `{ "printer": 5, "targets": "x", "viewUrl": 7 }` is taken as it is, and a misspelt
  key ("sanbox") would be passed over (read).
- `CAD set home/box width=1e999` gives "should be number or string or boolean or array or object, not null";
  `CAD set bench/box frame.join=5` gives "join is one of blind, ... (got nothing)"; "already has a item".
- parseSetting('[a, [b, c]]') gives `["a", "[b", "c]"]`.
- `cad printed` writes prints.jsonl, which no command commits. There is no command to take a variable out of an object.
- Schema paths are written `fits[0]` by the validator and `fits.0` by the edits.
- The help is 123 lines, up to 272 characters wide, with 40 commands in one list and no `cad help <command>`.
- From reading, Windows: locate() splits the reference at the first `:` (design.mjs:48), so an absolute path with a
  drive letter is not found; `--open` runs `explorer`, which returns 1 on success, so execFileSync would throw
  (cad.mjs:39-40, suspected); file paths in `--json` errors keep backslashes, where edits give forward slashes.

Fix: handle EPIPE on stdout; check each pair for `=`; default `objects` to []; refuse a reference with a third
part; clean a variant's name as a set's value is cleaned; a schema for cad.config.json. Effort: S.

## References the sums were checked against (probe-math.mjs; all agree)

| What | Reference | Result |
|---|---|---|
| near(), the typo distance (lib/errors.mjs:28-33) | The Wagner-Fischer recurrence written out separately, on 3,000 random word pairs | 0 disagreements |
| place(), the turn `cad check` gives a part before analysis (bin/cad.mjs:332-341) | @jscad/modeling's `mat4.fromTaitBryanRotation`, the matrix JSCAD's `rotate` builds, for [30°, 40°, 50°] | equal to 1e-15 |
| Forward kinematics the task checks rest on | Closed form for a planar two-link arm, 120 and 80 mm at 30° and 60° | x 103.923, y 140, equal |
| The Jacobian's columns, mm a degree (lib/task.mjs:178) | \|tool\|·π/180 and L2·π/180 | 3.04309 and 1.39626, equal |
| jacobianError, the worst-case error at the tool (lib/task.mjs:177-185) | Hand sum for a 1.8° stepper at 1/16 step behind 5:1 on each joint and 0.2° of play on the second | 0.379138 mm, equal |
| jointSpeeds (lib/task.mjs:104) | rpm / ratio × 360 / 60, by hand | degrees a second, as written |
| Belt stretch and beam twist terms (lib/task.mjs:129, 160-161) | F·L / (k·w); degrees a metre × L / 1000 × π / 180 × lever, by hand | as written |
| bump, newer, bigger (through lib/versions.mjs) | semver.org's ordering and bump rules | equal; `satisfies('0.3.0', '^0.2.0')` is true, unlike npm's caret, as versions.mjs:30 says |
| Grams, minutes and packs (lib/list.mjs:40, 91) | mm³ / 1000 × g/cm³; mm³ / (mm³/s) / 60; ceil(qty / pack), by hand | as written (but see F16 for which printer's flow) |

## README claims run as written

| Claim | Result |
|---|---|
| README.md:77-86, ten edit commands | all ten ran; the result fails `cad check` (F11) |
| README.md:58 `cad values`, names after it, `--json` | as described |
| README.md:59 `cad why <ref>.<name>` | as described |
| README.md:60-61 `cad set`, `--new --unit --rule` | as described |
| README.md:66-67 a misspelt command or option is refused by name; options before or after | yes, except optional-value options (F20) |
| README.md:109-111 the `--json` shape of an edit | yes for assemblies and projects; no for an object's `cad set` (F12) |
| README.md:132-133 the workspace is $CAD_WORKSPACE, else the nearest cad.config.json above, else here | yes, from a subfolder and by the variable |
| README.md:250 any release can be rebuilt | yes for the box; no for the lid (F4) |
| README.md:258 a lower `--bump` than the changes need is refused | yes |
| README.md:264-270 status, release --dry-run, release --all, printed, history, diff | each ran; see F3, F5, F6, F13 |
| README.md:390-393 a cloned workspace can't turn the sandbox off on its first command | no (F7, F8) |

## Earlier review (6 November): "Fixed" rows spot-checked

- "`cad printed --version 7.7.7` logged a print of a release that never existed": holds.
  `CAD printed home/box --result failed --version 9.9.9` gives "box has no version 9.9.9 (releases: 0.1.0, 1.0.0)".
- "A value given to `--set` went into file names unescaped": holds for `--set` (test.mjs:1906); the same hole is open
  for a variant's name (F22).
- "A cloned workspace is trusted on its first command: fixed": holds for a config that names a module path; does not
  hold for the two cases in F7 and F8.

## Coverage

Read in full: packages/cad/bin/cad.mjs; packages/cad/lib/errors.mjs, task.mjs, list.mjs, edit.mjs, jsonedit.mjs,
explain.mjs, schema.mjs, kit.mjs, clone.mjs, versions.mjs, links.mjs, workspace.mjs, host.mjs, rules.mjs, design.mjs,
layout.mjs, parts.mjs; packages/cad/schemas/object, project, rules, layout, outline and assembly; packages/cad/templates/;
packages/versions/versions.mjs; packages/cad/README.md lines 1-300 and 378-395; packages/cad/AGENTS.md.

Skimmed: schemas/problem.schema.json (its first lines and its keywords); packages/cad/test.mjs (every test's title;
lines 1-24, 165-240, 825-906, 1235-1305, 1529-1552, 1854-1972 and 2325-2360 read); lib/targets.mjs, sandbox.mjs
lines 1-70 and sandbox-hooks.mjs lines 1-32 (for trust); packages/robots/kinematics.mjs (the chain's shape and the
Jacobian's units); docs/review-2026-11.md (the cad section); .github/workflows/test.yml; the earlier test log.

Not covered: Windows was read for, never run. `cad clone` was not run (it fetches from GitHub). `--push` and short
links were not run (they leave the computer). The commands that belong mostly to other units were not driven here:
kit, plates, order, machine, plot, measured, measure, match, optimise, animate, preview, compare, import-kle,
rules check, draw and draft. lib/task.mjs was checked on its error budget and by reading, not through a machine
assembly; its reach and speed checks were not exercised. lib/kit.mjs and lib/links.mjs were read, not exercised
beyond `cad link` and `cad list` on the template. README.md after line 395, TUTORIAL.md and EXAMPLES.md were not
read for this unit. The published 0.7.92 package was not installed.

Experiments: about 48 command batches and scripts.
Limits: a shared, loaded machine (load average about 10), so timings are rough; assembly checks were kept to two
small frames.

REPORT COMPLETE
