# Front-end readiness: the kit in a real browser, and cad as a web IDE back end

Status: complete (27 Nov 2026, commit e71ed25). Files finished: test/chrome.mjs, packages/cad/lib/host.mjs, design.mjs,
live.mjs (server and page), player.mjs (head and data), bin/cad.mjs main() and the check/status/links/edit/why helpers,
docs/build.mjs assets section, docs/src/demos/topopt-worker.mjs; every browser package exercised from its README in Chrome.

## Assessment

The small packages really do run in a browser. Loaded straight from the repository's files into headless Chrome 158 (no
esbuild, no CDN), all fifteen that the README calls browser packages ran their README's first example and returned the
README's numbers; no `node:` import, `Buffer` or `process` was reached. The template's soap tray can be built from its
own .json and .js and print-checked entirely in the page, giving the same nine print findings as `cad check --json`,
with the build in 10-34 ms. manifold-3d's WASM engine loads and works in the page too. That is a real achievement and
the zero-dependency discipline is what made it possible.

But "the same in a browser, no build step" holds only for someone who already knows how to make an import map, shim
JSCAD's UMD build and serve JSON modules, and none of that is written down (G5). Off the main thread nothing works as
published: a Worker cannot use the page's import map, so every package that imports another needs a bundler (G4), while
the heavy calls are synchronous: a 105k-triangle print check freezes the page for 6 s, a topology run for 34 s, and
even the soap tray's check for 0.8 s. frames costs 309 requests to load (G6).

`cad` is not yet a web IDE back end. Its core cannot load in a browser (G1, confirming the architecture unit's A1 in a
real page), its "memory host" seam needs an environment variable to work and, worse, silently runs designs outside the
sandbox with full Node rights (G2, G3). The findings `cad check` prints are composed inside bin/cad.mjs, and so are
status and links (G8), so the calls an IDE needs most are not library calls. The --json output is rich, tested and
mostly well behaved, but it is not a contract yet: no schema or version, two top-level shapes, a polymorphic `at`,
undocumented keys and generic or duplicated error codes (G9).

## Go / no-go for a front end

- GO now: a local web IDE as a Node server plus a browser page, where the server runs `cad <cmd> --json` (or imports
  cad's lib in a long-lived process) and the page uses the small packages for instant feedback (variables to resolve
  sliders, JSCAD to rebuild, printcheck in a worker, model-link and the viewer to show). Do first: G8 (lib/check.mjs,
  lib/status.mjs, links into lib), G9 (an output schema with a format version), G11 (Host check plus a session token),
  and architecture A11 (a workspace per host, not per process).
- GO now: live playgrounds of the small packages on the docs site (gears, motors, fea, flexures have none), once a
  browser guide (G5) and worker entry points (G4) exist.
- NO-GO: cad running in the browser (open a workspace in a page and build/check it there). Needs A1's host split, design.mjs
  not hashing package sources at import (G1), a design sandbox that is a Worker or sandboxed iframe rather than a child
  process, and a lazily loaded catalogue (G6).
- NO-GO: using memoryHost as the per-request workspace of an IDE server until G2 is fixed.
- NO-GO: advertising --json to third-party tools as stable until G9's schema exists.

## Strengths
- All 15 browser packages run unmodified from source in real Chrome and give the README's numbers (run-readmes.mjs).
- The soap tray's whole build plus print check runs in a page in under a second, with findings identical in code and
  level to `cad check --json`.
- The heavy numerical code is not slower in Chrome than in Node (printcheck 6.0 vs 5.6 s, topopt 33.6 vs 31.9 s).
- manifold-3d WASM loads in the page through `ops('manifold')` with no extra setup beyond the import map.
- player.mjs, threemf.mjs, jsonedit.mjs, parts.mjs, animate.mjs, inplace.mjs and lib/fixings.mjs already load in a page:
  a useful start for a browser-side cad.
- Errors are data: every refusal in --json carries a code, a message, the file and the JSON path to jump to, and
  edits return before/after changes with `--dry-run`; 163 `--json` uses in cad's tests pin much of it.
- live.mjs is a sound seed for an IDE server: HTTP in a worker, Server-Sent Events, an Atomics stop flag, a POST guarded
  by Origin, step history for scrubbing.

## References checked against
- Chrome behaviour: import maps do not apply to module workers (observed in Chrome 158: "Failed to resolve module
  specifier"); JSON modules need `with { type: 'json' }` and an application/json response (observed).
- @jscad/modeling 2.12 package contents (dist/ has only the UMD jscad-modeling.min.js; main is CommonJS src).
- Earlier units: architecture.md (A1, A2, A3, A11), cad-cli.md (F12), journey-libraries.md (CDN loading), viewer-links.md.


## Findings (added as found)

Harness (all scripts in scratch/gap-browser-frontend-readiness/): `harness.mjs` serves the
repo root unchanged and writes an import map from every packages/*/package.json `exports`; `jscad.mjs` is a two-line shim
round JSCAD's UMD build; `t/<pkg>.mjs` is each README's first example; `run-readmes.mjs <pkg...>` runs them in headless
Chrome 158 through test/chrome.mjs; `run-bench.mjs` times printcheck, fit and topopt on the main thread and in a module
worker (`RW=1` serves a copy with bare specifiers rewritten, as a worker needs); `node-bench.mjs` is the same work in Node.

### Measured: every browser package's README example runs from the repo files in real Chrome (strength, reproduced)
`node run-readmes.mjs printcheck fit model-link variables versions keyboard-layout robots fea topopt shapes gears motors fixings frames flexures`:
all 15 return the README's figures (printcheck 9 passes on a 20x4x12 box; fit 0.05; variables inner 137.48; versions
major 2.0.0; robots 352/352 reachable, 170 blocks; fea compliance 29.857; gears centre 30 contact 1.63; motors NEMA 17
16.69 N.m out; fixings M3 clearance 3.5, pilot 2.9; frames 75 profiles, HFS5 area 182.5 Ix 7425; flexures k 0.168,
travel 16.9). No `node:` import, `Buffer` or `process` is reached by any of them (grep of the 15 packages: every hit is
the word "node:" inside a string or comment). Two of my own transcription slips (I dropped `tweak`, renamed axes) were
refused with exact messages, which is itself good behaviour.

Load cost, cold, localhost (requests / of them JSON / ms to first result):
| package | requests | JSON | ms |
|---|---|---|---|
| printcheck | 4 | 0 | 180 |
| variables, versions, fit, fea, keyboard-layout | 2-4 | 0 | 10-106 |
| shapes (+JSCAD UMD 0.6 MB) | 10 | 0 | 96 |
| gears | 10 | 0 | 104 |
| fixings | 60 | 38 | 218 |
| motors | 72 | 48 | 556 |
| flexures (README leaf only) | 99 | 38 | 371 |
| frames | 309 | 261 | 826 |

### Measured: the soap tray, built and print-checked entirely in a page (strength, with a caveat; reproduced)
`node run-readmes.mjs soap` (t/soap.mjs): fetch the template's soap-tray.json and .js, `resolve()` it against
`@rulecad/rules/x1c.json` (a JSON module), import the design from a Blob URL, run `main(v)` with JSCAD, triangulate,
`lint()` and `check()`. Result: lint pass plus the same nine print findings, codes and levels identical to
`cad check home/soap-tray --json` in a copy of the template (sizes 110 x 75 x 12 against cad's 109.9995 x 75.0005 x 11.9999:
cad's cached build round-trips through quantised faces). Warm timings in the page: build 10-34 ms, check 717-878 ms
(244 triangles; 636 at 180x120 with 8 mm pitch). Node gives the same 870-1040 ms, so this is printcheck's per-layer cost,
not the browser (with a 2 mm layer the same check takes 267 ms). So a front end can do the soap tray's whole
build-and-check loop in the page today, but **only by bypassing cad**: it re-implements cad's glue (which rule sets,
the printer object `values.x1c`, triangulation, lint, schema findings) by hand.

### G1 (high, reproduced) cad's core cannot load in a browser, and the "memory host" seam does not get it there
`node run-cadload.mjs @rulecad/cad/host @rulecad/cad/design ...` in Chrome: host, design, workspace, edit, explain,
schema, links and lib/live.mjs all fail to load (they import node:fs, node:path, node:module, node:url, node:crypto,
node:child_process at top level); only threemf, errors, player, jsonedit and parts load. This confirms architecture A1
in a real browser. design.mjs also does real work at import time that has no browser equivalent: it hashes every source
file of six helper packages with `fs.readFileSync` (design.mjs:150-158) and `createRequire('@jscad/modeling')`
(design.mjs:41-42), so even a stubbed `node:fs` would not let it load. Impact: a web IDE cannot call build/check in the
page; it must either run a Node back end or re-do cad's glue (previous section). Fix: as A1 (a Node-free core with
host-only file access), plus computing the build-cache salt at publish time (a generated `version.json` digest) instead of
hashing sources at import.

### G2 (high, reproduced) under memoryHost a design runs in-process with full Node rights: the sandbox is skipped silently
design.mjs:246 runs the sandbox only when `host.name === 'node'`; any other host (memoryHost included) imports the
design in the tool's own process via a data: URL (host.mjs:58-62). Repro (`memhost.mjs`, run from /tmp with
`CAD_WORKSPACE=/rulecad-memory-gbf`): an in-memory design `evil.js` that does `import fs from 'node:fs'` and writes
`/tmp/rulecad-review/scratch/gap-browser-frontend-readiness/PWNED.txt` builds without a word, and the file exists after
(`design wrote a file on disk through memoryHost: true`). memoryHost is the seam the code itself names for "later, a
browser" and the natural way to give a local web IDE's server one workspace per request; done that way, every design a
user opens (a shared or cloned one included) runs unsandboxed with no `cad trust` prompt. Fix: decide sandboxing by
trust, not by host name; give the host a `runDesign` hook so a memory host can still use the child-process sandbox (send
the source text to it), and refuse to run in-process unless the caller passes `{ trusted: true }`.

### G3 (medium, reproduced) memoryHost only works if CAD_WORKSPACE names its root before the first import
Same script without `CAD_WORKSPACE`: `locate('home/soap-tray')` throws "no design at ..." (design.mjs:56) because
workspace.mjs fixes `WS` from the process's cwd and environment at import time, not from the host. The project's own
test (packages/cad/test.mjs:1622-1641) passes only because it sets `CAD_WORKSPACE: root` in the child's environment.
With it set, the soap tray builds and checks in memory in 795 ms (import of design.mjs 449 ms), writes nothing to disk,
but the library prints "copied the x1c rule set into rules/x1c.json: yours to keep and edit" on the console, a CLI
message from library code. Extends architecture A11 (one workspace per process) with the fact that the seam's own test
depends on it. Fix: `memoryHost({...}, { root })` should be the workspace (workspace state read through the host, held
per host); return notes as data rather than printing.

### G4 (high, reproduced) no package can run in a Web Worker as published: workers cannot use the page's import map
`RW= node run-bench.mjs printcheck,fit`: in a module worker, `import('@rulecad/fit')` fails with "Failed to resolve
module specifier '@rulecad/fit'" (Chrome 158 has no import maps in workers); printcheck alone works there only because
it imports nothing. Every package that imports another (fit, topopt, versions, shapes, gears, motors, fixings, frames,
flexures) needs a bundler or a rewrite to run off the main thread. The docs site knows this and patches it: docs/build.mjs:40-45
rewrites topopt's `from '@rulecad/fea'` into `'./fea.mjs'` by string replacement and throws if the import ever moves.
Measured cost of staying on the main thread (Chrome, this machine):
| work | main thread | page frozen for | in a worker (rewritten imports) | page frozen for |
|---|---|---|---|---|
| printcheck, 105,340-triangle sphere | 6.0 s | 6.1 s | 5.95 s | 0.15 s |
| fit `closest`, two 50,880-triangle spheres | 0.63 s | 0.74 s | 0.84 s | - |
| topopt README example (140x40 cells, 196 steps) | 33.6 s | 33.7 s | 39.0 s | 0.16 s |
| soap tray print check (244 triangles) | 0.72-0.88 s | same | - | - |
Node gives the same figures (printcheck 5.6 s, fit 0.80 s, topopt 31.9 s: `node node-bench.mjs printcheck,fit,topopt`),
so the browser is not slower; the issue is only where the work runs. `optimise`, `check` and `closest` are synchronous,
with no way to yield. Impact: a web IDE that re-checks on every slider move freezes for most of a second even on the
template's soap tray, and for half a minute on a topology run. Fix: ship a `worker.mjs` per heavy package (printcheck,
fit, topopt, fea) that imports its dependencies by relative path or is pre-bundled at publish, with a tiny promise API
(`checkInWorker(triangles, printer)`), and a test that runs it in Chrome; or make the heavy calls accept an `onStep`
that can yield.

### G5 (medium, reproduced) "the same in a browser, no build step" needs three undocumented things: an import map, a JSCAD shim, JSON import attributes
README.md:3-5 promises the same modules "in a browser and in Node 20+, no build step". To get the 15 README examples
running from the files I needed: (1) an import map of 40 entries built from the packages' `exports` (subpaths like
`@rulecad/fea/frame` and the `@rulecad/rules/` prefix included); (2) a shim for JSCAD, because `@jscad/modeling`
2.12 ships CommonJS and a UMD bundle only (`node_modules/@jscad/modeling/dist/` holds just jscad-modeling.min.js), so
`import jscad from '@jscad/modeling'` has no browser target; the docs site uses the same two-line shim
(docs/src/jscad.mjs) but no README mentions it; (3) a server that sends `.json` as application/json, since fixings,
motors, frames and flexures import rule sets `with { type: 'json' }`. None of this is in any user-facing document: the only
mention of an import map is docs/README.md:7, which is about how the site is built. Impact: the JavaScript developer who
takes the claim at its word gets "Failed to resolve module specifier" on the first line. Fix: a "Use it in a browser"
guide with a copyable import map (generated from `exports` by a script, as harness.mjs does in 15 lines) and the JSCAD
shim, or publish one `@rulecad/browser` import-map JSON per release.

### G6 (medium, reproduced) frames, motors, flexures and fixings cost 60-309 requests each to load in a page
Measured by counting requests at the server (run-readmes.mjs): frames 309 requests (261 rule-set JSON files) and
826 ms on localhost for the README's first example, motors 72 (48 JSON), flexures 99 (38 JSON), fixings 60 (38 JSON).
On a 50 ms round trip served without bundling, frames' module graph alone is several seconds of waterfall. Extends
architecture A3 (which counted imports statically and measured bundle sizes) with real request counts. Fix: load the
catalogue lazily (one fetch of a per-package catalogue JSON on first use, or `profileModel` taking the set), and build
one `catalogue.json` per package at publish.

### G7 (low, reproduced) the docs site copies flexures into the page but its import map cannot load it
docs/build.mjs:37-55 copies every flexures module into the site and maps `@rulecad/flexures`, but the map has no
`@rulecad/gears`, `@rulecad/fea/frame` or `@rulecad/fea/layout`. `node run-docsmap.mjs` (the same map in Chrome):
`import('@rulecad/flexures')` fails with "Failed to resolve module specifier "@rulecad/fea/frame"". No demo uses
flexures, so nothing breaks today; but the docs build's list of "packages that run in a browser" is hand-kept and
already wrong, and gears and motors (which do run, see above) have no live demo. Fix: build the map from `exports`
of every Node-free package, and have test/docs.browser.mjs import each mapped package once.

### G8 (high, read + reproduced) what `cad check` reports is assembled inside bin/cad.mjs, not in any library call
The object check's findings are put together in `main()` itself (packages/cad/bin/cad.mjs:597-622): schema findings
(reading files with `fs` directly, :601-604), unit warnings, `unruled()` (:217-222, bin only), `lint()`, `printChecks()`
(:1032-1035, bin only), mechanism and fixings findings, and `analyses()` (:365-436, bin only, the topology/FE checks).
The assembly check is the same: `assemblyFindings()` (:1227-1241, bin only) adds the schema findings and folds poses
together around the library's `checkAssembly`. `status` (:1145-1155) and `since()` (:1000-1004) are bin-only too, and
so are links (`links()`/`shorten()`/`printLinks()`, :946-993: the Gist cache, the link file). So the five calls a web IDE
needs most cannot be made as library calls without copying bin code. Inventory:

| IDE need | as a library call | only in bin/cad.mjs | Node-free? |
|---|---|---|---|
| build an object | `design.build(locate(ref), set)` (exported `./design`) | | no (G1) |
| build an assembly | `assembly.buildAssembly(ref, ...)` | | no |
| check findings, object | pieces only: printcheck `check`, variables `lint`, `schema.schemaFindings` | the whole list: `main()` :597-622, `printChecks`, `unruled`, `analyses` | printcheck/lint yes |
| check findings, assembly | `assembly.checkAssembly(s)` (one pose, no schema) | `assemblyFindings` (poses, schema) | no |
| status / what changed | `versions.snapshot`, `tags`, `@rulecad/versions` `compare` | `status`, `since` | compare yes; tags need git |
| edit an object's variables | `edit.setVariables(ref, changes, { dryRun })` | | no (fs direct, cad-cli F15) |
| edit an assembly / project | `edit.addToAssembly`, `setInAssembly`, `removeFromAssembly`, `moveInAssembly`, `setProject`, `newObject` ... | | no |
| explain a value | `explain.why(ref, name)`, `valuesOf(b)` | | no |
| link | `links.objectModel(b, ...)`, `linkTo(model)`, plus `@rulecad/model-link` `encode` | `links()`, `shorten()` (Gist), `printLinks` | model-link yes |
| export 3MF | `threemf` (`./threemf`, browser-clean) | file naming, filaments wiring | yes |
| watch progress | `live.mjs` (not exported) | | no (node:http, worker_threads) |

Measured cost of the library route for a local server (`server-loop.mjs` in a copy of the template, Node 24):
loading design.mjs and printcheck 825 ms once; each soap-tray rebuild after an edit 1.12-1.19 s (the design runs in the
sandbox child process each time; 10 ms on a cache hit), each check 0.72-1.25 s. So a slider move costs about 2 s
through cad, against 10-34 ms build plus 0.75 s check in the page with the small packages (soap section above).
Fix: move the check composition into `lib/check.mjs` (`checkObject(d, b) -> { about, findings }`,
`checkAssemblyAll(ref, { pose, sweep })`), `status` into `lib/status.mjs`, and `links`/`shorten` into lib/links.mjs,
leaving bin/cad.mjs as argument parsing and printing. cad-cli's report noted the bin's size; this is the concrete cut list.

### G9 (medium, reproduced) the --json output is not yet a contract: no schema or version, polymorphic fields, generic error codes
- Two top-level shapes for one command: `cad check <object> --json` gives `{ object, title, version, orientation, parts,
  findings }`; `cad check <assembly> --json` gives `{ assembly, title, kind, findings }` (check1.json, check2.json).
  Neither carries a `command` or a format version; edits do carry `command` (README.md:110). No JSON Schema for either
  in packages/cad/schemas/ (7 schemas, all for input files).
- A finding's optional keys vary by producer: in two runs I saw `values`, `refs`, `at`, `between`, `card`; across the
  source 489 `values:` and 201 `refs:` keys. The project's stated finding shape is `{ level, text, code, values, at, box }`;
  `refs`, `between` and `card` are undocumented, and `level` also takes `info` (`mass.parts:info` in check2.json).
- `at` is polymorphic: an overlap's `at` is a box `{ lo: [...], hi: [...] }`, a fastener's is a point `[-24.96, 14.96, 23]`
  (check2.json). A viewer that marks findings must guess which.
- Numbers are unrounded floats (`109.99954666666666`), so a front end diffing two checks sees churn from mesh noise.
- Errors: a missing design is `{"error":{"code":"error",...}}` (no specific code); one out-of-range value is
  `set.range` from `cad check --set length=500` and `edit.range` from `cad set ... length=500` (same condition, two
  codes); `cad set` on an object answers `{ file (absolute), changed, written, dryRun }` unlike the other edits (cad-cli F12).
- `cad status --json` prints text (cad-cli F12), and `cad link --json` prints text and writes the links to a file.
- Positive: the 163 `--json` uses in packages/cad/test.mjs pin many fields, codes are dotted and stable-looking
  (`print.bed`, `fasten.engagement`), and refusals carry `file` and a JSON `path` an editor can jump to.
Fix: publish `schemas/findings.schema.json` and `schemas/check-output.schema.json` with a `format: 1` field; split `at`
into `at` (point) and `box`; give every thrown error a specific code; validate every --json output against the schema in
the existing tests.

### G10 (medium, reproduced) no test loads gears, motors, flexures, fea's subpaths or smooth in a real browser
test/docs.browser.mjs imports in Chrome only what the docs demos use (printcheck, fit, shapes, model-link, variables,
keyboard-layout, versions, rules, robots, fixings, frames, topopt and fea through them). gears, motors, flexures,
smooth, `@rulecad/fea/frame`, `fea/layout`, `gears/diagram`, `motors/diagram` are guarded only by the static scan of
test/zero-deps.test.mjs, which skips non-"." exports (architecture A2). They do load today (`node run-cadload.mjs
@rulecad/fea/frame @rulecad/fea/layout @rulecad/gears/diagram @rulecad/motors/diagram @rulecad/smooth`: all OK; the
README examples of gears, motors and flexures run, see above; `@rulecad/shapes` `ops('manifold')` loads manifold-3d's
WASM in 49 ms and subtracts a sphere from a cube in 76 ms), but nothing would notice a regression such as G7's.
Fix: a browser test that builds the import map from `exports` (harness.mjs shows how, 15 lines), imports every
browser-clean entry and subpath, and runs each README's first block; about 3 s in Chrome.

### G11 (low, read) the live view's server does not check the Host header, so its Origin check can be got round by DNS rebinding
packages/cad/lib/live.mjs:274-279 refuses a `POST /stop` whose Origin is not `http://${host}`, but `host` is the request's
own Host header and nothing checks that it is 127.0.0.1 or localhost. A page on a rebinding domain (its name pointed at
127.0.0.1 after load) sends Origin and Host that match, so it can stop a run and read `/frame/n`, `/events` (which
include the machine's CPU, core count and memory, live.mjs:246-247). Impact today is small (a local optimisation view);
it matters because this is the pattern a local web IDE server would copy, where the same gap would let a web page drive
`cad set`. Fix: accept only `Host` of `127.0.0.1:<port>`, `localhost:<port>` or `[::1]:<port>`, and for an IDE add a
per-session token in the URL.

## Scores
| Dimension | Score | Why |
|---|---|---|
| Small packages in a real browser | 4 | All 15 run from source with the README's numbers; needs an undocumented import map and JSCAD shim. |
| Off-main-thread readiness | 2 | No package runs in a Worker as published; heavy calls are synchronous (6-34 s freezes). |
| cad as a library back end | 2 | build, edit, why exist as calls; check, status and links live in bin/cad.mjs; Node-only. |
| --json as a contract | 3 | Rich, tested, errors with file and path; no schema or version, polymorphic `at`, uneven codes. |
| Safety of the in-memory/IDE seams | 2 | memoryHost skips the sandbox silently; live view lacks a Host check. |
| Browser documentation | 2 | Nothing tells a user how to load the kit in a page; the docs site's own map is hand-kept and wrong for flexures. |

## Coverage
- Read fully: test/chrome.mjs, packages/cad/lib/host.mjs, packages/cad/lib/design.mjs, packages/cad/lib/live.mjs,
  docs/src/demos/topopt-worker.mjs, docs/build.mjs lines 1-72, bin/cad.mjs lines 167-232, 478-690, 738-812, 857-880,
  946-1009, 1032-1036, 1145-1157, 1227-1242; the create-rulecad template's soap-tray files.
- Skimmed: player.mjs (first 60 lines), test/docs.browser.mjs (head), docs/src/demos/*.mjs (imports), lib/links.mjs,
  edit.mjs, explain.mjs, assembly.mjs, versions.mjs, preview.mjs (exports only), lib/rules.mjs (loadRuleSet), cad test.mjs
  memoryHost test.
- Not covered: flexures' lamina (manifold 2D) in a page; Firefox and Safari; the viewer site (its own unit); test/live.browser.mjs;
  preview rendering; a mobile device; real network latency (request counts only, localhost timings).
- Experiments: about 25 runs, all in scratch/gap-browser-frontend-readiness/
  (harness.mjs, run-readmes.mjs, run-bench.mjs, run-cadload.mjs, run-docsmap.mjs, run-soap2.mjs, memhost.mjs,
  server-loop.mjs, node-bench.mjs, node-soapcheck.mjs, t/*.mjs, ws/ a copy of the template, check1.json, check2.json).

REPORT COMPLETE
