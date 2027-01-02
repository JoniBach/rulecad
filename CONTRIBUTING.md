# Contributing

Thank you. Everything here is free to use and change, and so is anything you send: code under MIT, rule data under
CC0. No permission is needed to use rulecad, and none is needed to help.

## The most useful thing: a measurement

The rule sets in `packages/rules` hold facts that designs are built from: a printer's limits, a switch's stem, a
controller's pins. Some are estimates nobody has published (`"kind": "estimate"`), and every one could be wrong for
your printer or your parts. If you measured something:

- **Open an issue** with the "Correct a rule" form. Say what you measured, how (calipers, a test print), and what you
  got. That alone is enough.
- **Or a pull request**: change the value in `packages/rules/<set>.json`, set `"kind": "measured"`, and say how in
  `"rule"` and where in `"source"`. Set `"checked"` to the date. Then run `node scripts/trust-note.mjs`: it counts the
  figures by kind into the README's "How far to trust the numbers", and `test/trust-note.test.mjs` fails until the
  count is current (so does a rule added or removed, and a reading added to a bench ledger). Run
  `node scripts/rule-modules.mjs` too and commit the `<set>.mjs` it writes: the libraries read each set from that
  module, made from its `.json`, and `packages/rules/test/modules.test.mjs` fails until it matches. A new set (or a
  set renamed) for fixings, frames or motors also needs `node scripts/rule-index.mjs`, which writes the index each of
  those packages loads its sets by (`packages/<name>/rule-index.mjs`) and cad's import of them all
  (`packages/cad/lib/kit-sets.mjs`): commit those too. `test/rule-index.test.mjs` fails until they match.

Kinds, from most to least trusted: `measured` (you checked it), `spec` (the maker's or a standard body's own document,
named in the source), `community` (a widely used figure from anyone else: a shop's listing, a wiki, KiCad's library, a
layout convention), `default` (a setting that works), `derived` (worked out from other figures, or read off someone
else's model: check it against the real thing), `estimate`. The rules README ("How far to trust a value") gives each in
full, and a test holds every published value to these.

## Reporting a fault or a print

- **Something went wrong** ([the form](https://github.com/JoniBach/rulecad/issues/new?template=bug.yml)): a command
  or a package stopped with an error or gave a wrong answer. It asks what you ran, what it printed and the versions.
- **A print did not match** ([the form](https://github.com/JoniBach/rulecad/issues/new?template=print-did-not-match.yml)):
  a part came out a different size, did not fit, or failed where the checks passed it. It asks for the design, the
  printer, the plastic, and what you measured against what the design says.

Each form puts a label on its reports: `bug` for these two, `rules` for "Correct a rule". When a form names a label
the repository does not have, GitHub leaves it off without a word and the report arrives unlabelled. A label a workflow
looks for on a pull request (`every platform`, `no change note`, `no size change`: each is told of below) does nothing
at all while it does not exist. So the labels the forms and the workflows name are kept in one list,
`.github/labels.yml`: a new label goes on the list and in the repository together (on GitHub: Issues, Labels, New
label), and `test/community-labels.test.mjs` fails on a form, a workflow or this page when it names a label the list
lacks.

## Code

```sh
git clone https://github.com/JoniBach/rulecad && cd rulecad
npm install
npm test               # every package, with node:test (scripts/test.mjs; the slowest few are skipped, see below)
npm run test:browser   # the model page, the docs site and every package's entries in headless Chrome (needs Chrome or Chromium)
test/fresh-install.sh  # the packages installed as a stranger gets them: no lockfile; create-rulecad run through npm
npm run format         # lay the code out, before each commit
npm run lint           # then the lint
```

A pull request opens with a checklist of the rules below (`.github/pull_request_template.md`): tick each that applies,
or say why it does not.

### Running one test

`npm test` runs every test file, which takes over an hour on a laptop, most of it `cad`'s. While you work, run the
files your change bears on, and leave the whole of it to CI:

- One file: `node --test packages/gears/test.mjs`. The test script takes file names too, as many as you give:
  `npm test -- packages/gears/test.mjs` (or `node scripts/test.mjs packages/gears/test.mjs`) runs only those, with the
  time limit CI gives each file, and refuses a name it cannot find. Until issue #492 it handed a file's name to
  node --test ahead of every other file, so naming one ran them all: in an older checkout, use `node --test`.
- One test in a file, by its name or a part of it:
  `node --test --test-name-pattern="a yoke" packages/cad/test/fasten.test.mjs`.
- A test marked SLOW (below) is skipped unless `RULECAD_SLOW_TESTS` is set:
  `RULECAD_SLOW_TESTS=1 node --test packages/cad/test/examples.test.mjs`.
- The browser tests one file at a time, the same way: `node --test test/exports.browser.mjs` (every small package in a
  browser), `test/viewer.browser.mjs` (the model page), `test/viewer-faults.browser.mjs` (what the model page says
  when its script fails partway or a download cannot be made), `test/docs.browser.mjs` (the docs site) and
  `test/live.browser.mjs` (the live view), `test/cad-core.browser.mjs` (cad's core set in a page) and
  `test/cdn.browser.mjs` (every small package from servers that behave as esm.sh and jsDelivr do) and
  `test/worker.browser.mjs` (the `./worker` entries of printcheck, fit, fea and topopt, packed, with no import map). They need Chrome or Chromium, and skip without one; set `CAD_CHROME` to
  its path where they do not find it.
- On a machine with little memory, give `--test-concurrency=2`, so that no more than two files run at once.

### How the code is written

Plain JavaScript modules (`.mjs`), their types written in JSDoc, tested with `node:test`, and no build step: what is
in the repository is what runs.

- The layout of the code is the formatter's: run `npm run format` before you commit (Prettier, 120 columns, single
  quotes, set in `.prettierrc.json`). It formats every `.mjs` and `.js` under `packages`, `test`, `scripts` and `docs`,
  and the first of CI's two quick jobs fails on any line it would write differently (`npm run format:check`).
  `npm run format` runs the formatter twice, as on a long chain of calls its first layout is not yet its last; if the
  check still names a file, run it again. It leaves alone the designs copied into people's workspaces
  (`packages/create-rulecad/template`, `packages/create-rulecad/machines`, `packages/cad/templates`) and the examples,
  which keep the designs' own style, and made files (`.prettierignore`).
  To leave the formatting commit out of `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once.
- Then the lint: `npm run lint` (ESLint, rules in `eslint.config.mjs`), which the same job runs after the format
  check. It reads the same files, and fails on a name declared and never used, an empty block (an empty `catch` hides a
  failure: say in a comment inside it why there is nothing to do), an object with the same key twice, a name that hides
  one from an outer scope, a name used that nothing defines (an import removed or never written), and a function over
  complexity 30 (more than 30 paths through it: split it into named functions). The examples (`examples/`), which the
  formatter leaves in the designs' own style, are linted for two of these only, a name never used and an empty block:
  makers copy them, and a figure worked out and never used there may be a step that was lost, so remove the name or put
  the step back (`test/lint-examples.test.mjs`). The names Node or a browser gives without an import (`process`,
  `document`) are listed in `eslint.config.mjs`, only those the code uses: one list for the pages and workers a browser
  runs (the docs site's, the viewer's, the packages' Web Worker entries) and one for everything else, which Node runs. A
  new one is added there with the code that first needs it. In `packages/cad/lib`, a function named as one of cad's
  shared helpers (`mm`, `mm2`, `top`, `isNamed` and the vector sums, written once in `lib/helpers.mjs`) fails too:
  import it from there. In every library a plain `throw new Error(...)` fails, as a refusal carries a code (below).
  Faults that were there before a rule came in are listed per file and rule in `eslint-suppressions.json`, so only new
  code is held to the rules. It lists shadowed names, complexity, and the plain throws of the libraries that have not
  moved onto a code yet. There are no old unused names, empty blocks or repeated keys left, and none may be listed, nor
  may an undefined name, nor a plain throw in a library that has moved (`test/lint-clean.test.mjs`). Never add to that
  list by hand; when you fix one of its faults the lint says so, and `npm run lint -- --prune-suppressions` takes it
  off. The one exception: when you move or rename a listed file, rename its entry in the list to match, as its
  old faults are not new. In `@rulecad/fixings`, and in fea's `fea.mjs` and `layout.mjs`, no line may run past 120
  columns, comments and texts included: write a long finding in pieces joined by `+` (a test's title may run on, as the
  formatter keeps it on its line).
- A small package is one `.mjs` file, or a few, each documented at the top and with JSDoc on what it exports (types
  are made from that: `npm run types` fails on a module whose declarations wouldn't be published). After making
  them, `npm run types` compiles a strict TypeScript project that imports every export of every typed package, with
  the declarations themselves checked (no `--skipLibCheck`), and each ```` ```ts ```` block in their READMEs the same
  way (`scripts/types-consumer.mjs`): an option a function reads that its `@param` leaves out, or a type that names
  something that does not exist, fails it. Type a table of figures with an explicit `@type` (a `Record`), or it is
  declared as a namespace. The main modules of frames, gears and printcheck start `// @ts-check`, so their JSDoc is
  checked against the code as the declarations are made. cad's library subpaths and pcb are typed too (the packages
  typed, in the order they are made, are `TYPED` in `scripts/types-guard.mjs`). No exported function may come out
  with `any` as a whole parameter or return type, as one does when its JSDoc block is missing or cut off from it (a
  comment or a `const` between the two): those there were in December 2026 are listed in
  `scripts/types-any-allowed.json`, and `npm run types` fails on a new one, and on one put right that is still listed,
  so the list only shrinks. Name what a function gives rather than `object`: frames' `FrameModel`, a `Solid` (a JSCAD
  geom3, `import('@jscad/modeling').geometries.geom3.Geom3`), the kit's `Finding`.
- A check gives findings in the kit's one shape, `{ level, text, code, values?, refs?, ... }`, its level `pass`, `info`
  (a note, neither a pass nor a fault), `warn` or `fail`. The type is written once, in `scripts/finding-type.mjs`, and
  `npm run types` copies it into each package that gives findings as `finding-type.mjs` (committed and shipped, so no
  package depends on another for it). Name it in JSDoc, `import('./finding-type.mjs').Finding`, rather than writing
  the shape out; a package that comes to give findings is added to the list in `scripts/types.mjs`, and
  `test/findings-shape.test.mjs` fails when a copy differs from the source. A test or filter that looks for faults
  reads `warn` and `fail`, not "anything but `pass`", which would count the notes.
- Input a library cannot take is refused in one way: `refuse(code, text, { field, got })`, written once in
  `packages/fea/refuse.mjs` (issue #481). It throws an Error whose message is `text`, in plain words, and which carries
  for programs the `code` (`'<package>.<what>'`, as `fea.grid`), the `field` refused and the value it `got`. A program
  branches on the code and the field, never on the words. The lint fails a plain `throw new Error(...)` in every
  library, and names the helper to use there (`REFUSES` in `eslint.config.mjs`). fea, flexures, topopt, frames, gears
  and pcb throw through fea's own; a library that does not depend on fea has a nearer one, held to the same shape by
  `test/refusal-shape.test.mjs`: fixings' is in `packages/fixings/util.mjs` and serves motors too, and variables'
  (`refuse`, from `@rulecad/variables`) serves shapes. `cad` throws its `CadError` (`packages/cad/lib/errors.mjs`),
  which carries a code the same way. model-link, printcheck and smooth still throw plain Errors, each recorded in
  `eslint-suppressions.json`: a package of these moves onto a code when it is next changed.
- Every code, a finding's or a refusal's, is listed in its package's `codes.mjs` with what it means and what to do
  about it (issue #503). `node scripts/codes.mjs` fails on a code the source gives that the list lacks, or one the
  list holds that nothing gives any more; `node scripts/codes.mjs --write` then writes the page of every code,
  `docs/guides/finding-codes.md`. A new code goes in the list in the same pull request.
- One statement to a line, and a step with a name rather than a long expression: where a condition or a sum runs past
  a line, give its parts names (`const reach = ...`, `const clear = ...`). Comments say why, in plain words, and a
  module starts with a few lines on what it is for.
- Names that live long say what they are (`fastenOf`, `profileModel`, `printer`). A name of one letter is for a short
  scope, and a few recur across the kit with one meaning each:
  - `d`: a design as found in the workspace (`locate(ref)` in `packages/cad/lib/design.mjs`: its project, name,
    source and JSON);
  - `b`: what building it gave (`build(d)`: its parts and their models);
  - `s`: a built assembly (`buildAssembly(ref)` in `packages/cad/lib/assembly.mjs`: its JSON as `s.a`, its parts,
    objects and motion);
  - `f`: a check's findings sink, called as `f(level, text, ...)`, which adds one finding to the list;
  - `p`: the parameters a part's function is given, and `m` the model made from them;
  - `e`: an error caught; `o`: an object of options; `i`, `j`, `k`: counters; `lo` and `hi`: a box's two corners.
  Any other one-letter name is set a line or two above where it is used; one used further away than that gets a word.
- The small packages depend on nothing but each other, and run in browsers as well as Node. Two tests hold that
  promise. `test/zero-deps.test.mjs` (in `npm test`) reads every module they ship, subpaths included, for anything of
  Node's (`node:` imports, `require`, `process`, `Buffer`, `__dirname`, `__filename`, `import.meta.resolve`), and for
  packages that depend on each other in a loop. `test/exports.browser.mjs` (in `npm run test:browser`) loads every
  entry and subpath in headless Chrome and runs the first JavaScript block of each package's README there, so that
  block must run as written. A block that cannot (it needs Node, or something only the reader has) says why on the
  line before it: `<!-- not run in a browser: needs a routed board's Circuit JSON -->`. A Node-only extra, offered
  under a path of its own and never imported by its package's main entry, is named in `NODE_ONLY` in
  `test/browser-promise.mjs` (today only `@rulecad/fea/threads`).
- Every JavaScript block of every package's README runs with node as written, as a reader who copies it into a file
  of their own runs it: `packages/<name>/test/readme.test.mjs` hands the README to `scripts/readme-blocks.mjs`, which
  runs each block in a folder of its own and, where a ```` ```text ```` block follows it, holds it to printing exactly
  that. So a block imports what it uses and sets up what it reads (the kit's rule sets as plain values, through
  `@rulecad/variables`' `resolve`, as the shapes README shows). A block that cannot run says why on a line just above
  it, `<!-- no-run: the file's shape, not code to run -->`; one that takes minutes says so,
  `<!-- slow: about seven minutes -->`, and runs with the slowest tests (its package's readme test passes `SLOW`).
  `node scripts/readme-blocks.mjs packages/<name>/README.md` gives each block's verdict, slow ones included.
- Every package, and the root, states one lowest Node in its `engines`: `>=22.13`, which CI tests exactly (Node
  22.13.0) beside the newest 24. Below 22.13 the sandbox that `cad` runs designs in cannot start, so no `cad` command
  works there: `cad` says so in one line and stops (`packages/cad/lib/node-version.mjs` reads the floor from cad's
  `engines`). `@rulecad/pcb` states `>=24`, because a library it draws with, `circuit-to-svg`, states Node 24
  (`test/pcb-leftovers.test.mjs` fails once it no longer does: name what else needs it, or lower pcb's floor).
  `test/engines.test.mjs` holds every package to that, and fails when anything a
  package installs (its dependency closure in `package-lock.json`) needs a newer Node than the package states: raise
  the floor everywhere, or list the package there as an exception with its reason, and say the new number in the
  READMEs.
- A script in `scripts/` that is both run as a command and loaded by tests asks `startedDirectly(import.meta.url)`,
  from `scripts/started.mjs`, before it does its work, and never compares `process.argv[1]` with its own path itself.
  Started through a linked folder (macOS's `/tmp` is one) the two paths differ as written, and a script that compared
  them ended at once, reporting success having done nothing (issue #877); the helper follows both to the file they
  name. `test/scripts-started.test.mjs` fails on a script that reads the path itself.
- Plain words in messages and docs: say what happened and what to do, for people who aren't programmers too.
- Designs are code: rulecad never runs code from a link, a rule file or a layout, and nothing may change that.
- **Code written from someone else's.** Write from papers, standards and datasheets, not from someone else's code.
  Code translated from another program stays under that program's licence, whatever this repository's licence says:
  only translate code whose licence lets you, and then give it an entry in the package's `THIRD-PARTY.md` (naming the
  file, the original, its copyright and its licence text) and list that file in the package's `files`. Say so at the
  place in the code too, in words such as "ported from". `test/notices.test.mjs` fails on any source that mentions a
  port, or a translation, with no such entry, and on any package installed with cad or pcb whose licence is not one
  of the usual permissive ones (MIT, ISC, BSD, Apache-2.0, CC0, 0BSD, MPL-2.0) until it is named, with the reason
  it is accepted, in `test/licence-exceptions.mjs` (take its entry out again when the package is no longer installed:
  `test/pcb-leftovers.test.mjs` fails on one left behind). Never commit a copy of code whose authors reserve its
  rights, even as a test aid: keep it outside the repository and say in the test where its numbers came from.

### Pull requests

- One concern to a pull request: one fault put right, or one thing added, with its tests, its documents and its change
  notes. Something else you noticed on the way is an issue of its own, or a pull request of its own.
- Small enough to review in one sitting: aim for a few hundred changed lines at most, not counting files a script
  writes (`docs/guides/finding-codes.md`, the copies of `finding-type.mjs`) or a test's fixture. A larger piece
  of work goes in as a series of pull requests, each of which leaves `main` working, rather than as one; say in the
  first what the rest will do.
- Link the issue: `Fixes #123` when the pull request finishes it, and GitHub closes it on the merge; `Part of #123` when
  it does not, and then it says on the issue what is left. Never put close, fix or resolve just before an
  issue's number (nor closes, fixed and the like) in any other sentence, in the pull request's text or in a commit
  message: GitHub closes the issue on merge, whatever the sentence says. (#970 said that an issue was not finished with
  one of those words, and its merge closed it.)
- Each one is based on `main` and goes into `main`, never into another pull request's branch: when that branch merges
  first, a pull request aimed at it never reaches `main`.
- It merges only when the `tests` check has passed on top of the current `main` (below, "Protecting `main`"). Two pull
  requests that each pass alone can break `main` together, as #601 and #604 did. So when `main` has moved since the
  check ran, bring the branch up to date (the "Update branch" button, or `git fetch origin && git merge origin/main`
  and a push), let the check run again, then merge. Each merge costs the next pull request one more run: bring up to
  date the one that merges next, not every open one.

### Tests

- New behaviour comes with a test. Fix a bug with a test that failed before the fix. New tests go in a file of their
  own (`packages/<name>/test/<topic>.test.mjs`, or `test/<topic>.test.mjs` across packages) rather than at the end of a
  package's `test.mjs`, so two pull requests don't add at the same place.
- The `cad` command's tests are a file per command or topic in `packages/cad/test/`: `rules`, `start` (the quick
  start, `cad new`, the command line), `commands` (the table of commands in `lib/commands.mjs`: help, and the
  options each command takes), `check`, `edit` (`cad set`, `add`, `move`, `remove`), `links`, `clone`, `fasten`,
  `measure`, `sandbox`, `assembly`, `mechanisms`, `holds`, `optimise`, `motors`, `gears`, `machine`, `build` (`cad
  order`, `plates`, `kit`), `examples` (TUTORIAL.md and EXAMPLES.md replayed), `docs-guides` (the
  guides on frames, machines and pilots in `docs/guides` replayed through `guide-replay.mjs`: a guide's command or figure
  that changes changes there too), `versions`, `frame`, `fittings`,
  `guides`, `frame-checks`, `frame-sizing` and `printed-beams`, each `<name>.test.mjs`. Add a test to the file of its
  command, or start a new file for a new one. A new command is a row in the table of commands
  (`packages/cad/lib/commands.mjs`: its usage, its help, the options it takes) and its run function in `RUN` in
  `packages/cad/lib/cad-command.mjs`; `cad help` and the check of its options follow from the row. The command itself,
  `packages/cad/bin/cad.mjs`, answers `cad --version` and `cad help` from the table alone and loads the rest only for a
  command that does work, so those answer at once: keep its imports to the table (`startup.test.mjs` holds it). Every file starts the
  command through `packages/cad/test/helpers.mjs`: `workspace()` makes a fresh workspace and gives its `cad()`
  runner, `write()` puts a file in a workspace, `object()` writes an object, and `CAD` is the URL of `packages/cad/` for reading the kit's own files. `cad(...)` is for a run
  that should succeed: it fails the test, with the command, its exit status and its output, on any other exit. A run
  that should fail is `cad.refused(want, ...)`, `want` being the finding or refusal code, or the words, it should print;
  a check whose findings are read pass or fail is `cad.findings('check', ..., '--json')`, which fails the test when the
  exit status disagrees with them; a test that reads the status itself takes `cad.run(...)`
  (`{ status, out, stdout, stderr, json }`), and
  `cad.with({ timeout })` stops a run that would hang. `done()`, from `workspace()`, removes the workspace when the
  test is over, and `remove(dir)` removes any other folder a test made: Windows refuses to remove a folder while
  anything still has it open, so both try again for a moment before they fail the test. Never give a test file a
  `workspace()` of its own, nor start `bin/cad.mjs` itself, nor remove a folder with an `fs.rmSync` of its own:
  `split.test.mjs` and `runner.test.mjs` in `packages/cad/test/` fail if one does. To find every
  run that fails at once, run the tests with `CAD_TEST_AUDIT=<file>`: each is listed in the file, with its test's line.
- **Codes first, one golden message per command, designs as files** (issue #462). A test reads a finding by its
  `code`, `values` and `refs`, and a refusal by its `code` and `field`, and matches only the key phrase of the words
  (`/4 mm of plastic round its middle/`), never the whole sentence: the code says what was found and the values what
  was measured, while the words stay free to be improved. A test that pins a sentence whole breaks when it is reworded
  or a rule set is added, far from the change. The one exception is each command's golden message: one assert per
  command matches the full wording of its main message, so that a change to it is seen and reviewed, and the line
  before that assert says `// golden message: <command>` (for `cad check`, one per check: `check frame.tip`).
  `test/long-matches.test.mjs` fails on an `assert.match`
  whose written-out pattern is over 120 characters anywhere else, and on two golden messages for one command in a
  package. Figures are compared with `relClose(got, want, share, what)` (within a share of the hand sum) or
  `absClose(got, want, tol, what)` (within a tolerance in the figure's units), and findings picked with
  `byCode(findings, code)` and `firstByCode(findings, code)`, from `test/assert.mjs`, rather than a copy of one's own.
  A design a cad test builds is a real JSCAD file in `packages/cad/test/fixtures/` (written in the designs' own style,
  as `packages/cad/templates` are), given to `object()` or `write()` as `testDesign('<name>')` from
  `packages/cad/test/helpers.mjs`; only a design made from the test's own figures stays in the test, in a template
  literal. A file is written into a workspace with helpers' `write(ws, file, x)` and a script run with node through
  its `runNode(step, args, { cwd, env })`, rather than an `fs.mkdirSync` and `fs.writeFileSync` or an `execFileSync`
  of the test's own: `runNode` fails the test with the step and all the script printed, and stops it if it hangs.
- A test never writes into the kit's own folders. To run cad on one of the kit's designs (the bench in
  `examples/bench`, say), copy its workspace, or the parts of it the test needs, into the `workspace()` first: cad
  copies each kit rule set a design reads into the workspace's `rules/` folder, so a run in `examples/bench` itself
  leaves files there that later tests and commits pick up (issue #839). After each part of the tests CI runs
  `node scripts/stray-files.mjs`, which fails the part and names each file under `examples/` or `packages/` that is
  new, changed or deleted and not in a `.gitignore`; run it yourself after a test you are writing.
- A check is tested on what it should fail as well as on what it should pass. A new check, or a fix to one, adds a
  seeded defect to `test/defects/`: a small mesh or design wrong in exactly one way, the finding it must give, and a
  good twin (the same shape made right) that must pass. `test/defects/README.md` shows how. A seeded defect for a
  library no case reads yet needs a check: a new file of its own, `test/defects/checks/<name>.mjs`, never an edit to
  a file other pull requests also change (a shared file is where two pull requests collide). A fix for a fault that
  already has a case marked `todo` takes the mark off in the same pull request: the end of the test run lists the todo
  cases that now pass. A new finding or refusal code in `cad` comes with a test that builds its fault and expects the
  code at fail or warn (a seeded defect, or a case in `packages/cad/test/`, such as `assembly-defects.test.mjs`), and
  CI's guard, `node scripts/check-codes.mjs`, fails without one; since issue #390 every code has one. A code `cad`
  gives only as a note or a pass (`mesh.ratio`, `poses`) has no fault to build: those are the `notes` in
  `test/check-codes.json`. A new one goes there only with a test that holds it at pass or info (the guard checks),
  and a code there that a test comes to expect at fail or warn is taken off it (`--prune`).
- **How CI runs the tests.** The test files are shared out over three jobs that run side by side
  (`npm test -- --shard 2/3` runs the second part on your machine): on Linux, on both Nodes, for every pull request and
  every push to `main`, and on macOS and Windows for a push to `main`. Two quick jobs, side by side, run the files
  that take under 18 seconds for a first verdict in a few minutes: half of them each
  (`npm test -- --quick --shard 1/2` and `2/2`; `npm test -- --quick` runs them all on your machine). The first of the
  two runs the format check, the lint and the guard on finding codes before its tests. `scripts/test.mjs` shares the
  files out by how long each took on CI, from the table at its top (`MINUTES`), and a file not in the table is a quick
  one. Every run lists, in its summary on GitHub (each job's "The slower test files"), the minutes each file of 0.3
  minutes or more took beside its time in the table. When a quick job warns that a quick file has grown slow, add that
  file to the table with its time. Any run warns of a file that took more than twice its time in the table (three
  times on Windows, which is slower at starting processes). One slow runner can do that, so act when run after run says
  it: find what made the file slow, or give it its new time.
  As one job the quick files took five to ten minutes by 26 December 2026, with about 470 of them, which is why they
  run in two: each half takes about three to five minutes and is stopped at twelve, about twice its time on a slow
  runner (`timeout-minutes` in `.github/workflows/test.yml`). A quick file that hangs is stopped there after five
  minutes (`--file-minutes 5`), so that the job fails naming it before its own limit, which names no file.
  When one part runs much longer than the others, refresh the table from three recent runs on
  `main` (the Linux, Node 24 parts: the median of the three for each file) and say in the comment above it which runs
  they were. A file's tests run one after another, and node --test starts a part's files in the order of their names, so
  a part takes at least as long as its slowest file, and longer when that file's name comes late: keep a slow command's
  tests apart from its quick ones, in a file of their own, and split a file that takes more than about ten minutes on CI
  into files of their own that share their fixture through a helper module (as
  `packages/flexures/test/lamina-catapult-fixture.mjs` does). The macOS tests are a job of their own that starts
  once both quick jobs have passed (GitHub has few macOS runners, and a pull request that fails a quick job need not
  hold one). When GitHub has no macOS runner for a part, it cancels the part after a wait in the queue (15 to 70
  minutes as a rule, up to four and a half hours, in the month to 28 December 2026); the `tests` check then passes if
  everything else passed, and says "macOS did not run: GitHub had no runner" in its log and in the run's summary
  (`scripts/ci-verdict.mjs` reads the run's jobs to tell such a part from one that ran and failed, which still fails the
  check). On a pull request, rerun the cancelled parts (`gh run rerun <run id> --failed`) when your change could behave
  differently on macOS; the nightly slow tests are the backstop. On `main` they are run again for you
  (`.github/workflows/ci-rerun.yml`): when every job that did not pass is a macOS part no runner took, up to five times.
  A run in which any job ran and failed, or one that a person cancelled, is never run again by itself. Nor is an old
  commit's: only `main`'s newest commit is run again, and a commit with a version to publish that npm does not have
  yet, so that the few macOS machines go to those. For any other, choose "Re-run failed jobs" yourself.
- **macOS and Windows on a pull request.** A pull request runs only the quick files there, in one job each: GitHub runs
  20 of this account's jobs at once, five of them on macOS, and with several pull requests open the full spread kept
  every one waiting. What is lost: a fault that shows only on macOS or Windows, in a file of the table (`MINUTES`), is
  found by `main`'s run after the merge, not before it. Publishing waits for that run to pass, so such a fault never
  reaches npm, but it is the next thing to put right. `.github/workflows/ci-red.yml` then opens one issue, when that run
  ends, or sooner if another test run of `main` ends first: it names the commit, the jobs that had failed by then and
  the first failing test. Nothing is added to it while it is open, and it is closed when `main` passes again (after a
  macOS failure, when macOS has passed too). A macOS part that got no machine opens nothing, and is no pass either. (A
  run ends when its last job does, and macOS parts may wait long for a machine: with no other run ending, the issue can
  come an hour or more after a Windows failure.) When your change could behave differently there (how a process is
  started, a path, a file's line ends) and a slower test covers it, or it mends such a fault, label the pull request
  `every platform` and push again: the run then tests every file on both, as `main`'s does. A quick file can take
  longer on these machines: only the Linux quick jobs warn of one grown slow, and a file slow only on them stays out of
  the table, or it would no longer run there on a pull request. (The other warning, of a file that took more than
  twice its time in the table, is given there too: it names only files the table already holds.)
- **Time limits on test files and the processes they start.** `scripts/test.mjs` stops a test file that runs past its
  limit, with every process it started, and the run fails, naming the file in the log and in the job's summary (issue
  #798: a file that hung held its part until CI cancelled the job, 50 minutes in, and the log never said which).
  A file's limit is five times its minutes in `MINUTES`, ten minutes at least (five in the quick jobs), and 160
  minutes in the nightly run of the slowest tests (twice the slowest time seen on macOS, whose runners differ the
  most: read the times above `SLOW_LIMIT` in the script before you lower a limit); a file stopped while it waited on a
  process it had started says which command and from which line of the test. On a slower machine, or to follow a file in a debugger, give one limit for every file instead:
  `npm test -- --file-minutes 30` (or `RULECAD_TEST_FILE_MINUTES=30`; 0 for none). Within a file, every process a
  cad test starts through `packages/cad/test/helpers.mjs` (`runCad`, the `cad()` of `workspace()`, and `runNode` for
  a script run with node) is stopped past eight minutes unless the test gives its own `timeout`, and the test then
  fails with the step and everything the process printed (`RULECAD_TEST_PROCESS_MINUTES` changes it; 150 minutes in
  the nightly run). A test that starts a process another way gives it a `timeout` and `killSignal: 'SIGKILL'`.
  Stop a run with Ctrl+C, or end the script's process, and it ends the tests it started and removes its temporary
  folders before it stops (not on Windows when the process is ended from outside, which gives it no chance to).
- **Count the work, not the clock.** A test that something is quick holds it to the work it did, counted (layers
  measured, cells looked at, a refusal made before anything was built, told by its message), not to a time: a time
  budget, or a ratio of two times, fails on a busy runner or under coverage for no fault of the change (issue #453:
  printcheck's 80 mm cube took 29 s of its 20 s budget under coverage). Times go in `scripts/bench.mjs`, which
  `npm test` does not run: `node scripts/bench.mjs` on a quiet machine, before and after a change that could make one
  of its cases slow. Some older tests still hold a generous time as a guard against a hang; do not add more.
- **Coverage and KiCad, weekly.** Once a week `.github/workflows/coverage.yml` measures how much of each quick
  package's code its tests run (`node scripts/coverage.mjs`, `--only fit` for one package) and fails when a package's
  branch coverage falls under its floor in that script. pcb's tests of what it hands to KiCad skip where KiCad is not
  installed, as on the test workflow's runners; `.github/workflows/kicad.yml` installs KiCad on Linux and runs pcb's
  tests with it, on each pull request that changes pcb and once a week.
- **Tests that run nightly.** The slowest end-to-end tests are skipped on pull requests: the EXAMPLES.md walk-through
  (`packages/cad/test/examples.test.mjs`, about half an hour alone), the bench's quadruped checked whole as
  `leg/crawl` and `leg/quadruped` (`packages/cad/test/bench-leg-crawl.test.mjs` and `bench-leg-quadruped.test.mjs`,
  about half an hour each), the frames and machines guides replayed (`packages/cad/test/docs-guides.test.mjs`, a few
  minutes each) and the fresh `--machine arm`, `leg` and `frame` workspaces checked from end to end
  (`packages/create-rulecad/test.mjs`, three to five minutes each). They run every night on `main` on every platform,
  and on any pull request that changes a CHANGELOG (a release pull request), EXAMPLES.md, those guides, those test files or the
  bench's leg project (`.github/workflows/slow-tests.yml`). To run them on your machine, set `RULECAD_SLOW_TESTS=1`
  (`RULECAD_SLOW_TESTS=1 node --test packages/cad/test/examples.test.mjs`), or run `npm test -- --slow`, which runs the
  files that hold them, with it set. A test that takes several minutes and checks the same as quicker ones can be marked
  the same way: give it the option `SLOW` (from `packages/cad/test/helpers.mjs` in cad's tests), as in
  `test('...', SLOW, () => { ... })`. A fault only these tests catch shows in the nightly run, not on the pull request.
- **create-rulecad's checks: each push and nightly.** On each push: the initializer's options and refusals
  (`packages/create-rulecad/test/options.test.mjs` and `packages/create-rulecad/test.mjs`), every printed part of the
  arm and the leg checked with no failure and no warning at every size offered that changes it
  (`packages/create-rulecad/test/stranger.test.mjs`, with `packages/create-rulecad/test/arm-sizes.test.mjs` for the
  parts the arm's sheet changes), the frame's sizes standing (`packages/create-rulecad/test/sizes-stand.test.mjs`), and
  the `fresh-install` job (`test/fresh-install.sh`, on Node 22.13.0 and 24), which runs the packed create-rulecad
  through `npm exec` as `npm create rulecad` would, refuses the form without `--`, installs an arm's and a leg's
  workspace from their own `package.json` with no link to this repository's modules, and checks a part of each.
  Nightly (`.github/workflows/slow-tests.yml`, the tests marked SLOW): the whole assemblies, `arm/arm` with its plot,
  `leg/stand` with its step of a gait, and each `frame/box` offered, every printed part of the arm at every sheet
  (`packages/create-rulecad/test/arm-sizes.test.mjs`), and `arm/arm` from cold under a 1 GB heap with the cad process's
  peak memory under 1 GB (`packages/cad/test/assembly-memory.test.mjs`).
- **The examples sweep.** Every night, `cad check` runs on every object and assembly in `examples/` and what each says
  at warn or fail (its codes, not its words or figures) is compared with `examples/expected-findings.json`, which gives
  the reason for each one (`scripts/examples-sweep.mjs`, run by `test/examples-sweep.test.mjs` among the slow tests; the
  quadruped's `leg/crawl` and `leg/quadruped` are left to their own tests). It fails when a design gains a warning or a
  failure the list does not have, or no longer gives one the list has. So a pull request that moves an example's
  verdict (a new check, a check made stricter or looser, a design changed) updates the list in the same pull request:
  run `node scripts/examples-sweep.mjs --only <design> --write` for the designs it moves (`--only bench/launcher/`
  for a project; with no `--only` it checks them all, an hour or more), then write the reason for each new entry. A
  new example design goes on the list the same way: a quick test, on every pull request, fails until it is there and
  every entry has its reason. Fix the design instead where the new finding is right and the fix is small.
- **The dimension diff.** Every pull request's checks include a table of what the change moves in the kit's own
  designs (the `dimensions` job; `scripts/dimension-diff.mjs`, whose top says all it does, and whose `--help` prints
  its options). Run it yourself with `node scripts/dimension-diff.mjs main .` (your working tree against `main`;
  `--only <text>` for some objects, `--md` for the table). Its first lines say how many of how many objects were
  compared and how the rest divide: made from the same files at both, built again alike, differing, or not compared;
  each one not compared is listed with why (left out, stopped for its memory, or its build fails the same way at both
  commits). When `package-lock.json` differs, each commit is built with the dependencies its own lock names (installed
  once with `npm ci` into the temporary folder, about 20 s and 900 MB), or the summary says it was not. It keeps a copy
  of each commit it builds in the system's temporary folder: copies unused for a day go at its next run, and `--clean`
  removes them all. A pull request labelled "no size change" fails when the table has a row. Its tests are
  `test/dimension-diff*.test.mjs`.

## Releasing

A pull request never changes a package's `version`, its CHANGELOG's headings or `package-lock.json`: when several
pull requests each did, every merge left the others in conflict. Instead it adds a change note for each package it
changes, a file of its own in that package's `changes` folder (any name, say the branch's):

```md
---
title: printed bolts into slot nuts
bump: minor
---
### Added

- What changed, for someone upgrading a workspace. Say whether any printed size moved, and why.
```

`bump` is `patch` (the default) for fixes and `minor` for anything new, and for any change that newly fails a design
that passed or refuses input that was taken, even when it is the fix for a fault: a patch never stops a design
building ([STABILITY.md](STABILITY.md) gives the whole policy, and which packages are stable). Where an issue names a
bump, STABILITY.md decides, whatever the issue says: when the two differ, say so in the pull request. In the design
format, a change that breaks an existing design or an earlier print's fit is major, and is a version change made by
hand.
`title` is a few words for the release's heading.

The headings a note's entries go under are `### Added` (something new), `### Changed` (something that works
differently), `### Deprecated` (something that still works but will go: say what to use instead, and keep it working
for at least one minor), `### Removed` (anything taken away, whether it was deprecated first or not: a name no longer
exported, an option, a field or a command that is gone) and `### Fixed`, with `### Printed sizes that moved` where a
size moved. A note uses these six, written so, and no other: a figure that moved and is not a printed size goes under
`### Changed` or `### Fixed`. The release groups every note's entries under these headings in the package's CHANGELOG,
and the version's GitHub Release opens with that section.

**The upgrading line.** What someone upgrading has to do, or that there is nothing to do, is a paragraph of its own that
begins `Upgrading:`. It belongs to the entries above it under the same heading, so write it as one paragraph, after the
last of them. A note with entries under two headings writes one under each heading that needs it. The release keeps each
note's entries and their upgrading paragraph together, and under each heading it puts first the notes that have one: an
entry with none would read as covered by the next note's "nothing to change".

- Where a note has several headings and only one upgrading paragraph, at its very end, the release takes it to speak of
  what changed, and moves it to the end of the note's `### Changed` entries (or `### Deprecated`, or `### Removed`,
  whichever the note has). If you mean what is under the last heading, write one under `### Changed` too.
- It stays where you wrote it under `### Printed sizes that moved`, and in a note with none of those three headings.
- Written any other way (`*Upgrading:*`, `To upgrade:`, a heading `#### Upgrading`, two such paragraphs in a row), the
  release does not know it for one, or does not move it. `**Upgrading:**`, and `- Upgrading:` as the last item of a
  list, are read too.
- The release cannot place one that closes a note with two of those three headings, one with no entry above it, or one
  with entries below it under the same heading. It refuses to run, and the change-note check (below) fails first, on
  the pull request, naming the note and the paragraph.

Each `changes` folder keeps a `README.md`, which is not a note: the release leaves it, and the folder, in place. (When a
release emptied the folder, git forgot it, and a pull request rebased across that release had its note moved beside
the package's files, where no release reads it.) `test/change-notes.test.mjs` fails on a note anywhere in a package
outside its `changes` folder, and the release refuses to run while one is there. A note's name ends in `.md`, in any
case (`fix.MD` is read too); the release also refuses while a `changes` folder holds any other file (a `.txt`, a
`.markdown`), since it would leave that out without a word. Hidden files such as `.DS_Store` are left alone.

**The change-note check.** A pull request that changes a file a package ships (any file `npm pack` puts in it: its
code, its README, its `package.json`) and adds no note to that package's `changes` folder fails the `change-notes` job
of the tests, and with it the `tests` check: without a note no release carries the change, and it sits on `main`
unpublished. Tests, the `changes` folder's README and files outside `packages/` need no note, and neither does a release
pull request or a new package (their versions change). For a change nobody installing the package would notice (a
comment, a typo in a README), label the pull request `no change note` and re-run the failed jobs: the job reads the
labels when it runs.

The job also reads each note the pull request adds or changes (older ones are left alone), and the label excuses none
of this. It fails on a note the release would refuse: one it cannot read, or one whose upgrading line it cannot place
(above). And it fails on one whose form would mislead a reader of the CHANGELOG:

- a heading other than the six above;
- an entry, under any heading but `### Removed` or `### Deprecated`, that says a name in backticks is gone, removed,
  taken away or deprecated, that something is no longer exported, or that a name works for one more release (in its
  upgrading paragraph too). When nothing of the package's was taken away (a message that is gone, a file a command
  removed), add the line `removals: checked` to the note's front matter;
- `bump: patch` on a note with a `### Removed` heading: a removal is a minor ([STABILITY.md](STABILITY.md));
- a heading with no entry in the whole note, or a line in a block of code at the margin that begins `##` or `###`,
  which the release would take for a heading: indent the block under its entry;
- an upgrading line written in another form than those above.

Where the release will move an upgrading paragraph to another heading, the job says which, and does not fail.
`node scripts/notes-check.mjs --base origin/main` runs the same check on your branch. When a release goes out with
notes still waiting (a pull request merged after the release branch was made), the publish run warns and names them:
their changes went out in the release's files, and the next release's CHANGELOG names them.

When a batch of pull requests has merged, a maintainer makes the release on a branch from `main`:

```sh
node scripts/release.mjs --dry-run   # what it would release, and the order to publish in
node scripts/release.mjs             # versions, CHANGELOG sections, the notes removed, ranges raised, the lockfile
node scripts/release.mjs --help      # the options; it refuses any other and changes nothing
```

and opens it as the release pull request. A release is made under Node 24, whose npm 11 is the one the workflows use:
npm 10 writes `package-lock.json` another way, so under any other npm the script stops before it writes anything, and
says so (`--no-install` leaves the lockfile alone). The `lockfile` job of the tests holds every pull request to the same:
it fails when `npm install` under Node 24 would change `package-lock.json`, or when it has lost any of its `libc` fields,
which npm 10 leaves out and npm 11 does not put back. `node scripts/lockfile-check.mjs` under Node 24 looks. To put the
file right, take `main`'s (`git checkout origin/main -- package-lock.json`), then run
`npm install --package-lock-only --ignore-scripts` under Node 24.

A package whose dependency's new version its range no longer allows is
released too, as following it, and so is a package that bundles a released one: the viewer copies printcheck, robots
and model-link into its site when it is packed, so its `package.json` lists them under `bundles`, and it is released
with every release of theirs. The release reads ranges as npm does (`^1.2.3`, `^0.2.3` for 0.2 only, `^0.0.3` for
0.0.3 only, `~0.2.3`, an exact `0.2.3`, `>=` and `<` and the like, and alternatives joined by `||`), and refuses one in
any other form rather than guess. It raises a released package's caret, tilde and exact ranges on another released
package to the new version, keeps any other range that allows it, and refuses, writing nothing, one that does not.
`create-rulecad` keeps cad's range in its code (`const CAD` in `index.mjs`, the cad a new workspace gets): the release
raises it as it raises a range in `package.json` (the list is `PINS` in `scripts/release.mjs`). The example
workspaces (`examples/bench/package.json`, `examples/thin-picro/package.json`) are not packages and are never released,
but they name the kit's packages a copy of them installs: the release raises their ranges on a released package the
same way, and checks their lowest versions against npm with the rest (`EXAMPLES` in `scripts/release.mjs`). Before it plans
anything, a dry run or a real one asks npm for the versions of every package an internal range names, and refuses
while a range's lowest version (`0.3.0` in `^0.3.0`) is one npm does not have: such a range promises a version nobody
can install. Ranges are not raised on every release, only those of packages released together, since raising one
changes a shipped `package.json` and would release every dependent each time. Merging it to `main` publishes, in this
order (`.github/workflows/publish.yml`):

1. **The tests, on every platform.** The `test` workflow runs on the merge: Linux with Node 22.13.0 (the floor) and the
   newest 24, macOS, Windows, the browser tests and the fresh install (the packages installed as a stranger installs
   them). Nothing is published unless every job passes.
2. **The plan.** When that run passes, the `publish` workflow starts. Its first job, which can only read, checks out
   the commit that was tested and says which versions aren't on npm yet (`node scripts/publish-plan.mjs`). When none
   is, the run ends there: "nothing new to publish". What goes out is always the commit that was tested, even when
   `main` has moved on since, and of its versions those that commit set. A version the commit before it had already
   was set by an earlier commit: when it is still not on npm, it goes out from this commit only if the package's files
   are the same as at the commit that set it; otherwise it is left out, and the publish job fails once it has
   published the rest (below). A run never publishes a version below the one npm gives as latest, so a late run of an
   older release can't set npm back. Each question the plan asks npm is given 60 seconds (`RULECAD_NPM_SECONDS`
   changes it): when npm does not answer, the plan stops and names the package it asked about, and nothing is
   published, rather than the job waiting until GitHub cancels it with no word on why. Run it again when npm answers.
   The releases job below asks npm the same way, and stops the same way, naming the package.
3. **Publishing.** Only then does the publish job run, in the GitHub environment `npm-publish`. It is the only job
   that can publish to npm; it installs with `npm ci --ignore-scripts` (no dependency's install script runs there) and
   runs no tests, since they have passed already. Each version goes out with provenance. It fails, after publishing
   what it can, for a package new to npm (below) and for a version left out because its files have changed since its
   release: a red run, not a warning in a green one, so no release is lost unnoticed.
4. **The GitHub Releases.** A last job, which can write to the repository but cannot publish, makes a release for each
   version that went out, tagged at the tested commit: the one that was published. Its notes are the version's section
   of the package's CHANGELOG at that commit, with the commits that changed the package since its last release below
   it (a version with no section gets the commits alone, and its notes say so). npm can take several minutes to
   list a version it has just accepted, so the job asks again every half minute, for up to ten minutes over the whole
   run, and says in its log how long each version took to appear. A version still not listed by then gets no release
   and the job fails, naming it; once npm lists it, choose "Re-run failed jobs" on the run to make the missing
   releases (only those are made).

**A version that never reached npm** (a release whose publish run failed, then was overtaken by the next) leaves a
CHANGELOG section nobody can install. `node scripts/changelog.mjs --fold --dry-run` names each one, from npm's list
of the package's versions, and without `--dry-run` moves it into the section of the next version npm has, under the
same headings, with a line saying so; open the result as a pull request. The docs site's "What's new" page
(`docs/whats-new/`) shows the newest section of every CHANGELOG.

**While a release is being published** (from its merge until its publish run has finished, about an hour), other
pull requests may merge as usual: the release's run publishes the release commit's own files, so nothing merged after
it goes out under its numbers, and the later commits' runs publish none of its versions whose files they changed.
Merge the release pull request as one commit (squash, or a merge of a branch with the one commit `release.mjs` made),
so that one commit sets every version. Two things to avoid in that hour: a second release pull request (two releases' runs waiting at once is how one gets
cancelled, below) and a force-push to `main` (a run publishes only a commit still in `main`'s history).

Runs of the publish workflow wait for each other, one at a time. GitHub keeps only one waiting: when a third arrives,
the one waiting is cancelled. When that was the release commit's run (or the release commit had no run of its own,
merged with others at once), a later run publishes the release's versions whose packages it left unchanged, and fails
for the rest with an error that the version "was set by an earlier commit": open the release commit's run in the
Actions tab and choose "Re-run all jobs", which publishes the release commit, not `main`'s latest. (A later run that
comes while the release commit's own run is still waiting fails the same way; that run, when it comes, publishes the
version, and the runs after it are green again.)

A **blocked release** starts again in one of these ways:

- The tests failed or were cancelled: put the fault right in a pull request, or, for a passing test that failed by
  chance, open the test run on `main` in the Actions tab and choose "Re-run failed jobs". When the run passes,
  publishing follows on its own.
- The tests passed but GitHub had no macOS machine for some parts, so the run shows as failed: there is nothing to do at
  first. `ci-rerun.yml` runs those parts again, up to five times, and when they pass it makes sure that a publish run
  follows. It does so for a release commit until its versions are on npm, whatever has merged since. If the release's
  own run can no longer publish a version, it runs a later commit that still can (the package's files unchanged since).
  It looks when a test run or a publish run on `main` ends without passing, and every half hour (GitHub can start a
  schedule late), at runs of the last 24 hours only. One look starts one publish run at most, the oldest commit's
  first, and none while another is under way, so that none is cancelled in the queue. When it gives up, it leaves a
  warning on its own run ("macOS not tested", in the Actions tab under "run main's tests again"): choose "Re-run failed
  jobs" on the test run yourself, when GitHub has machines again.
  Re-runs by hand count towards the five.
- The publish run stopped part way (a time limit, npm unavailable) or was cancelled: open the release commit's run in
  the Actions tab and choose "Re-run all jobs" (or `gh run rerun <run>`). It publishes the release commit again,
  whatever has merged since. Or start one by hand: `gh workflow run publish.yml` from `main` publishes `main`'s latest
  commit, and `-f sha=<its whole id>` after it names an older one. The commit must be in `main`'s history, its test run
  must have passed, and only the versions that commit set go out. Whatever is already on npm, and every release already
  made, is left alone.
- The release's tests fail for a real fault: its versions never reach npm. Put the fault right in a pull request,
  then make a new release; the versions skipped are never used.
- To see what a run would publish without publishing anything, start it on another branch:
  `gh workflow run publish.yml --ref <branch>`. It runs the plan, and stops there.

The package table on the front page (README.md) is written from each package's `package.json`: after adding a
package, or changing one's description or dependencies, run `node scripts/readme-table.mjs` (`test/readme-table.test.mjs`
fails until you do). A description is 300 characters at most, and a package's `homepage` is its page on the
documentation site, `https://jonibach.github.io/rulecad/docs/<folder>/`.

A **new package** has to be published once by hand first: npm only lets the workflow publish packages that already
exist. The workflow notices one before publishing anything and prints the commands (publish it, run `npm trust` for
it, then re-run the same publish run). Run them one at a time: each asks for two-factor in the browser. `scripts/trust.sh`
trusts the publish job only: the workflow file `publish.yml`, in the environment `npm-publish`.

`scripts/first-publish.sh` does both for every package npm has not seen (`--dry-run` says what it would do). It stops,
publishing nothing, when the checkout has uncommitted or untracked files, when the commit checked out is not on
`origin/main` (it fetches first), or when a package's own tests (`test.mjs` and `test/*.test.mjs` in its folder) fail
here. It publishes in the order `scripts/publish-plan.mjs` gives: each package after the new packages it depends on;
naming a package without a new package it depends on is refused.

**Placeholders.** npm holds a `0.0.0-stage` version of every package, made when they were first set up: it installs an
empty package. `scripts/deprecate-placeholders.sh` marks each one deprecated (`--dry-run` first). The owner runs it,
logged in to npm, with one two-factor approval per package: trusted publishing cannot deprecate.

**npm behind `main`.** The workflow `npm-behind.yml` runs every morning (and by hand: `gh workflow run npm-behind.yml`).
Its job, "npm has main's versions" (`scripts/npm-behind.mjs`), fails naming each package whose version on `main` npm
does not have, six hours or more after the commit that set it: a publish run that failed or never came, so the
README on GitHub may describe functions the installed version lacks. Re-run that release's publish run (above), or
publish a new package by hand. When npm cannot be reached it fails saying so, having checked nothing: run it again later.

**Protecting `main`.** A ruleset in the repository's settings (Settings, Rules, Rulesets) lets a pull request merge
only when the `tests` check has passed: a job of `test.yml` that passes only when both quick jobs, the `change-notes` and
`lockfile` jobs and every part of the tests that ran on each platform (Linux on Node 22.13.0 and 24, macOS, Windows)
passed, or a macOS part found no runner and the check says so (above), so the ruleset names one check, whatever the parts are called. A failed or cancelled
`tests` check blocks the merge. The same rule has a box, "Require branches to be up to date before merging": ticked, it
blocks a pull request whose check ran before `main` last moved. (GitHub's merge queue, which would bring each one up to
date by itself, is offered only to repositories an organization owns, and this one is a person's.) Where the ruleset
isn't set up yet, keep to the same rules by hand: never merge with a `tests` check that failed or was cancelled, or
that ran on an older `main`.

## The wiki

The wiki's pages (the reviews and the progress reports, at https://github.com/JoniBach/rulecad/wiki) are edited in
`wiki/`: one `.md` file to a page, named as the wiki names it. `Home.md` is the front page, and a link to another page
is that page's file name without `.md`. A change to a page goes through a pull request like any other change. Once it
is on `main`, the workflow `.github/workflows/wiki.yml` copies the folder to the wiki with `scripts/wiki-publish.mjs`,
in a commit that names `main`'s commit. To start it by hand: `gh workflow run wiki.yml`.

- An edit made on the wiki itself to a page the folder holds is overwritten by the next publish. Make the edit in
  `wiki/` instead.
- A page that is only on the wiki is left alone, and the publish names it in its log: a page is never deleted by a
  publish. To bring such a page under review, add its file to `wiki/`. To remove a page, take its file out of `wiki/`,
  then delete the page on the wiki.
- `wiki/` holds pages and nothing else. A sub-folder, a link or a file that is not `.md` stops the publish before it
  writes anything, and `test/wiki-publish.test.mjs` fails on the pull request that adds one.
- Two names that differ only in the case of their letters (`Home.md`, `home.md`) stop the publish too, whether both
  are in `wiki/` or one is on the wiki. Windows and macOS keep one file for the two, and Linux keeps two.
- Git changes no line end in `wiki/` on any machine (`.gitattributes`), so a page is published as it was written. A
  `.gitattributes` on the wiki itself can have git change a page as it is stored there: the publish then stops, names
  the page and publishes nothing.
- Publishes wait for each other. GitHub keeps only one waiting and cancels it when another arrives, so a cancelled
  `wiki` run is no fault: the later run publishes `main` as it is then.
- The publish never runs for a pull request, and only on `main` of this repository.
- The pages are dated reviews and reports, kept as they were written. So the tests that hold the other documents to
  today's file names, Node versions and commands leave `wiki/` out (`test/docs-relative-links.test.mjs`,
  `test/engines.test.mjs`, `test/create-commands.test.mjs`).

## Security problems

A way round the design sandbox or the trust list, a model link that does more than show a model, or anything else
that could harm someone using rulecad: report it privately, not in an issue or a pull request.
[SECURITY.md](SECURITY.md) says how, what it covers and how soon a reply comes.

## Conduct

Be kind, and assume good intent. Help people who are new to this; most of the people who'll use rulecad are.
Everyone here keeps to the [code of conduct](CODE_OF_CONDUCT.md) (the Contributor Covenant), which also says how to
report a problem with someone's conduct privately.
