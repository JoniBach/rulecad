# Architecture, interface consistency and types (unit: architecture)

Status: complete. Files finished: all package.json files, scripts/types.mjs, scripts/shipped.mjs, test/zero-deps.test.mjs, test/import-loops.test.mjs, test/no-cycle-loader.mjs, packages/cad/lib/host.mjs, workspace.mjs (head), sandbox-hooks.mjs (allowlist), targets.mjs; generated declarations measured with the TypeScript checker.

## Findings (added as found)

### A1 (high, reproduced) cad's host abstraction is itself Node-bound; 14 of 16 public cad subpaths cannot load in a browser
- `packages/cad/lib/host.mjs:7-10` imports `node:fs`, `node:path`, `node:module`, `node:url` at top level; `memoryHost` (line 42-64) reads everything outside its root from disk and loads designs through `Buffer` + `data:` URLs. So the "later a browser swaps in another host" design (host.mjs:1-3) cannot happen: importing `@rulecad/cad/host` already fails in a browser.
- Repro: `node scratch/architecture/closure.mjs` (walks each cad export's static relative-import closure, flags any module with `node:`, `process.`, `Buffer`, `createRequire`). Result: only `./threemf` and `./errors` are clean; `./workspace ./rules ./design ./layout ./assembly ./versions ./preview ./targets ./host ./links ./edit ./explain ./schema ./optimise` all reach Node. 9 of 71 lib modules are transitively Node-free (animate, errors, fixings, inplace, jsonedit, parts, player, power, threemf).
- Only 14 lib modules route file work through `host`; 32 import `node:fs` directly, and 7 do both (buildpage, design, assembly, order, optimise, workspace, fittings), so swapping the host does not even capture all file I/O in Node.
- Fix: split host.mjs into a Node-free interface module (`host.mjs`: the proxy, useHost, readJson) and `host-node.mjs`; make every core module (resolve, build, check) take paths only through host; add a zero-deps-style test for the cad "core" set.

### A2 (medium, read) The zero-deps test exempts every subpath export from all checks, not only the Node-only one
- `test/zero-deps.test.mjs:22-23` drops every non-"." export (fea's ./threads, ./frame, ./layout; gears ./diagram; motors ./diagram) from the scanned list. The comment says the exception is "a Node-only extra (fea's ./threads)". fea/frame.mjs (1,087 lines) and fea/layout.mjs (536) are unscanned. Today they are clean (grep found no node:/process/Buffer), so no live bug, but the guard does not guard them.
- The regex also does not look for `Buffer`, `__dirname`, `import.meta.resolve`, or `globalThis.process` used unguarded.
- Fix: scan extras too and list Node-only extras by name (['fea/threads.mjs']).

### A3 (medium, reproduced) frames statically imports 246 rule JSON files (fixings 38, motors 12) at module load
- `grep -oE "from '@rulecad/rules/[^']+'" ` over packages/frames: 246 distinct `import ... with { type: 'json' }`. In a browser without a bundler that is ~246 extra requests before the first profile; import attributes for JSON need Chrome 123+/Firefox 138+/Safari 17.2+. Bundled, the whole catalogue (rules is 2.5 MB on disk) goes into every bundle that touches frames.
- Fix: a catalogue loader (`loadRuleSet(name)` with an async host-provided fetch, or a generated index with lazy `import()`), keeping static imports only for the handful of sets every call needs.

### A4 (high, reproduced) flexures.printable turns "too thin to print" into a warn when the printer object is empty or holds an unresolved rule value
- `packages/flexures/core.mjs:1222`: `least = (printer.wall_min ?? 2 * printer.line) / printer.line`; no check that `printer.line`/`wall_min` are numbers. The same unguarded line is in `developable.mjs:178`, `lattices.mjs:249`, `kirigami.mjs:216`, `lamina.mjs:486`.
- `@rulecad/rules/x1c.json` stores `wall_min` as the expression `"line * 2"` and `support_gap` as `"layer"`. A JS developer who maps the rule set's values (the natural thing outside the cad runtime) gets a NaN comparison, so the fail never fires.
- Repro (scratch/architecture): `fl.printable({length:40,thickness:0.3,width:8,travel:5},{line:0.42,layer:0.2,wall_min:'line * 2'},pla,m)` -> `warn: 0.3 mm thick is 0.71 lines ...`; with `wall_min:0.84` -> `fail: 0.3 mm thick is under 2 lines ... too thin to print`. With `printer = {}` -> `warn: 0.3 mm thick is NaN lines of undefined mm` (no refusal).
- Contrast: `gears.printable(p, {}, 6)` refuses ("the printer needs a line and a layer above 0 mm") and `printcheck.check` refuses `support_gap: "layer"`. So the kit has the right habit; flexures (the largest package, 164 exports) skips it.
- Fix: one shared `printerOf(x)` that accepts a resolved values object or a RuleSet (resolving through @rulecad/variables), refuses non-numbers, and is used by every `printable`.

### A5 (medium, reproduced) "printable" is six different functions with six signatures; no common check protocol
- Exported by fixings, frames, flexures, gears, motors, topopt. Signatures (from `fn.toString()`): gears `(g, printer, width)`; motors `(m)` (always fails: "bought, not printed"); fixings `(x)`; frames `(x)`; flexures `({thickness,width,travel,stop}, printer, material, model)`; topopt `({nx,ny,nz}, density, {up, iso, keep, reach})`. Some take the printer, some read it from the model, some take none.
- Other same-name/different-meaning exports across packages (script `scratch/architecture` one-liner over all main entries): `nutTrap`, `nutPocket`, `countersink` (fixings `(m, o)` with a fixing name vs shapes `({flats,height,hole,...})`); `beamModel` (frames profile beam vs flexures beam system); `beltClamp` (frames vs shapes); `outline` (frames vs shapes); `size` (flexures sizing namespace vs shapes); `status` (fixings, frames); `mesh` (gears meshing vs model-link triangles); `bounds` (topopt vs printcheck); `inside` (topopt, fit, smooth); `check` (model-link vs printcheck); `DEFAULTS` (4 packages). An agent or a front-end that wants "check this part for printing" cannot call one thing.
- Fix: define a protocol in one place (`printable(model, printer) -> Finding[]`, model carries its own params), keep the per-package names as thin wrappers, and rename the shapes/fixings pairs (e.g. shapes' as `nutTrapCut`) or document which is the low-level one.

### A6 (medium, reproduced) The generated declarations do not type-check, and JSDoc has drifted from code so TypeScript rejects real options
- Ran `node scripts/types.mjs` (37 s, exit 0, 16 packages). Then a strict consumer (`scratch/architecture/ts/consumer.mts`, imports topopt, printcheck, flexures, gears, fixings, frames, fea; tsconfig strict, nodenext, skipLibCheck false): **56 errors**, 54 inside the shipped `.d.mts`.
  - frames: 45 errors in 9 files (`belts.d.mts:208` etc.): the `*_DEFAULTS` constants are emitted as `namespace BELT_DEFAULTS { namespace tension { export { text as rule }; export { kind }; ... } }` referring to names that do not exist (TS2304/TS2686). The published @rulecad/frames@0.1.13 tarball has the same text (checked with `npm pack`).
  - JSDoc drift (TS2339, option destructured in code but missing from the @param type): gears `mesh` `width` (core.mjs:428-430), printcheck `slice`, `onLayer`; topopt `method`, `multipliers`, `smooth`; flexures beams `pins`, `start`, `extra`.
- Effect with the default `skipLibCheck: true`: `mesh(a, b, { centre: 30, width: 6 })` fails to compile, `TS2353: 'width' does not exist in type '{ centre?: number }'` (`scratch/architecture/ts/c2.mts`). A TypeScript user is told a working option is wrong.
- The CI step (`.github/workflows/test.yml:25`, "the JSDoc must make valid declarations") only proves tsc can emit: `scripts/types.mjs:15` runs with `--skipLibCheck` and without `--checkJs`, so neither the declarations nor the JSDoc against the code are checked.
- Fix: after emitting, compile a small consumer per package with `skipLibCheck: false`; turn on `checkJs` for public modules (or at least `// @ts-check` on entry files) so a destructured option missing from @param fails CI. For DEFAULTS objects write `/** @type {Record<string, Figure>} */`.

### A7 (medium, measured) Type coverage: few `any`, but 16% of parameters and 30% of return types are `object`/`any`/`{}`; cad and pcb ship no types at all
- `scratch/architecture/anyshare.mjs` and `weak.mjs` (TypeScript checker over each typed entry): 589 exported functions, 1,158 parameters. Plain `any`: 62 params (5.4%), 15 returns (2.5%). Counting `any | object | Object | {} | unknown | Function | Record<string, any>` as weak: 186 params (16.1%), 174 returns (29.5%).
- Worst: frames 86 of 148 returns weak (58%), smooth 15/24 params weak (63%), shapes 17/34 returns, fixings 22/64 returns, variables 6/15 params. Best: keyboard-layout, fit, versions, motors (0 weak params), fixings and frames params (1% any), robots.
- Not typed at all: `@rulecad/cad` (16 public subpaths: ./workspace ... ./optimise, no `types` conditions, not in `scripts/types.mjs:10` TYPED list), `@rulecad/pcb` (51 exports), and `@rulecad/rules` (JSON, fine). The interface a front-end or agent would call (cad's) is the one with no declarations.
- Fix: add cad's public subpaths to TYPED (with an explicit `types` condition per export), name the result types (`FrameModel`, `Finding`) instead of returning `object`.

### A8 (medium, measured) Frame analysis (5,077 lines) and screwed-joint checking (1,535 lines) live in the cad command, not in the libraries
- `packages/cad/lib`: framecheck 961, framebuild 463, guides 454, framesize 353, fittings 346, profilemeasure 278, frameprint 277, joins 263, jigs 240, panels 220, beams 180, slotnuts 159, wires 145, bought 141, drive 133, services 132, framegen 111, frameheat 94, frames 65, belts 62 = 5,077 lines; fasten 1,148 + seats 128 + pins 124 + magnets 93 + fixings 42 = 1,535. (`wc -l`.)
- framecheck.mjs:1-20 is a full structural model (beams cut into elements at joins, join springs, gravity on items, worst pose, springs-vs-rigid bounds) built from cad's assembly state `s`; `frameModelOf(s, helpers)`, `frameChecks(s, f, helpers)`, `frameMode`, `rackOf` are exported only from a non-exported cad lib module. A JavaScript developer using `@rulecad/frames` can draw a frame but cannot ask whether it deflects or racks without the cad workspace; fasten.mjs (imports node:crypto, node:path, workspace paths) is the only screw-stack checker.
- Effect: the libraries' "frames"/"fixings" story stops at parts; the engineering checks that make the kit distinctive are bound to the CLI and to Node, which matters for a web IDE and for third parties.
- Fix: move `frameModelOf`/`frameChecks`/modes into `@rulecad/frames/check` taking a plain `{ beams, joins, items, supports, loads }`; move fasten's stack logic (given measured profiles) into `@rulecad/fixings/stack`; keep cad as the adapter from assembly JSON + meshes.

### A9 (medium, measured) Geometry and solver helpers are re-implemented per file: 24 cross, 22 dot, about 13 point-in-polygon, 8+ linear solvers
- Local definitions in shipped source (grep `(const|function) name =|(`): cross 24, dot 22, len 16, sub 15, add 15, unit 14, dist 9; by package cad 40, flexures 11, robots 10, pcb 5, smooth 5, gears 4, frames 4, fit 3, printcheck 3, topopt 3, fea 2, model-link 2.
- Point-in-polygon (even-odd crossing) separately in gears/tooth.mjs:8, frames/section.mjs:119, frames/fitting.mjs:137/323/483, frames/printing.mjs:212, flexures/stages.mjs:399, flexures/clicks.mjs:246, topopt/topopt.mjs:1373, smooth/core.mjs:180, pcb/pcb.mjs:1122, pcb/circuit.mjs:74/1082, cad/lib/jigs.mjs:52, cad/lib/profilemeasure.mjs:96. Signed area at least 8 times (frames/section.mjs:6, topopt:1644, flexures lattices/curves/elements/bistables, pcb:527).
- Linear algebra: fea/fea.mjs:280 solve + :386 CG; fea/frame.mjs:168 invert + :260 solve; fea/layout.mjs:222 invert + :233 cholesky; topopt/topopt.mjs:1145 gauss + :1542 CG; robots/kinematics.mjs:40 inv; model-link:306 inv; flexures/lamina.mjs:321 2x2/3x3 inverse. Three inside fea itself.
- Exported bounds/inside with different shapes: printcheck `bounds(polys)`, topopt `bounds(r)`, pcb `bounds(points)`; `inside` in fit `(p, faces)`, smooth `(poly, p)`, topopt `(r, pt)`, pcb `(points, x, y)`, frames `([x,y], loop)` (argument order differs).
- Effect: a fix to an edge case (point on an edge, a hole, a degenerate triangle) has to be made a dozen times; each package's tests cover its copy only.
- Fix: a small `@rulecad/geom` (vec2/vec3, polygon area/inside/winding with holes, bounds, small dense solve) at the bottom layer; migrate opportunistically, starting with point-in-polygon and the dense solvers.

### A10 (high, reproduced) Designs may import only a hard-coded list of seven packages: no third-party or own library, and not even topopt, fea, robots, printcheck or variables
- `packages/cad/lib/sandbox-hooks.mjs:8`: `ALLOWED = ['@jscad/modeling', '@rulecad/shapes', '@rulecad/flexures', '@rulecad/gears', '@rulecad/motors', '@rulecad/frames', '@rulecad/fixings']`, enforced at :32. No config key or plug-in registry extends it (grep of sandbox*.mjs, workspace.mjs).
- Repro: template workspace copied to `scratch/architecture/ws`, `projects/home/objects/probe.js` importing `@rulecad/gears` and `@rulecad/topopt`; `cad check home/probe` -> `designs can't import "@rulecad/topopt": only @jscad/modeling, @rulecad/shapes, ... and files in its project`. (The refusal itself is clear and fast, 1.4 s.)
- Effect: the kit's own README sells topopt, fea, robots, printcheck and variables as libraries, but a design run by cad cannot use them; a third-party parts library (the plug-in story the owner is weighing) cannot be used by a design at all, short of copying its source into the project. Turning off the sandbox (`"sandbox": false`) is the only escape, which removes the protection for everything.
- Fix: make the allowlist data: the kit's pure packages by default (all those the zero-deps test holds Node-free), plus `cad.config.json` `"designImports": ["@acme/parts"]` that `cad trust` approves like other asks; check each allowed package with the same no-Node scan.

### A11 (medium, reproduced) cad's workspace is a process-wide singleton fixed at import from process.cwd(); the host swap does not move it
- `packages/cad/lib/workspace.mjs:16-24`: `WS = find()` walks up from `process.cwd()` (or `CAD_WORKSPACE`) once, when the module loads; `config` (:28-33), `RULE_DIRS` (:36) and `paths` (:38-45) are module constants derived from it. 33 lib modules import workspace.mjs.
- Repro: `useHost(memoryHost({'cad.config.json':'{"printer":"mk4"}', ...}))` before `import('.../workspace.mjs')`, run from /tmp -> `WS= /tmp printer= x1c projects= /tmp/projects`: the in-memory workspace's root (`/rulecad-memory`) and config are ignored.
- Effect: one process = one workspace. A local web IDE that opens two workspaces, a test that wants two, or a language server must restart Node or set an env var before the first import. Also `memoryHost`'s `inside` (host.mjs:46) is `startsWith(root)`, so `/rulecad-memory2/x` counts as inside.
- Fix: a `Workspace` object (`openWorkspace(root, host)`) carrying config, rule dirs and paths, passed to resolve/build/check; keep the module-level default only in bin/cad.mjs.

### A3 update (measured): browser bundles
- `scratch/architecture/bundle.mjs` (esbuild, platform browser, JSCAD/Manifold external): all 16 small packages bundle with no Node built-ins. Minified sizes: frames 1,870 KB, flexures 844 KB, fixings 546 KB, motors 490 KB, topopt 73 KB, gears 64 KB, robots 60 KB, the rest under 30 KB. pcb fails (15 errors, "Could not resolve fs"), cad/design 80, cad/links 89, cad/schema 3, cad/host 4; cad/threemf (8 KB) and cad/errors bundle.
- Tree-shaking works for code (`flexures.leafModel` alone 2 KB, `gears.gearModel` 5 KB) but not for the rule JSON the modules hoist: `export { hole } from '@rulecad/fixings'` = 411 KB, `export { slotNut } from '@rulecad/frames'` = 1,322 KB. The catalogue is pulled in by module-level tables (frames/catalogue.mjs) regardless of what is used.
- So the browser claim holds for the small packages as code (a real strength, and the zero-deps test protects it), but frames/fixings are not light in a page.

### A2 update: reproduced
- Replaying the test's own selection (`shippedModules` minus extras): fea scans only `fea.mjs` and skips `threads.mjs frame.mjs layout.mjs`; gears and motors skip `diagram.mjs`. Feeding the test's regex: `Buffer.from(x)`, `__dirname`, `import.meta.resolve("x")`, `const { env } = process`, `globalThis.process?.env.X.y()` are all MISSED. Today no shipped small-package module uses them (grep), so this is a guard gap, not a live break.

### A12 (medium, measured) Errors carry a machine-readable code in some packages and not others
- Count over shipped source of `throw new Error(` vs coded refusals (`refuse(`, `CadError(`, `code:`): fixings 200 plain / 0 coded; gears 67/0; topopt 47/0; pcb 56/0; frames 548/26; flexures 211/107; motors 27/4; robots 0/143; fea 19/132; cad 503/360.
- Nine local `refuse` helpers with two meanings: flexures/origami.mjs:22 and folding.mjs:20 *return* the error, cells/developable/lattices/kirigami *throw* it and prefix the code into the message; fea/frame.mjs:108 and layout.mjs:55 namespace the code (`fea.frame.x`); robots/kinematics.mjs:21 returns and is exported. flexures exports its `need` (core.mjs:30), robots exports `refuse`: helpers leaking into the public API.
- The refusals' words are good (probe `scratch/architecture/refuse.mjs`: 16 of 17 bad inputs refused with a plain sentence naming the field). The exception: `topopt.optimise({})` -> raw `TypeError: Cannot destructure property 'nx' of 'undefined'`. And NaN is reported as `got nothing` (frames beam length NaN) or `got null` (gears module NaN).
- Effect: findings have codes an agent or front-end can branch on, but refused input mostly does not; for an agent driving the libraries, "which field, what kind of problem" must be parsed from English.
- Fix: one tiny shared `refuse(code, text, values)` (in variables or a new base package), always throwing an Error with `code`, `field`, `got`; lint for `throw new Error(` in public modules.

### A13 (medium, measured) The findings shape is declared about ten ways and its level set differs: 'info' exists in code but not in the stated convention
- FACTS/README convention: `level: pass|warn|fail`. Code: 30 `level: 'info'` literals (frames beam/ops/join/cutlist, pcb, cad) and printcheck's own typedef (printcheck.mjs:37) is `'pass'|'warn'|'fail'|'info'`, as is robots (kinematics.mjs:32). Other JSDoc spells it `level: string` (4), `'pass'|'fail'` (2), `'fail'|'warn'|'info'` (1), `values?: object` vs `Record<string, any>`, `code: string` vs `code?: string`.
- Repro: strict consumer `const lvl: 'pass'|'warn'|'fail' = check(...)[0].level` -> `TS2322: Type '"info"' is not assignable` (scratch/architecture/ts/consumer.mts:21).
- No package exports a `Finding` type to import; every package re-declares it.
- Fix: one `Finding` typedef in a base package (printcheck already has the fullest), imported by JSDoc `import('@rulecad/printcheck').Finding` everywhere; decide whether 'info' is a level and update the convention.

### A14 (medium, read+measured) Versions say little: features and behaviour changes ship as patches; no stability or deprecation policy
- `scripts/release.mjs:27-35` allows only `patch` (default) or `minor` bumps. CHANGELOG count (sections with ### Added / ### Changed in x.y.z, z>0): cad 27 releases, 21 patches add features, 12 patches change behaviour; flexures 10 of 13 patches add; rules 11 of 12; topopt 5 of 5. No `### Deprecated` or `### Removed` anywhere.
- Examples of behaviour changes in cad patches: 0.7.58 "a frame that fails frame.deflection or frame.stress makes [the build fail]"; 0.7.78 `"frame": { "supports": {} }` is now refused; 0.7.79 a material with no rule set is refused. Dependency ranges also over-claim: cad's optional peer `@rulecad/pcb@^0.1.0 || ... || ^0.5.0` and versions' `@rulecad/variables@^0.1.0 || ^0.2.0 || ^0.3.0` promise five and three 0.x lines that are never tested together. A workspace on `^0.7.x` (create-rulecad pins a caret range) gets these on the next install.
- No document states what is public (cad exports 16 subpaths of lib modules that are plainly internal: `./workspace`, `./order`-like state), what 0.x means here, or how a name is retired. cad 0.7.97 vs npm 0.7.92 also shows the repo running ahead of what users have.
- Fix: a short STABILITY.md: 0.x minor = may break, patch = fixes and additions only; behaviour that newly fails a build is a minor; mark subpaths `stable` / `experimental`; add `### Deprecated` with one minor of warning before removal.

### A15 (low, measured) Flat interfaces are large: frames 195 exports, flexures 164, fixings 83; 858 public names across 37 entry points
- `scratch/architecture/exports.mjs`: frames 185 runtime names (195 in types), flexures 160, fixings 83, pcb 51, gears 34, shapes 35, model-link 33, topopt 30, robots 29; cad subpaths 132 names together. Total 858.
- The `thing` / `thingModel` pair convention (model = numbers + findings, plain = solid) is applied consistently (pairs: flexures 55, frames 44, fixings 18, gears 4, motors 3) and makes the size navigable; option objects are near-universal (only 22 of 589 functions take 4+ positional parameters, 2 take 3+ positional numbers). The sprawl is mostly in constants (frames exports 36 upper-case tables, fixings 18) and helpers that are implementation detail (flexures `need`, robots `refuse`, `zeros`; model-link `inv`, `mul`, `turn`).
- Fix: subpath entries by topic for frames/flexures (`@rulecad/frames/guides`, `/panels`), move helpers out of the main export.

### A16 (low, read) Node engines and support stated inconsistently; Node 20 is past end of life
- engines: root `>=20`; cad, pcb, create-rulecad `>=20.6`; fixings, frames, motors, robots `>=20.10` (JSON import attributes); rules and viewer none; README "Node 20+". cad (>=20.6) depends on frames/fixings/motors (>=20.10), so cad's own field understates its need. pcb's routing needs Node 22 (`circuit.mjs:1132`), not in engines. Node 20 reached end of life on 30 April 2026; CI still tests it (`test.yml:12`).
- Fix: one engines value (>=22 once 20 is dropped) set by the release script for every package.

## Layering (measured from imports, `scratch/architecture/graph.mjs`)

```
L4  cad (imports 16 @rulecad packages; pcb optional peer)
L3  frames (fea, fixings, rules)   flexures (fea, fixings, gears)   motors (rules, fixings, shapes)   pcb (fixings, smooth)
L2  fixings (shapes, rules)
L1  shapes (variables)  gears (fea)  topopt (fea)  fit (printcheck)  versions (variables, keyboard-layout)
L0  fea  variables  printcheck  keyboard-layout  model-link  robots  smooth  rules(data)  viewer  create-rulecad
```
- No package-level cycle (the earlier pcb <-> cad cycle is gone, verified); no module-level loop (import-loops test passes, 5/5 in the 26 Nov log). Declared dependencies match imports for every small package. pcb declares five packages it never imports (`@flatten-js/core`, `circuit-json`, `@tscircuit/circuit-json-util`, `@tscircuit/math-utils`, `tscircuit`): documented pinning (pcb README:11, :189), so not a defect.
- What points oddly: flexures -> gears (only for `splitToothGear`: gearModel, spurProfile, mesh) and flexures re-exports fixings' `snapPin`, `snapSocket`, `snapPinModel` (same function objects), so the same name is public in two packages. fixings -> shapes and motors -> shapes are fine (shapes is the JSCAD helper layer). The real layering fault is the other direction: engineering that belongs in frames/fixings lives up in cad (A8).
- "Small packages depend on nothing but each other": true and test-held for 16 packages. Nothing guards against a package-level cycle (import-loops' comment says zero-deps does, but zero-deps only checks names, not order).

## Front-end / local web IDE readiness (the owner's question)
- Runs in a browser today: all 16 small packages (bundled with esbuild for the browser, A3 update), cad's `./threemf` and `./errors`; JSCAD itself; the viewer site.
- Bound to Node: every other cad subpath (A1), pcb (node:fs, child_process, createRequire at top), the design sandbox (a Node child process with the permission model, sandbox.mjs), the workspace singleton (A11), schema.mjs (reads schema JSON with fs; trivially portable).
- What a front-end would call: the pieces exist and are mostly data-in/data-out: `cad/edit` (setVariables, addToAssembly, moveInAssembly ... all with `dryRun`), `cad/schema` (validate, schemaFindings; 7 JSON Schemas), `cad/design` build/pick, `cad/assembly` buildAssembly/checkAssembly/sweep/motionData, `cad/explain`. lib modules barely print (console.log only in meshcmd, profilemeasure, clone). None is typed (A7), all assume one workspace per process (A11), and file I/O bypasses `host` in 32 modules (A1).
- Two realistic routes: (1) local IDE = a Node server around cad lib plus a browser UI (works now; needs A11 and types); (2) in-browser cad = needs A1 (host split), a Worker sandbox in place of the child process, and the rule catalogue loaded lazily (A3).
- Third-party libraries/plug-ins: rule sets extend cleanly (workspace `rules/` before the kit's, RULE_DIRS); `targets` (show, shorten) are a small, trust-gated plug-in point (targets.mjs:1-22). Designs cannot import any library outside seven (A10); checks, part kinds and engines (`jscad|manifold|pcb`, design.mjs:182) are closed sets; no common `printable`/Finding protocol a plug-in could implement (A5, A13).

## Strengths
- The small packages really are dependency-free and browser-clean, and a test (zero-deps) plus a cycle test with a faithful no-cycle loader (no-cycle-loader.mjs, from the JSCAD web app's loader) keep them so.
- Clean DAG of packages, five layers deep, with dependencies that match imports exactly.
- Consistent interface idioms: option objects nearly everywhere (22 of 589 functions with 4+ parameters), the `thing`/`thingModel` pair (124 pairs across five packages), findings as data.
- Input refusal is thorough and in plain words: 16 of 17 bad inputs probed were refused naming the field and the expected kind.
- Declarations are generated for 16 packages from JSDoc with few raw `any` (5.4% of parameters); fit, versions, keyboard-layout and motors are fully concrete.
- `sideEffects: false` and per-function modules give real tree-shaking for code (leafModel 2 KB, gearModel 5 KB).
- cad lib returns data rather than printing, and its edit API has `dryRun` throughout: a good base for a front-end.
- Earlier-review fixes hold: every package has homepage/bugs; pcb no longer depends on cad; zero-deps reads every shipped module (bar extras); host/links/edit/explain/schema/errors/optimise are exported.

## Scores
- layering 4: clean DAG, test-held, but engineering logic sits in cad (A8).
- interface_consistency 3: strong idioms, but six `printable`s, same names meaning different things, ten Finding shapes, coded vs uncoded errors.
- types 2: declarations break under skipLibCheck false, JSDoc drift rejects real options, cad/pcb untyped, 30% weak returns.
- browser_readiness 3: small packages yes (a real achievement); cad no, its host abstraction is itself Node-bound; heavy JSON in frames/fixings.
- extensibility 2: rule sets and targets extend; designs cannot import outside seven packages; no check protocol.
- maintainability 3: good tests and guards, but duplicated geometry/solvers, flat 195-name modules, versions that do not signal change.

## References checked
- Node.js release schedule (Node 20 end of life 2026-04-30). TypeScript 5.9 declaration emit and `skipLibCheck` semantics. MDN import attributes support (Chrome 123, Firefox 138, Safari 17.2). SemVer 2.0.0 item 4 (0.y.z: anything may change) for A14.

## Coverage
- Read fully: every packages/*/package.json, scripts/types.mjs, scripts/shipped.mjs, test/zero-deps.test.mjs, test/import-loops.test.mjs, test/no-cycle-loader.mjs, packages/cad/lib/host.mjs, targets.mjs.
- Skimmed: cad lib workspace.mjs, sandbox.mjs/sandbox-hooks.mjs heads, framecheck/fasten heads, design.mjs/assembly.mjs/edit.mjs export lists, scripts/release.mjs head, CHANGELOGs (by script), the generated .d.mts (by checker), earlier review's release rows.
- Not covered: the body of each library's JSDoc beyond what the checker reports; the viewer and create-rulecad interfaces; pcb's types (none to measure); a real headless-Chrome run of the packages (esbuild browser bundling used instead); cad bin/cad.mjs internals.
- Experiments: about 30 scripts and commands (scratch/architecture/*.mjs, ts/consumer.mts, ts/c2.mts, ws/ probe build, types generation 37 s).

REPORT COMPLETE
