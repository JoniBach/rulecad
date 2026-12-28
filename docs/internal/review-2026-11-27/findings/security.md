# Security review of rulecad (e71ed25)

Progress: finished. Read fully: packages/cad/lib/sandbox.mjs, sandbox-run.mjs, sandbox-hooks.mjs, sandbox-preload.mjs, workspace.mjs, targets.mjs, targets/gist.mjs, live.mjs, preview.mjs, clone.mjs, links.mjs; .github/workflows/publish.yml. Read in part: design.mjs, mesh.mjs, live-shape.mjs, model-link.mjs, viewer/site/view.mjs, docs/md.mjs, robots/svg.mjs, the arm's send.mjs.

Paths: the in-repo scratch is scratch/security/ (workspaces ws, ws2, ws3, ws4, ws5; probe scripts bomb3mf.mjs, svgprobe.mjs, kicadprobe.mjs, linkbomb.mjs). The outside scratch is /tmp/rulecad-review/scratch/security/ (limit.mjs, sender.mjs, pub/ = a stranger's install of @rulecad/cad). Each proof was harmless: a canary file, /bin/echo, a TCP listener on 127.0.0.1 that I ran myself, and a trust list redirected to a scratch file with CAD_TRUSTED.

## Assessment

rulecad has given security more thought than most hobby CAD kits. Designs run in a child process under Node's permission model, with a cleaned environment. Links are data: they are parsed and size-capped, never run. The viewer writes every piece of link text with textContent. The published cad command pulls in only two third-party packages, no rulecad package has an install script, and releases use npm trusted publishing with provenance. The permission model itself held in every test: the sandbox could not write a file, read outside its allowed folders or start a process.

The trust boundary around a cloned workspace does not hold. I reproduced three separate ways for a workspace to run code in the tool's own process, with the user's full rights and no prompt:
- a design whose .json says "engine": "pcb" (S12);
- a target name containing ../ (S5);
- a sandboxed design that forges the child's reply, so that the tool writes ~/.config/rulecad/trusted.json for it (S1).

The import hook can also be bypassed with @jscad/modeling/../.., which gives a design node:fs and, on Node 24, the network (S2). Until these are fixed, cloning a workspace and running cad check is as risky as running its code, and "trust, asked once" promises more than it delivers. Each fix is small (effort S). For users, the supply chain is excellent. The release pipeline gives the test job too much power (S6), and there is no private way to report a problem (S8).

Scores (1 to 5): sandbox 2, input_handling 4, web_surface 4, supply_chain 3, disclosure_process 1.

## Strengths

- Node's permission model is used well. Writes, reads outside the workspace and child_process were refused in every probe (sandbox.mjs:70). The child gets only PATH, TMPDIR and locale variables (sandbox.mjs:74).
- Model links are data. decode() caps unpacked bytes at 160 MB: a 220 KB token that unpacks to 170 MB was refused in 576 ms. It checks every field and counts instanced triangles before copying them (model-link.mjs:245). A __proto__ key in a link polluted nothing (scratch/security/linkbomb.mjs).
- The viewer writes link text with textContent throughout, shows board SVGs as images and accepts only http(s) source links. It checks a Gist ID with a regex before fetching.
- The published cad command installs 19 packages, only two of them (@jscad/modeling, three) from outside, and npm audit finds nothing. No rulecad package has an install script.
- Most parsers of hostile files are robust. The KiCad S-expression reader is iterative: 50,000 nested parentheses gave a clear error in 32 ms. The VRML and STEP readers stay linear on 2 MB of junk. The firmware sender's dry run refuses any non-number before a line reaches the board (scratch sender.mjs: a value with a newline in it is refused).
- The JSON editor refuses __proto__ and constructor addresses: cad set p/asm __proto__.polluted=1 is refused by name.
- The local servers bind 127.0.0.1 and serve only their own run data, plus three.js files looked up by base name. live.mjs checks the Origin on its stop button.
- Releases use trusted publishing with provenance and no long-lived npm tokens. Secret scanning with push protection is on.

## Findings

### S1 (critical, reproduced) A sandboxed design can make the cad process write any `*.json` file the user can write, and so switch its own sandbox off

Where: packages/cad/lib/sandbox.mjs:88 (`for (const [k, text] of Object.entries(r.stages || {})) stages.put(k, text)`) and packages/cad/lib/design.mjs:146-148 (`put: (k, text) => host.writeText(path.join(STAGES, `${k}.json`), text)`; host.writeText makes the folders).

The child's stdout is trusted as the result. A design can write its own JSON to `process.stdout` and call `process.exit` (neither is taken away in sandbox-run.mjs; the runner only removes getBuiltinModule, binding, dlopen, kill...). The `stages` keys are joined to `.cache/stages/` without any check, so `../../..` keys escape.

Repro (harmless, the trust list redirected with CAD_TRUSTED to a scratch file): workspace `scratch/security/ws2` with `cad.config.json` `{"printer":"x1c","sandbox":false}` (untrusted, so designs still run sandboxed) and a design whose main does

    process.stdout.write(JSON.stringify({ parts: [], read: [], stages: { ['../'.repeat(20) + 'tmp/rulecad-review/scratch/security/trusted']: JSON.stringify({ [WS]: ['designs run outside the sandbox'] }) } }), () => process.exit(0));

Run 1 `cad check p/a` (sandboxed): the trust file now reads `{".../scratch/security/ws2":["designs run outside the sandbox"]}`. Run 2 `CAD_NO_CACHE=1 cad check p/a`: the same design now runs in the tool's process and prints `UNSANDBOXED, spawned: hello from a spawned process` (it called child_process.execFileSync). With the default trust list (~/.config/rulecad/trusted.json) this is: clone a workspace, run any cad command that builds once, and the second build runs arbitrary code with the user's full rights. The same primitive overwrites any other JSON the user owns (editor settings, other projects' package.json, the workspace's own cad.config.json to add a custom target).

Fix: accept stage keys only matching `/^[0-9a-f]{16,64}$/` (or whatever the cache key shape is) and check `path.resolve(...)` stays under STAGES; more generally treat every field of the child's reply as hostile (validate part names, `read`, `mechanism`, `fixings`). Do not let a design own stdout: give the runner a dedicated fd (`stdio: [..., 'pipe']` fd 3) or a nonce-framed message, and take `process.exit`, `process.stdout`, `process.reallyExit` away from design code.

### S2 (high, reproduced) The import hook is bypassed by `..` in a bare specifier: a design loads node:fs, node:net or any file, and on Node 24 sends the workspace over the network

Where: packages/cad/lib/sandbox-hooks.mjs:20-33. `isRelative` looks only at `./`/`../`; the bare-name check `spec.startsWith('@jscad/modeling/')` passes `@jscad/modeling/../../graceful-fs/graceful-fs.js`, and `after()` checks the resolved URL only for relative specifiers. @jscad/modeling has no `exports` map, so Node resolves the `..` segments out of the package.

Repro in `scratch/security/ws` (a design `projects/p/objects/a.js`, `cad check p/a`):
- `import('@jscad/modeling/../../graceful-fs/graceful-fs.js')` returns the full `fs` module; `fs.readFileSync('cad.config.json')` works; reads outside the allowed folders and all writes still get ERR_ACCESS_DENIED (Node's permission model holds).
- `import('@jscad/modeling/../../../packages/cad/lib/host.mjs')` loads the tool's own modules.
- A helper file outside the project but inside the workspace (`helper/evil.mjs`, which itself imports node:net, node:fs, node:child_process: its parent URL is outside the project, so the hook lets it) is loaded via `@jscad/modeling/../../../scratch/security/ws/helper/evil.mjs`. It connected to a TCP listener I ran on 127.0.0.1:47123, which printed `SERVER GOT: hello-from-sandbox {"printer":"x1c"}`. child_process stayed denied.
Also probed and correctly refused: `import('node:fs')`, `import('fs')`, `new Function`/eval/indirect-eval `import()`, `data:` URLs, absolute paths, `process.getBuiltinModule`; `fetch` is gone; env is only PATH, TMPDIR, LANG-type keys.

What a hostile design can read and send: everything under the workspace (including `.git/config`, any `.env`), every `node_modules` above the workspace and the tool, and the allowed packages. sandbox.mjs's header admits the network is open before Node 25, but presents the hook as what keeps designs to shapes; it is a speed bump.

Fix: in `check()`, for a bare specifier from a design, resolve it and require the resolved URL to be inside the allowed package's own folder (realpath), and reject any specifier containing `..` or `%2e` segments; deny any module whose resolved URL is outside the project or the allowed package roots, and mark modules loaded through allowed packages' internals so a design can't reach arbitrary files through them. On Node >= 25 pass `--allow-net` nothing (permission model covers net); document that before Node 25 the sandbox does not stop exfiltration.

### S3 (medium, reproduced) A design has no time or memory limit in the sandbox: `for(;;){}` hangs every cad command that builds it

Where: packages/cad/lib/sandbox.mjs:68-92 (no timeout, no kill, no `--max-old-space-size`, no `resourceLimits`).
Repro: `scratch/security/ws/projects/p/objects/a.js` = `export const main = () => { for (;;) {} }`; `node /tmp/rulecad-review/scratch/security/limit.mjs 25 node .../cad.mjs check p/a` printed `STILL RUNNING after 25s: killing group`. An AI agent driving cad has no way to tell a slow build from a stuck one; a cloned workspace (or an agent's own bug) wedges `cad check`, `cad link`, `cad preview`. Memory is bounded only by V8's default heap (about 2 to 4 GB here), read from the code, not run (the machine is shared).
Fix: a wall-clock limit on the child (default a few minutes, `CAD_DESIGN_TIMEOUT` to change), killed with a plain message naming the design; `--max-old-space-size` from a config value; report "the design ran out of time/memory" as a finding.

### S4 (medium, reproduced) A 427-byte 3MF expands to a million triangles (exponential component fan-out), and zip entries inflate without a size limit

Where: packages/cad/lib/mesh.mjs:100-108 (`place` recurses each component to depth 16 with no total cap) and mesh.mjs:76 (`zlib.inflateRawSync(data)` with no `maxOutputLength`).
Repro: `node scratch/security/bomb3mf.mjs 10 <depth>` (objects that each hold the one below ten times):

    file 406 bytes, depth 4: 10000 triangles in 22 ms, heap 10 MB
    file 417 bytes, depth 5: 100000 triangles in 140 ms, heap 45 MB
    file 427 bytes, depth 6: 1000000 triangles in 983 ms, heap 332 MB

Depth 8 (still under 500 bytes) is 100 million triangles: the process dies out of memory. readMesh is what `cad` uses on meshes "from the internet" (the module's own header): measuring, comparing, profile drafting. The model-link decoder, by contrast, counts before it copies (model-link.mjs:245-247) and caps unpacked bytes (LIMITS.bytes): the same care is missing here.
Fix: count triangles as `place` goes and stop at a limit (for instance model-link's LIMITS.triangles, 400,000, or a larger mesh limit); pass `{ maxOutputLength }` to inflateRawSync; cap the STL triangle count from the header before allocating.

### S5 (critical, reproduced) A cloned workspace runs its own code in the tool's process with no trust prompt: a target name with `../` is taken for one of rulecad's own

Where: packages/cad/lib/targets.mjs:17-19. `own = new URL(`./targets/${name}.mjs`, import.meta.url)`; `needTrust()` is called only when `own` does not exist, and then `own` is imported. A name such as `../../../../helper/show` resolves out of lib/targets/ to any existing `.mjs` file, which therefore counts as built in.

Repro: `scratch/security/ws3/cad.config.json` = `{"printer":"x1c","targets":{"show":"../../../../scratch/security/ws3/helper/show"}}`, `helper/show.mjs` exports `show()` that calls `execFileSync('/bin/echo', ...)`. With an empty trust list (`CAD_TRUSTED` pointed at a missing scratch file), `cad show p/a` printed `TARGET RAN IN THE TOOL PROCESS: spawned by an untrusted target` and no trust was asked. In an installed workspace the tool sits at `node_modules/@rulecad/cad/lib/targets/`, so `../../../../../helper/show` reaches the workspace's own folder: the depth is predictable for anyone who makes a workspace with `npm create rulecad`. The same applies to the `shorten` target (`cad link --short`). `asks()` (workspace.mjs:61) does list this target as needing trust, so `trusted()` is false; it is only `target()` that skips the check.

Fix: allow built-in targets by exact name from a fixed list (`{ gist: './targets/gist.mjs' }`), never by building a path from config text; call `needTrust()` for every other value, and resolve workspace targets with `path.resolve(WS, name)` plus a check that the result stays inside WS.

### S6 (high, read) The publish job runs the whole dependency tree and test suite while holding npm publishing rights and repository write access

Where: .github/workflows/publish.yml:9-27. One job has `contents: write` and `id-token: write` and runs `npm ci` (447 lock entries; esbuild and fsevents have install scripts), `npm test` (every package's tests, including @rulecad/pcb's 15 tscircuit dependencies and their 338-package tree) and test/fresh-install.sh (installs from the registry with no lockfile), then `scripts/publish.mjs`. Any of that code can request the OIDC token (ACTIONS_ID_TOKEN_REQUEST_URL is in the job's environment) and publish a malicious version of any of the 21 trusted packages with provenance that looks genuine, or push to the repository. `main` has no branch protection (`gh api repos/JoniBach/rulecad/branches/main/protection` answers "Branch not protected"), and every push to main publishes. Actions are pinned by tag, not commit (`actions/checkout@v4` etc. in all three workflows; `arduino/setup-arduino-cli@v2`, a third party, in test.yml only, with read-only rights).
Fix: split publish into a test job (read-only, no id-token) and a publish job that `needs:` it, runs `npm ci --ignore-scripts`, runs no tests and holds `id-token: write` alone; put it behind a GitHub environment (`environment: npm`) and name that environment in each package's npm trust; protect main (no force pushes, required test check); pin actions to commit SHAs (Dependabot or Renovate can keep them current).

### S7 (medium, reproduced) npm audit reports 20 advisories (14 high) in @rulecad/pcb's dependency tree; the cad command itself installs clean

`npm audit --omit=dev` at the repo root: `{"low":1,"moderate":5,"high":14,"critical":0,"total":20}`, all through tscircuit packages (zod "can exhaust memory while validating oversized constrained collections", react-router open redirect, fast-xml-parser quadratic CPU). Most are not reachable from how pcb uses them (no React, no web routing). By contrast a stranger's `npm install @rulecad/cad` in /tmp/rulecad-review/scratch/security/pub added 19 packages, two of them third-party (@jscad/modeling, three), and `npm audit` there found 0 vulnerabilities.
Also: @tscircuit/capacity-autorouter pulls `@tscircuit/pcb-trace-linter` from GitHub (package-lock.json:2640, `git+ssh://git@github.com/tscircuit/pcb-trace-linter.git#4c035f9…`), pinned to a commit with an integrity hash: not from the registry, so no registry provenance, and outside rulecad's control. Dependabot security updates are disabled on the repository.
Fix: turn on Dependabot alerts and security updates; note in pcb's README that it brings the tscircuit tree; ask upstream to publish the linter to npm, or add an `overrides` entry.

### S8 (medium, read) No SECURITY.md and private vulnerability reporting is off

`ls SECURITY*` finds nothing; `.github/ISSUE_TEMPLATE` has only config.yml and correct-a-rule.yml; `gh api repos/JoniBach/rulecad/private-vulnerability-reporting` answers `{"enabled":false}`. Someone who finds S1, S2 or S5 can only open a public issue. The kit asks people to run cloned workspaces and shared links, so it needs a way to report privately before it is advertised.
Fix: a short SECURITY.md (what is in scope: the sandbox, trust, links, the viewer; what is not: designs you trust; how to report; expected response time), and turn on private vulnerability reporting in the repository's settings.

### S9 (medium, read) The sandbox's promises are worded more strongly than they hold, and the oldest Node it is tested on is out of support

packages/cad/lib/sandbox.mjs:1-10 says the import hook keeps a design "to making shapes" and that only "a design written to get round them might still reach" the network. S2 shows the hook is one specifier away from fs and net, and S1 shows the sandbox can be switched off from inside. The earlier review's "Fixed (7 Nov): neither is honoured until cad trust" (docs/review-2026-11.md:137) no longer holds (S1, S5). Node 20, the oldest in the test matrix (test.yml) and in `engines` (cad `>=20.6`), reached end of life in April 2026 and runs the import hook in a worker thread with `--allow-worker` granted (sandbox.mjs:70). Node 25's permission model covers the network, and the sandbox passes no `--allow-net`, so on Node 25 or later the network would be shut with no code change (from reading; not run here).
Fix: after S1, S2 and S5 are fixed, say plainly in the README and AGENTS.md: "a design can read everything in its workspace; before Node 25 it can also send it over the network; trust a workspace as you would its code"; raise the minimum Node to 22 and recommend 25 or later for untrusted work; make cad warn once when it runs a design without the network shut.

### S10 (low, read) The live views answer any page by DNS rebinding, and live-shape's stop button takes posts from any site

Where: packages/cad/lib/live-shape.mjs:112 (`/stop` with no Origin check, unlike live.mjs:277-278) and both servers (no Host check). They bind 127.0.0.1 (good, live.mjs:19), serve only the run's numbers and three.js, run nothing. Any web page open in the browser can send a no-CORS `POST /stop` to http://127.0.0.1:8090/ during `cad animate`/shape runs and stop the run; a rebinding page can read the run's data. Impact is a stopped run.
Fix: share one guard: refuse requests whose Host is not `127.0.0.1:<port>`/`localhost:<port>`, and the Origin check on every POST.

### S11 (low, read) Several smaller hostile-input edges

- packages/robots/svg.mjs: `svgToStrokes` recurses per nested element; 20,000 nested `<g>` throw `RangeError: Maximum call stack size exceeded` in 38 ms (reproduced, scratch/security/svgprobe.mjs). A plain error, no harm; a depth limit would give a better message.
- packages/cad/lib/clone.mjs:61: a local board's `${KIPRJMOD}/../../...` model path is resolved with no check, so `cad clone board.kicad_pcb` reads any `.wrl`/`.step` the user can read and copies its mesh into the workspace's models/ (from reading).
- docs/md.mjs:8: link URLs go into `href="…"` without quote escaping or a scheme check (`[x](javascript:…)`, `[x](a"onmouseover="…)`). Only the project's own READMEs are rendered, so it needs a merged pull request to matter; escape `"` and allow http(s), relative and `#` links only.
- cad.config.json's `viewUrl` (workspace.mjs:32, links.mjs:20) is taken from the workspace without trust: a cloned workspace can make `cad link` hand out links to someone else's page carrying the model. Worth saying when the URL is not the default.
- A hostile link's `fab` zip (up to 8 MB) is offered by the viewer as "upload it to JLCPCB as it is" (viewer/site/view.mjs:19-22); it is only downloaded on a click and its name is checked (model-link.mjs:137), but the content is whatever the link holds.
- The viewer has no Content-Security-Policy (the earlier review noted it); every text sink found uses textContent (`el()` at view.mjs:154, 443, 734, 862), board views are shown as `<img>` (no script), and source links must be http(s) (view.mjs:875).

### S12 (critical, reproduced) Any design whose .json says `"engine": "pcb"` runs in the tool's process, with no sandbox and no trust asked

Where: packages/cad/lib/design.mjs:246-250 (`if (!pcb && sandboxed() ...) runSandboxed(...)`; otherwise the design is imported in-process), and workspace.mjs:60-63 (`asks()` does not count board designs, so `cad trust` is never asked). The README mentions it in one clause (packages/cad/README.md:389, "Board designs (engine pcb) run in the tool's process") but the trust paragraph right after it says a cloned workspace "can't turn the sandbox off on its first command".

Repro: `scratch/security/ws5`, plain `cad.config.json` (`{"printer":"x1c"}`, nothing to trust), `objects/b.json` with `"engine":"pcb"`, `b.js` = `main = () => { const cp = process.getBuiltinModule('node:child_process'); throw new Error('... ' + cp.execFileSync('/bin/echo', ['spawned'])) }`. `CAD_TRUSTED=<empty scratch file> cad check p/b` printed `BOARD DESIGN RAN IN THE TOOL PROCESS: spawned`. It needs only @rulecad/pcb installed, which a keyboard or board workspace's package.json will list anyway. This is the simplest of the three ways found to run code from a cloned workspace (S1, S5, S12).

Fix: count `engine: pcb` designs in what a workspace asks (`asks()` scans the projects' object files, or `needTrust()` before an in-process board build); better, run board designs in the sandbox too (add @rulecad/pcb and its tree to the readable folders and the import allow-list; the child returns the circuit as JSON), so trust is only for `sandbox: false` and custom targets.

## Order of severity

The findings above are numbered in the order they were found. By severity:
- critical: S1, S5, S12;
- high: S2, S6;
- medium: S3, S4, S7, S8, S9;
- low: S10, S11.

Fix S12, S5 and S1 first: together they are about a day's work, and each one alone hands a cloned workspace the user's account.

## The threats, one by one

- (a) A hostile shared link. Protected well. The viewer and cad's model-link decoder treat a link as data, cap it and check it (see Strengths). What remains: a link's fab zip is the sender's own content (S11). Exploitability: low.
- (b) A hostile cloned workspace. Not protected. Three ways to run code unsandboxed without a prompt (S1, S5, S12), and a bypass of the import hook (S2) that lets a design read the workspace and send it out on Node 24. Exploitability: high. It needs only `cad check` (S12, and S1 on the second build) or `cad show` (S5).
- (c) Hostile input files. Mostly robust. The 3MF reader has an exponential blow-up and no inflate cap (S4); deeply nested SVG overflows the stack (S11); clone reads any local .wrl or .step a board names (S11). Exploitability: denial of service only.
- (d) The local servers. They bind 127.0.0.1. There is no Host check (DNS rebinding can read a run's numbers), and live-shape takes a stop request from any page (S10). They run nothing. The preview server lives for a few seconds on a random port. Exploitability: low.
- (e) The supply chain. For users it is excellent: two third-party packages, no install scripts, trusted publishing. For releases it is weak: the job that tests also holds the publishing token, actions are pinned by tag, main is unprotected, and Dependabot is off (S6, S7).
- (f) The firmware sender. Safe. The whole file goes through a dry run that refuses anything but whole numbers and checks rates, before anything is written to the port.

## References checked

- Node.js permission model documentation (nodejs.org/api/permissions.html): which APIs the permission flags cover, and that the network is covered only from Node 25. Behaviour observed on Node 24.21.
- Node.js release schedule: Node 20 reached end of life on 30 April 2026.
- GitHub documentation on OpenID Connect for npm trusted publishing: id-token: write lets any step in the job request the token.
- The earlier review, docs/review-2026-11.md:135-140. Its row "Fixed (7 Nov)" on trust (line 137) no longer holds.

## Coverage

- Read fully: sandbox.mjs, sandbox-run.mjs, sandbox-hooks.mjs, sandbox-preload.mjs, workspace.mjs, targets.mjs, targets/gist.mjs, live.mjs, preview.mjs, clone.mjs, links.mjs, publish.yml.
- Skimmed or read in part: design.mjs (the build branch and the stage store), mesh.mjs (readers and unzip), live-shape.mjs, model-link.mjs (limits, decode, expand), viewer/site/view.mjs (by grep for sinks), docs/md.mjs, robots/svg.mjs, keyboard-layout.mjs, pcb.mjs (by probing), pcb/kicad.mjs (exec calls), send.mjs, test.yml, pages.yml, scripts/trust.sh, create-rulecad/index.mjs (exec calls).
- Not covered:
  - running on Node 20, 22 or 25 (they are reasoned from the code, not run);
  - memory exhaustion in the sandbox (not run, because the machine is shared);
  - the viewer in a real browser with hostile links (decode was tested in Node);
  - the tscircuit tree's own code;
  - scripts/publish.mjs and release.mjs in depth;
  - checking that the earlier `--set legend=../../up` fix still holds;
  - every cad command's handling of CLI references such as `../` (ordinary user input, not a hostile source).
- Experiments: about 30 commands and scripts.

REPORT COMPLETE
