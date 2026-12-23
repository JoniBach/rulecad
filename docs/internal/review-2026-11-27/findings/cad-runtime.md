# rulecad review: cad runtime (sandbox, build cache, preview, mesh import, outputs)

Unit key: cad-runtime. Reviewer started 27 Nov 2026, repo at e71ed25.

STATUS: COMPLETE (all files in scope read in full; experiments done; see REPORT COMPLETE at the end).

Files read in full so far: sandbox.mjs, sandbox-hooks.mjs, sandbox-preload.mjs, sandbox-run.mjs, live.mjs,
live-shape.mjs, preview.mjs, preview/page.html, targets.mjs, targets/gist.mjs, threemf.mjs, mesh.mjs, meshcmd.mjs,
measured.mjs, profilemeasure.mjs, player.mjs, animate.mjs, inplace.mjs, buildpage.mjs, order.mjs, sheet.mjs, and
(outside the listed scope but needed for the build cache) design.mjs lines 120-315 and workspace.mjs.

## Candidate findings still to be verified by experiment (read-only so far)

- C1 sandbox escape by stage keys: sandbox.mjs:88 writes `r.stages` keys from the child's stdout through
  design.mjs:148 `path.join(STAGES, k + '.json')` with no check on k; a design owns process.stdout and process.exit.
- C2 targets.mjs:17-19: a target name with `../` that resolves to an existing file skips needTrust().
- C3 build cache key (design.mjs:229) holds the design's own .js text only: a project file the design imports is not
  in the key.
- C4 helperSources (design.mjs:137) is not recursive and reads only .mjs in the entry's folder.
- C5 indirect eval / new Function dynamic import may not carry the design's parentURL (hook bypass).
- C6 no time or memory limit on the child (sandbox.mjs:76).
- C7 live-shape.mjs:112 /stop has no Origin check (live.mjs:277 has one).
- C8 mesh.mjs readStl/unzip/read3mf on malformed input.

## Findings

(added as verified)

### F-A (high, correctness, reproduced): the build cache serves a stale part when a file the design imports changes

Where: packages/cad/lib/design.mjs:229 (the key hashes `host.readText(d.js)` and nothing else of the project's code).

Designs may import files of their own project (README line 384, AGENTS.md "files in their project"), and the kit's own
content does: the `npm create rulecad` template's `lid.js` has `import { corners } from './box.js'`, and five bench
designs share `./shoulder-pip-parts.js`. The cache key holds the text of the design's own .js only.

Repro (template copied to scratch/cad-runtime/tpl, plus a package.json with "type": "module"):

    cad check home/lid                       -> "2361.6 mm2 flat on the bed" (4 holes)
    edit projects/home/objects/box.js: corners = [[-1,-1],[1,1]]   (two screws instead of four)
    cad check home/lidded-box                -> box rebuilt with 2 posts, lid served from cache with 4 holes:
        "x Lid screwed to the box, screw 1 ..., screw 3 ...: the axis meets solid box 1.6 mm deep: no hole lies near"
    cad check home/lid                       -> still "2361.6 mm2" ; CAD_NO_CACHE=1 gives "2380.8 mm2" (2 holes)
    cad export home/lid                      -> a 3MF of volume 7084.97 mm3 = 60*40*3 - 4 holes (stale); 2 holes is 7142.3

A second repro in scratch/cad-runtime/ws1: box.js imports `../lib/size.js` (`scale`), scale edited 1 -> 2:
`cad check` still says "40 x 30 x 10 mm, fits the bed"; CAD_NO_CACHE=1 says "80 x 30 x 10 mm".

Impact: after editing shared code the checks and the print file are of the old shape, with nothing saying so. The only
ways out are CAD_NO_CACHE=1 (named once in the README) or touching every design that imports the file.

Fix: put what the design loads in the key. Cheapest: hash every .js/.mjs under the design's project folder (the import
hook already confines a design to it). Better: have the sandbox runner report the URLs it loaded (the resolve hook
sees each one) and store them with the build, then re-hash them on a hit, as `kept.fixed` already does for fixings.

### F-B (medium, robustness, reproduced): a runaway design hangs the command — no time or memory bound on the sandbox child

Where: packages/cad/lib/sandbox.mjs:76 (spawn with no timeout); sandbox-run.mjs runs main(v) with no watchdog.

The sandbox's header promises the Node permission model bounds what a design can touch (files, network, processes),
but nothing bounds how long it runs or how much memory it takes. A design with an accidental infinite loop (easy for
the AI-agent persona to generate) or an unbounded allocation stalls cad check/preview/export forever, with no message.

Repro (scratch/cad-runtime/ws1, design demo/loop with `while (Date.now()-t0 < 1e9) {}`):
    node cad check demo/loop   -> still running after 12 s; killed with SIGKILL (exit after 12016 ms).
The parent prints nothing while the child spins. A `while(true) arr.push(...)` would instead grow until the OS OOM-
kills it; on this shared 8 GB machine that can take other work down.

Impact: a buggy or hostile design freezes the tool indefinitely. For an agent driving `cad`, a generated design that
loops gives no diagnostic and no exit. Fix: pass a timeout to spawn (kill on expiry with a clear "the design ran over
N s" message), and set `--max-old-space-size` (and/or an OS rlimit) on the child so a memory blow-up fails that one
build instead of the machine.

### F-C (medium, security/robustness, reproduced mechanism): a target name with `../` skips the `cad trust` gate

Where: packages/cad/lib/targets.mjs:17-19.

    const own = new URL(`./targets/${name}.mjs`, import.meta.url);
    if (!fs.existsSync(own)) needTrust();
    const mod = await import(fs.existsSync(own) ? own : pathToFileURL(path.resolve(WS, name)).href);

Whether a configured target is a "built-in" (run without trust) or a "workspace target" (must be `cad trust`ed) is
decided solely by whether `<tool>/lib/targets/<name>.mjs` exists. A name containing `../` makes that URL resolve to a
file outside targets/; if it exists, `needTrust()` is skipped AND the traversed module is the one imported, run in the
tool's process.

Repro (scratch/cad-runtime/wst, cad.config.json `"targets": { "show": "../sandbox" }`, an untrusted workspace with a
throwaway CAD_TRUSTED): `target('show')` returns `target ../sandbox has no show()` — i.e. it imported
`lib/sandbox.mjs` and looked for a `show` export, with no untrusted-workspace refusal. A plain name that reaches the
import (`myshow.mjs`) is caught by asks()/needTrust and refused. Enough `../` segments escape the tool tree to any
existing `.mjs` on disk; one with a `show`/`shorten` export would run without the trust prompt the design is supposed
to force. Exploitability is narrowed by needing an existing module with the right export at a path the workspace can
name, so this is for the security unit to weigh, but the trust decision is made on the wrong thing. Fix: resolve `own`
and reject it unless it is really inside `<tool>/lib/targets/` (e.g. `path.relative(targetsDir, resolved)` has no `..`),
and treat any `name` with a separator or `..` as a workspace target that needs trust.

### F-D (low, robustness, read): the flexure-shaping live view's Stop has no Origin check, unlike the optimiser's

Where: packages/cad/lib/live-shape.mjs:112 vs packages/cad/lib/live.mjs:274-279.

live.mjs guards POST /stop with an Origin check ("a request from another page ... is refused"); live-shape.mjs's
identical Stop endpoint has none: `else if (req.url === '/stop' && req.method === 'POST') { Atomics.store(flag, 0, 1);
res.end('stopping'); }`. Both default to 127.0.0.1, but both accept `--host 0.0.0.0` (for Tailscale), and the comment
on live.mjs says exactly why the Origin check matters there. So when a shaping run is served on 0.0.0.0, any web page
the user has open can stop the search with a cross-site POST. Impact is small (the best shape so far is kept), but it
is a clear inconsistency: the same guard belongs on both. Fix: apply live.mjs's Origin check in live-shape.mjs.

### F-E (low, robustness, reproduced): an ASCII STL with a non-numeric coordinate yields NaN vertices, not an error

Where: packages/cad/lib/mesh.mjs:37.

`readStl` parses ASCII vertices with `[+m[1], +m[2], +m[3]]`; a token like `x` becomes NaN and flows into the
triangle list unflagged. Repro (scratch/cad-runtime/mesh-robust.mjs): `readStl(Buffer.from('vertex 0 0 0\nvertex x 0
0\nvertex 0 1 0'))[0]` -> `[[0,0,0],[null,0,0],[0,1,0]]` (NaN serialised as null). A corrupt STL then measures/matches
to NaN sizes rather than being rejected. Low, but measure/match present NaN as data. Fix: reject a vertex whose
coordinates are not all finite (as readDxf already does for its coordinates, mesh? — profilemeasure does this; readStl
does not).

### F-F (low, robustness, reproduced): bounds([]) returns Infinity sentinels instead of failing

Where: packages/cad/lib/mesh.mjs:123-127. `bounds([])` -> min/max of ±Infinity (size NaN; serialises as null).
No caller in scope guards an empty triangle list before calling bounds/volume, so an empty mesh propagates ±Infinity
into size/volume maths rather than giving a plain "no triangles". Low; a one-line guard in the readers already mostly
prevents an empty list reaching here, but bounds itself is public and unguarded.

### Note (security, suspected, for the security unit): stage keys cross the process boundary into path.join unchecked

sandbox.mjs:88 takes `r.stages` keys from the child's stdout and design.mjs:148 writes
`path.join(STAGES, `${k}.json`)` with no validation of `k`. The keys are currently produced by @rulecad/flexures'
laminaCache (not arbitrary design text), and a naive attempt to have a design emit its own `stages` map fails because
the runner appends its own JSON to stdout (scratch/cad-runtime: the combined output no longer parses). So this is not
reproduced as an escape; it is noted because the sink (an unsanitized key joined into a path that is then written)
would become a path-traversal write the moment a design could influence those keys. Harden by rejecting any key that
is not a plain hash (e.g. /^[0-9a-f]{8,}$/).

## Strengths

- The sandbox design is sound and honest: a child process under Node's permission model, an import hook
  (sandbox-hooks.mjs) confining a design to the seven allowed packages and its own project, `fetch` and process's
  routes to Node internals deleted in sandbox-run.mjs, and a stripped environment so tokens never reach a design. The
  header is candid about what it does and does not promise (network before Node 25). Values in, faces out — a clean
  boundary.
- 3MF output is valid and round-trips. `cad export` writes a well-formed OPC package (verified with an independent XML
  parser): [Content_Types].xml, _rels, a root model using the production extension with an external-component object,
  unit=millimeter; and the kit's own read3mf reads it back watertight (0 unpaired directed edges) with the right
  triangle count (1212). Exported and downloaded files are the same writer (threemf.mjs re-exports model-link's).
- The geometry maths is correct where it matters: mesh volume = 1000.0 for a 10^3 cube (signed-tetrahedron /
  divergence theorem), the Ericson closest-point routine matches hand calculations in the interior, vertex and edge
  Voronoi regions, `turns` is exactly the 24 proper rotations of the cube (all det +1, distinct), and `align` recovers
  a known rz90+translation to machine precision (max deviation 5e-15).
- The measured ledger's engineering is right: the join spring k = F·L²/(δ_total − δ_beam) is the textbook cantilever-
  with-torsional-spring result, the coupon modulus scales E ∝ 1/δ, and every write is guarded (a drop not exceeding the
  beam's own bending, a strength above zero and below the along-layer value) with a plain-words refusal.
- Robust parsers with plain messages: readDxf refuses SPLINE/ELLIPSE/blocks by name, reports an unclosed outline with
  the gap and where, and handles truncated input; read3mf terminates on a self-referential component cycle (depth
  guard) in ~2 ms; malformed STL/zip inputs are rejected rather than crashing.
- The optimiser live view (live.mjs) binds 127.0.0.1 by default, serves three.js only by basename (no path traversal),
  and guards POST /stop with an Origin check against cross-site requests — good security hygiene (which live-shape.mjs
  should copy, see F-D).
- `cad measure` runs end to end and renders correct drawings via headless Chrome: a 20×10×6 STL reports the right
  size/volume/section and writes traceable draft rules (kind derived, source recorded, placeholder names flagged).
- Player/animate are self-contained single-file viewers, reject empty mechanisms with clear messages, and build valid
  HTML/SVG; good for sharing a mechanism with no install.

## Coverage

Read in full (every file in scope): sandbox.mjs, sandbox-hooks.mjs, sandbox-preload.mjs, sandbox-run.mjs, live.mjs,
live-shape.mjs, preview.mjs, preview/page.html, targets.mjs, targets/gist.mjs, threemf.mjs, mesh.mjs, meshcmd.mjs,
measured.mjs, profilemeasure.mjs, player.mjs, animate.mjs, inplace.mjs, buildpage.mjs, order.mjs, sheet.mjs. Also read
for context: design.mjs (build cache, sandbox call), workspace.mjs (trust), host.mjs, parts.mjs, errors.mjs,
frameprint.mjs couponFigure.

Exercised (experiments, ~14 scripts/commands): cad new/check/export on a scratch box and the create-rulecad template;
reproduced the stale-cache bug two ways; drove the sandbox child directly through a logging wrapper; malformed
STL/zip/3MF into the readers; DXF good/hostile input; 3MF component cycle; volume/closest-point/turns/section/spans
maths against hand references; align against a known transform; a runaway-loop design with a self-imposed wall limit;
the targets trust-gate bypass; cad measure/--rules/--profile end to end with a generated STL; 3MF validated with an
independent XML parser and round-tripped; player/animate/slabLevels smoke tests.

Not covered, or only lightly: order.mjs (assemblyOrder) is large and subtle — read in full and I trust its structure,
but I did not build multi-part assemblies to exercise the take-apart/stuck/covers logic or merge rules, so its
correctness is read-level only; sheet.mjs drawing routines (threadDrawing, profileDrawing, the generic motor drawing)
were read but only lightly rendered; buildpage.mjs taskData/buildData were read, not run against a real machine
assembly; the mesh `surface`/`deviation`/`worst`/`stats` pipeline was exercised only through align and match, not with
open-edge meshes where the pseudo-sign heuristic matters; profilemeasure findFeatures/slotOf on a real extrusion
section (I only ran the no-slot "custom" path); the preview explode/marks layout was not visually inspected. I did not
run the full cad test.mjs (ground rule); I relied on the provided logs.

Limits: single 8-core/8 GB shared machine, no network, ~3-minute command cap; could not run the heavy cad test suite
or long optimiser/flexure live sessions; some findings touch security and are flagged for the separate security unit.

REPORT COMPLETE
