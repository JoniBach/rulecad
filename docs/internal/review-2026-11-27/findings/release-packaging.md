# Review unit: release, packaging and dependencies (release-packaging)

Files finished: all in scope (scripts/release, publish, publish-plan, shipped, types .mjs; first-publish.sh; trust.sh; publish.yml; test.yml read for context; every packages/*/package.json; package-lock.json checked by script; fresh-install.sh; publish-plan.test.mjs; release.test.mjs; CHANGELOGs measured by script, cad CHANGELOG skimmed). Status: complete.

## Assessment

The packaging of the small libraries is in good shape and the release machinery is thoughtful, but the kit's stated
promises about runtimes, licences and versions are looser than its code. Measured: every package's tarball contains
what its modules import and its exports/types targets (20 tarballs checked by script, no missing file, LICENSE in all);
the 16 typed small packages ship exactly the modules shipped.mjs finds; the lockfile agrees with every workspace
manifest (0 mismatches); all 40 internal ranges cover the current version and every named import exists at its floor
version on npm. A stranger's `npm install @rulecad/cad` is 19 packages, 37 MB, 3 s, 0 advisories, no install scripts,
all MIT/CC0. Trusted publishing with provenance works (310 of 352 versions attested; every later release tagged), and
the publish plan holds a new package back without blocking the rest.

What holds it back: the Node floor is wrong (cad, pcb, create-rulecad and flexures crash on Node 20.6, which they
claim; the floor is never tested, and Node 20 is end-of-life); publishing does not wait for the Windows/macOS/Node 20
matrix that CONTRIBUTING says gates it; topopt's MMA looks like a translation of GPL code shipped as MIT; the published
.d.mts files do not type-check; the viewer's npm contents drift under one version; and the version record (98 patch
numbers in cad 0.7, 40 never published, a CHANGELOG that starts at 0.7.56 with sections for versions nobody can
install) tells a user little. pcb's install (363 packages, 842 MB, 18 high advisories) is upstream's doing but is the
first thing a keyboard maker meets.

The ssh git dependency is not a blocker: `GIT_SSH_COMMAND=/usr/bin/false npm install @rulecad/pcb` with a fresh cache
succeeded (npm fetches github: dependencies as https tarballs from codeload.github.com). It does need github.com
reachable and is invisible to npm audit.

## Findings (most severe first by number is not guaranteed; severity is in each heading)

### F1 (high, reproduced). Stated Node floors are below the real one: cad, pcb, create-rulecad (>=20.6) and flexures (>=20) crash at start-up on Node 20.6
- Where: packages/cad/package.json engines ">=20.6"; packages/flexures/package.json ">=20"; packages/pcb/package.json ">=20.6"; create-rulecad ">=20.6". The cause: JSON import attributes (`import x from '...json' with { type: 'json' }`), which Node accepts from 20.10, in fixings/threads.mjs, fixings/model.mjs, fixings/strength.mjs, fixings/pins.mjs, fixings/magnets.mjs, frames/catalogue.mjs, frames/slotnut.mjs, frames/fitting.mjs, frames/printing.mjs, motors/motors.mjs, motors/drivers.mjs. fixings, frames and motors themselves state >=20.10 correctly; their dependents do not inherit it.
- Repro: `npm install node@20.6.0` in a scratch folder (gives a 20.6.0 binary); stranger install `npm install @rulecad/cad@0.7.97`; `node206 node_modules/@rulecad/cad/bin/cad.mjs --version` -> `SyntaxError ... motors.mjs:10 import nema17 from '@rulecad/rules/nema17.json' with { type: 'json' }; Unexpected token 'with'`. Even `--version` dies. `import('@rulecad/flexures')` on 20.6: `FAIL Unexpected token 'with'`. On Node 20.10.0 the same install runs `cad check home/soap-tray` to exit 0 (with an ExperimentalWarning about JSON modules on stderr).
- Also: robots states >=20.10 but imports fine on 20.6 (over-stated, harmless). rules and viewer state no engines.
- The floor is never tested: test.yml runs `node: 20`, which setup-node resolves to the newest 20.x, so 20.0-20.9 are never run. And Node 20 reached end of life on 30 April 2026: the kit advertises an unsupported runtime as its floor.
- Fix: one engines value for every package, computed as the max over its dependency closure (a test can assert it), and test that exact floor in CI (`node-version: 20.10.0` or, better, move the floor to >=22 since 20 is EOL and the JSON-modules warning goes away on 22).

### F2 (medium, read + run history). The publish workflow does not wait for the cross-platform test workflow, although CONTRIBUTING says it does
- Where: .github/workflows/publish.yml (on: push to main; its own `npm test` on ubuntu-latest, Node 24 only); CONTRIBUTING.md:68 "Merging it to main publishes: GitHub Actions tests it on Linux, macOS and Windows, then publishes".
- publish.yml and test.yml are independent workflows triggered by the same push. A failure that only shows on Windows, macOS or Node 20 (the matrix in test.yml) does not stop a publish. Example of the gap in practice: #333 (merged 27 Nov as 14b7cca) fixed an ENOENT race seen only on Windows; any release merged while it was open would have gone out with it.
- The publish job also repeats the whole suite on every push to main, even when nothing is due: measured from run logs, 3832 s (run 45977886193, e71ed25, published 5) and 2376 s (run 46006256920, 14b7cca, "nothing new to publish"). Of the last 25 publish runs, 11 were cancelled by a later push (concurrency group without cancel-in-progress keeps one pending).
- Fix: make publish a `workflow_run` on test (conclusion success, branch main) or one workflow with `needs:`; skip the suite when `publish-plan` finds nothing due (run the plan first, cheaply). Or correct CONTRIBUTING.

### F3 (medium, reproduced). @rulecad/viewer's published contents drift from its version: the site bundles printcheck and robots at pack time, but the viewer is never re-released when they change
- Where: packages/viewer/package.json (`"prepack": "node scripts/build.mjs"`, printcheck/robots/model-link only as devDependencies); scripts/release.mjs follows only dependencies and peerDependencies.
- Repro: `npm pack @rulecad/viewer@0.3.13` (published) vs `npm pack` of packages/viewer at e71ed25 (same version 0.3.13): `diff -rq` -> site/printcheck.mjs, site/robots/robots.mjs, site/robots/toolpath.mjs differ (unpacked 859,815 vs 870,774 bytes). So the hosted model page from npm runs an older print check than the same version number built from the repository, and the GitHub Pages site (built fresh) differs from the npm package of the same version.
- Fix: have release.mjs treat a bundled devDependency as a dependency (a "bundles" list in the viewer's package.json), so a printcheck/robots/model-link release also releases the viewer, following it.

### F4 (medium, reproduced). Installing @rulecad/pcb brings 363 packages, 842 MB, React, sharp with an install script and 22 audit advisories (18 high)
- Repro (stranger, fresh cache, ssh disabled): `GIT_SSH_COMMAND=/usr/bin/false npm install --cache <fresh> @rulecad/pcb@0.5.5 @jscad/modeling` -> "added 363 packages in 44s"; `du -sh node_modules` 842M; `npm audit` -> {"moderate":4,"high":18,"critical":0}: zod (memory exhaustion), sharp 0.32.6 (libvips CVEs), react-router (open redirect), via tscircuit -> graphics-debug -> looks-same -> sharp, etc. Largest: tscircuit 149 MB, @tscircuit/runframe 134 MB, @tscircuit/cli 91 MB, @tscircuit/eval 64 MB, lucide-react 48 MB.
- Cause: `circuit-json-to-gerber@0.0.113` declares `tscircuit: "*"` as a required peer, so npm installs the whole tscircuit meta-package (CLI, React runframe, eval) whether pcb pins it or not. Measured: installing pcb's dependencies without its `tscircuit` pin still gave 310 packages and 876 MB. pcb's source never imports `tscircuit` (grep of packages/pcb/*.mjs). The README (packages/pcb/README.md:189) explains the pin honestly.
- The root package.json `overrides: { sharp: ^0.35.5 }` fixes sharp only inside this repository: users get sharp 0.32.6. npm 11 refuses its install script by default ("1 package has install scripts not yet covered by allowScripts"), so it is unused but warned about.
- Contrast, measured the same way: `npm install @rulecad/cad@0.7.97` -> 19 packages, 37 MB, 3 s, 0 vulnerabilities, no install scripts (pcb is an optional peer of cad, correctly not installed).
- Fix: keep pcb strictly opt-in (it is) and say the size in the docs where a maker meets `cad board`; ask upstream to mark tscircuit optional in peerDependenciesMeta (the README cites tscircuit/circuit-json-to-gerber#200); or write Gerbers without circuit-json-to-gerber.

### F5 (medium, measured). The version history tells a user little: cad has 98 patch numbers in 0.7, 40 never published, a CHANGELOG that starts at 0.7.56, and headings for versions that are not on npm
- Measured (script vers.mjs over the registry packuments): cad 0.7.x has 58 of 98 numbers on npm (0.7.13-0.7.24 never published, among others). The CHANGELOG has 27 sections, the oldest 0.7.56 (CHANGELOGs were introduced 16 Nov in #284); nothing before is recorded except the GitHub Releases' commit lists. Sections for versions never published: cad 0.7.95, 0.7.93, 0.7.91, 0.7.79; flexures 0.5.16, 0.5.14; topopt 0.3.7, 0.3.5. A user cannot install 0.7.95 ("a rubber is refused as a printed fitting"); the change reached npm in 0.7.97 with no note saying so.
- Four packages have no CHANGELOG at all: fit, keyboard-layout, model-link, versions.
- New features have gone out as patches (e.g. cad 0.7.75 "parts milled, cast or printed in a powder bed", 0.7.62 "commands that write projects") although CONTRIBUTING now says minor is for anything new. Under a caret range on 0.x, patch and minor are the only signals a user has; with features in patches a user cannot tell a fix from a new behaviour.
- GitHub Release notes are the package's commit subjects since the last tag (scripts/publish.mjs release()), not the CHANGELOG section release.mjs writes, so the two records disagree in wording and scope (e.g. @rulecad/cad@0.7.97's release lists #335, #330, #332, #328; the CHANGELOG's 0.7.97 heading is "robust: true").
- Fix: before advertising, cut a minor of each package (cad 0.8.0) with a short "what's in 0.8" summary; from then on use the change-note bumps as written; make publish.mjs use the CHANGELOG section as the release body; mark sections never published ("not published; in 0.7.97") or let release.mjs fold a section into the next when the version never reached npm; add CHANGELOGs to the four packages.

### F6 (high, read; legal judgement suspected). topopt's MMA is a close translation of Svanberg's GPL-licensed MATLAB mmasub/subsolv, published under MIT with no licence note
- Where: packages/topopt/topopt.mjs:1010-1060 (`mma`, `subsolve`); the comment says "as his 2007 mmasub and subsolv". The code keeps Svanberg's MATLAB names and structure line for line: raa0, albefa, asyinit = 0.5, asyincr = 1.2, asydecr = 0.7, zzz, xold1/xold2, low/upp, alfa/beta, p0/q0/P/Q, a0/a/c = 1000/d = 1, and in subsolve xsi, eta, mu, zet, s, lam, epsi, with the 2007 version's `0.001*(pp+qq) + raa0/span` term.
- Svanberg's MATLAB code is distributed under the GNU GPL: the widely used Python port (github.com/arjendeetman/GCMMA-MMA-Python, `gh api repos/arjendeetman/GCMMA-MMA-Python` -> license GPL-3.0) says "The original MATLAB code was taken from http://www.smoptit.se/ under the GNU General Public License ... Original work written in MATLAB: Copyright (c) 2006-2009 Krister Svanberg". A translation that follows the code this closely is likely a derivative work; the method itself (the 1987 paper) is free to implement.
- Impact: @rulecad/topopt (and cad, which depends on it) is offered as MIT; a company relying on that could be shipping GPL-derived code without knowing. The owner's own principle is permissive, accessible work.
- Fix: rewrite mma/subsolve from the published description (Svanberg 1987; "MMA and GCMMA - two methods for nonlinear optimization", 2007 notes), as NLopt did for its MIT-licensed MMA, keeping the existing tests as the referee; or ask Svanberg for permission to use the translation under MIT and record it. Until then, say so in topopt's README.

### F7 (medium, reproduced). The published TypeScript declarations do not type-check; `npm run types` cannot notice because it runs with --skipLibCheck and never checks its own output
- Repro: in a stranger install of @rulecad/cad@0.7.97, a file `t.mts` importing @rulecad/fea, fixings, flexures, frames, gears, shapes, topopt, variables, motors, robots, fea/threads; `tsc --noEmit --strict --module nodenext --moduleResolution nodenext t.mts` -> 55 errors, 54 inside node_modules/@rulecad/*.d.mts: 9 frames declarations (belts, door, ends, guide, jig, panel, rods, services, wheels) emit e.g. `export namespace DOOR_DEFAULTS { namespace pin { export { text as rule }; export { kind }; export { value }; ... } }` -> "TS2304 Cannot find name 'value'", "TS2686 'text' refers to a UMD global"; also topopt.d.mts (3), flexures/beams.d.mts (3), shapes/seats.d.mts (2). With --skipLibCheck: only 1 error (below).
- The objects built by `rule(...)` helpers (frames' *_DEFAULTS) come out as empty namespaces, so even with skipLibCheck their types are wrong for editors.
- @rulecad/cad's 16 library subpaths (./assembly, ./design, ./workspace ...) ship no declarations at all (cad is not in scripts/types.mjs TYPED): TS7016 "Could not find a declaration file for module '@rulecad/cad/assembly'". Same for pcb.
- Fix: in types.mjs, after emitting, run tsc --noEmit on a generated consumer file per package without --skipLibCheck; give `rule()` results an explicit JSDoc @type so tsc stops inferring namespaces; add cad and pcb to TYPED or say in their READMEs that they are untyped.

### F8 (low, reproduced). Ranges whose floor was never published, and floors far below current
- 40 internal ranges, all cover the current version of their target (script ranges.mjs; 0 not covering). 23 have a floor below current. All named imports a dependent uses exist at its floor version on npm (script floors.mjs fetched each floor tarball: all "ok"), so nothing breaks today. But two floors do not exist on npm: fit's `@rulecad/printcheck ^0.3.0` (0.3.0 never published; fit could resolve 0.3.0 only if it existed) and flexures' `@rulecad/fea ^0.2.5` (0.2.5, 0.2.6 and 0.2.12 never published). versions keeps `@rulecad/variables ^0.1.0 || ^0.2.0 || ^0.3.0`.
- release.mjs raises ranges only in packages it releases, so floors drift further each release. Fix: let release.mjs raise every internal range to the current version of its target (cheap, honest), or test that each floor exists on npm.

### F9 (low, read). release.mjs's own caret logic: `covers()` treats any non-caret range as covering, and ^0.0.x as a minor range
- Where: scripts/release.mjs:61-66. `if (!m) return true` means a dependent pinned exactly ("0.2.0") or with "~" or "||" is never released as following. `^0.0.3` in npm allows only 0.0.3, but covers() accepts any 0.0.z >= 3. No such range exists today (all internal ranges are single carets except versions' "||" range), so this is latent. Fix: use the semver package (already in the lockfile) for `covers`.

### F10 (low, read). The change-note flow has no guard and one misattribution case
- Nothing checks that a pull request touching a package's shipped files adds a note (grep of test/, scripts/, .github/ for "changes/": only release.mjs). A fix merged without a note never triggers a release and is invisible in the CHANGELOG.
- A release PR made from main at time T and merged after a feature PR (with a note) has landed ships that feature's code in the release while its note waits for the next one: the CHANGELOG then credits the change to the wrong version. Changesets-style flows avoid this by regenerating the release PR on every push to main.
- create-rulecad's `CAD = '^0.7.0'` (packages/create-rulecad/index.mjs:70) is outside release.mjs's reach: a cad minor makes the release PR's own test fail until it is edited by hand (simulated: a minor note on cad -> release plan "@rulecad/cad 0.7.97 -> 0.8.0", create-rulecad not released).
- Fix: a CI job on pull requests that fails when packages/<x>/ shipped files change with no packages/<x>/changes/*.md (with a "no-release" escape label); make the publish job warn when a package it publishes still has notes waiting; teach release.mjs the CAD constant.
- Also (suspected): cad's optional peer range `@rulecad/pcb: ^0.1.0 || ^0.2.0 || ^0.3.0 || ^0.4.0 || ^0.5.0` accepts five pcb minors; nothing tests cad against pcb 0.1-0.4 and cad 0.7.97's board code is unlikely to work with them. Narrow it to ^0.5.

### F11 (low, measured). Licences of the third-party tree: nothing incompatible is loaded, but pcb's tree has gaps
- Scan (script lic.mjs over every installed package.json). cad's install: 19 packages, 18 MIT + 1 CC0 (rules), every one with a licence file: clean.
- pcb's install: 323 distinct packages: MIT 188, ISC 21, Apache-2.0 16, BSD 11, MPL-2.0 2 (@resvg/resvg-js, a direct dependency: file-level copyleft, fine to use unmodified), LGPL-2.1 1 (occt-import-js), LGPL-3.0-only 1 (rollup-plugin-dts), MIT OR WTFPL, BlueOak, Unlicense, 0BSD; and 77 with no `license` field (almost all tscircuit packages; most do carry an MIT LICENSE file). Both LGPL packages arrive only through the `tscircuit` meta-package (circuit-json-to-gltf -> occt-import-js; tscircuit -> rollup-plugin-dts) and are never loaded by pcb.
- `@rulecad/pcb` depends directly on `@tscircuit/copper-pour-solver@0.0.67`, whose npm tarball has neither a licence field nor a licence file (its GitHub repository is MIT per `gh api repos/tscircuit/copper-pour-solver/license` -> MIT).
- Repository root (dev tree, 314 packages) adds @img/sharp-libvips (LGPL-3.0-or-later, dev only, via sharp for the docs).
- Credits: three.min.js keeps its MIT header and ships site/three.LICENSE (good). pcb/circuit.mjs:969 credits "Ported from tscircuit core's withFixedTraces (MIT licence)" but the MIT notice (copyright line and permission text) the licence asks for is not reproduced in the package. The MMA port: see F6.
- Every rulecad tarball contains its LICENSE (20 MIT, rules CC0-1.0); measured from npm pack --dry-run.
- Fix: a THIRD-PARTY notice in pcb with tscircuit's MIT text; ask tscircuit to add licence fields/files (copper-pour-solver); add a licence scan to CI (an allow-list test like zero-deps).

### F12 (low, measured). 42 of 352 published versions carry no provenance, including a 0.0.0-stage placeholder in every package
- Registry packuments (script reg.mjs): 352 versions over 21 packages; 0 deprecated; every package has `0.0.0-stage` ("Temporary package placeholder for staged publishing", 2 files, 334 bytes) and its first real version without provenance (published by hand, as first-publish.sh must); every later version has an attestation. 289 GitHub Releases/tags; all 21 provenanced versions without a release are from 15 Oct, before releases were made, so the tagging step has not missed one since.
- Fix: `npm deprecate <pkg>@0.0.0-stage "placeholder"` for the 21; nothing else needed.

### F13 (low, read). first-publish.sh publishes the working tree as it is
- scripts/first-publish.sh publishes `packages/$dir` from the local checkout: no check that the tree is clean or at origin/main, no tests, in `ls` (alphabetical) order although its header says "Publish a package before the ones that depend on it". The hand-published first version then never goes through the workflow (the workflow skips versions already on npm). Fix: refuse a dirty tree or a HEAD not on origin/main; order with publish-plan's `plan()`; run that package's tests first.

### F14 (low, reproduced). The viewer's prepack prints to stdout, breaking `npm pack --json`
- `cd packages/viewer && npm pack --dry-run --json` -> first line "site/: .nojekyll, check.mjs, index.html, ..." before the JSON (JSON.parse fails). Tools that read npm's JSON (release tooling, scanners) break. Fix: log to stderr in scripts/build.mjs.
- Also packed but stray: create-rulecad ships machines/arm/projects/arm/drawings/test.svg (225 bytes, a test drawing). Harmless.

## Strengths

- Tarballs are complete and lean: a script over `npm pack --dry-run --json` for all 20 packages found no shipped module importing a missing file and no exports/types target missing; LICENSE in every tarball; no tests or scratch shipped (one 225-byte test.svg aside).
- cad's install is small and clean: 19 packages, 37 MB, 0 advisories, no install scripts, 100% MIT/CC0, pcb rightly an optional peer.
- Trusted publishing with provenance on every version after the first; GitHub Releases and tags for every version since mid-October (0 missed).
- publish-plan.mjs orders by dependency, holds back only a new package and its dependents, and fails the run loudly at the end so a first publish is not missed; idempotent on re-run (versions already on npm are skipped).
- release.mjs's change notes remove the version-bump merge conflicts; it is tested (7 tests pass), dry-runs, and releases dependents whose caret no longer covers a new minor (simulated: a fea minor released topopt, gears, flexures, frames and cad as following, in a correct order).
- test/fresh-install.sh installs the packed tarballs into an empty project without the lockfile, as a stranger would, and runs a design check and the board engine, in CI and before every publish.
- Internal ranges are honest today: all cover current versions; every import used exists at its floor.

## References checked

- npm semver caret rules for 0.x (^0.0.z exact, ^0.y.z within the minor): docs.npmjs.com/cli/v11/using-npm/semver.
- Node release schedule: Node 20 end-of-life 30 April 2026; JSON import attributes unflagged in Node 20.10 / 18.20 (measured directly: 20.6.0 fails, 20.10.0 runs).
- Svanberg MMA licence: github.com/arjendeetman/GCMMA-MMA-Python README (GPL-3.0; "original MATLAB code ... under the GNU General Public License").

## Coverage

- Read fully: scripts/release.mjs, publish.mjs, publish-plan.mjs, shipped.mjs, types.mjs, first-publish.sh, trust.sh; .github/workflows/publish.yml and test.yml; test/fresh-install.sh, publish-plan.test.mjs, release.test.mjs; CONTRIBUTING.md releasing section; all packages/*/package.json (by script and pcb/viewer by eye).
- Measured by script: npm pack of all 20 packages; registry packuments of all 21 (352 versions); CHANGELOG headings vs npm; lockfile vs manifests; internal ranges and floors; licences of 3 installed trees; GitHub Releases; publish workflow run logs (last 25 runs, 2 logs read).
- Ran: stranger installs of cad and pcb (fresh cache, ssh disabled), npm audit, Node 20.6.0 and 20.10.0 binaries against cad/flexures/fixings, tsc against published declarations, release.mjs dry-runs on a copied tree, the two release test files.
- Not covered: Windows install; first-publish.sh and trust.sh not run (they publish); publish.mjs not run (it publishes; read only); whether cad works with pcb 0.1-0.4; the CHANGELOG prose quality beyond cad's headings; manifold-3d optional-peer behaviour when absent (journey reviewers').

REPORT COMPLETE
