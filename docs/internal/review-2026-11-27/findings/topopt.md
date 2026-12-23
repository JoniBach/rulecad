# topopt review (@rulecad/topopt 0.3.8, commit e71ed25)

Unit: packages/topopt/topopt.mjs, reference/*, test.mjs, README.md; packages/cad/lib/optimise.mjs for how cad drives it.
Status: all files in scope read in full; experiments done. Scripts are in
scratch/topopt/ (top88-indep.mjs, mma.mjs, fd.mjs, fd2.mjs, stress.mjs, hostile.mjs,
hostile2.mjs, readme1.mjs, readme3d.mjs, readme3d-b.mjs, readme-more.mjs, grey.mjs, diag.mjs, zero.mjs, det.mjs).

## Assessment

The numerical core is good, and better than most hobby topology-optimisation code. Against an independent JavaScript
port of top88.m written for this review, `optimise` reproduces the MBB beam's whole compliance history (127 steps,
218.8032) to 7e-11. The MMA port lands on Svanberg's published optimum. The centre-stress measure matches beam theory
within 0.5%. Every filter's adjoint agrees with finite differences, including the ones the tests do not check. Runs are
deterministic. The documentation is unusually honest: it says where the stress-limited and robust-mechanism methods
fall short and which machine its figures came from.

What holds it back is around that core:
- The stress-limited path ends a third grey and never says so. Its reported peak belongs to a part that is never drawn.
- The hard printability cleaner lets 54.7-degree diagonal overhangs through.
- cad's densities cache misses one solver function.
- Bad inputs (filter, weights, a zero load) still end in a misleading "stiffness is NaN" message, which the 6 Nov review
  already raised.
- The published types lose the Problem type for `discretise` and `model`, also raised on 6 Nov.
- One 2,116-line file holds six concerns, in long dense lines. The `optimise` loop has five strategies on branches of
  one `while`.

For a maker going through cad, the 2D path works well and its messages are plain. A JavaScript developer gets correct
maths, weak types and permissive input checks. An agent gets good refusals for process clashes and poor ones for
numeric slips.

## Scores (1 poor .. 5 excellent)
- correctness: 4. top88, MMA and stress are verified independently and the gradients are exact. Docked for the grey
  stress results and the diagonal overhang in `printable`.
- api_design: 3. One clear way in (discretise, optimise, outlines/surface) and consistent shapes. But there are 31
  exports, many options are silently ignored or combined, and `model`'s dc is a penalised gradient.
- robustness: 3. Process and symmetry clashes are refused by name, very well. Numeric slips (filter, weights, zero
  load, steps, grid size) fall through to misleading or raw errors.
- tests: 4. 55 tests, reference values with derivations, FD checks on every filter. Missing: negative-input cases, dv
  and RQ = 3 gradients, and greyness of stress results. The zero-area test tolerates 2%. 10 minutes to run.
- docs: 4. Thorough, sourced and candid. One stale claim (surface tipping) is still there after the last review, and
  there are no run-time figures for the 3D example.
- maintainability: 2. A 2,116-line single file (1,256 on 6 Nov), 103 lines over 160 characters, `optimise` at 161 lines
  with five strategies, dead code, and two disagreeing "solver/drawing" boundary markers that cad's cache depends on.

## Strengths (worth protecting)
- Step-for-step agreement with top88: an independent port (scratch/topopt/top88-indep.mjs, own banded Cholesky, MATLAB
  numbering) gives 127 loops; first, second, tenth and last compliance 1007.0221, 577.0129, 283.1886 and 218.8032 for
  both. The largest relative difference over all 127 steps is 7.0e-11.
- MMA is a faithful port of Svanberg's mmasub/subsolv. On his 5-variable cantilever it gives x = 6.016 5.309 4.494
  3.501 2.153 and f = 1.3400 (published: 6.016 5.309 4.494 3.502 2.153, f = 1.340).
- The adjoints are exact. scratch/topopt/fd.mjs checks the volume gradient, compliance through the overhang, bridge,
  feature, tool and symmetry filters, the robust mechanism's travel with the padded filter, and the RQ = 3 stress
  penalty. Every relative error is 1e-8 to 2e-4.
- Process clashes are refused by name with the fix: mirror against the build direction, a draft without a cast, a
  tool under a cell, a feature over three cells. The refusals' suggested sizes are themselves tested to pass.
- The README is candid. It names the paper behind each formula, shows measured tables (L-bracket, inverter, robust
  copies), and says where methods fail ("Experimental: the figures above are one machine's").
- Deterministic. Two runs give bit-identical densities, in 2D (scratch/topopt/readme1.mjs) and 3D with both the plain
  and the threads backend (scratch/topopt/det.mjs). The threads and plain backends differ by 5e-6 after 25 steps.
- The surface is closed. scratch/topopt/readme3d.mjs on the README's 3D example: 17,056 faces, 0 unmatched edges, no
  tips. After `reduce` (0.1 mm): 8,242 faces, still closed, volume unchanged (24.99 cm3).

## Findings (most severe first)

### 1. Stress-limited results "converge" a third grey, and nothing reports it [high, reproduced]
- Where: topopt.mjs:1182 (`betaMax = lightest ? 8 : 16`), 1230 (stop test), cad/lib/optimise.mjs:322.
- Evidence (scratch/topopt/grey.mjs), on the tests' 60 x 20 cantilever, 2 mm cells (test.mjs:252):
  - stress 40 MPa: converged; grey(density, passive) = 0.334
  - stress 20 MPa: converged; grey = 0.324
  - the same problem at volume 0.6 (stiffest): grey = 0.115
  - README's stress example shape at 30 MPa (readme-more.mjs): grey = 0.389
- Why: the lightest-layout path stops at projection sharpness 8. Its stop test checks only that the volume settles
  and the peak holds; greyness is not in it.
- Effect: `result.stress.peak` is the peak of a design a third of whose cells are part-solid (stiffness as rho^3,
  stress as if solid). The outline drawn at 0.5 is a different part. The README's own L-bracket shows the gap:
  26.2 MPa on its cells, 36.6 MPa as made, against a 25 MPa limit (README.md:199-202).
- cad's `made()` reports `grey` only for mill/cast/symmetry/extrude, so neither the user nor an agent ever sees a
  stress result's greyness.
- Mitigation: README.md:209-212 and AGENTS.md ("verify on finer cells") warn the reader.
- Fix: add a final sharpening phase (beta to 16 or 32, multipliers frozen), put grey < 0.1 in the stop test, report
  grey for every result, and report the peak of the 0.5-thresholded part.

### 2. `printable()` lets a 54.7-degree diagonal overhang through, against its "no more than 45 degrees" [medium, reproduced]
- Where: topopt.mjs:1986-1991; the JSDoc at 1955-1956 says "so nothing overhangs by more than 45°".
- The cause: a 3D cell is held up by any of the 9 cells under it, diagonals included. A cube held only by the one
  diagonally below touches it along an edge and steps sqrt(2) cells a layer: atan(sqrt 2) = 54.7 degrees from vertical.
- Evidence (scratch/topopt/diag.mjs): a staircase of cells (k, k, k), k = 0..5. `printable` empties 0 of 6. The
  optimiser's overhangFilter (5-cell support, Langelaar 2017) prints the same cells at 0.005.
- Effect: cad runs `printable` as its hard guarantee on every 3D result with a build direction
  (cad/lib/optimise.mjs:381), so the guarantee is looser than the optimiser it cleans up after.
- Fix: use the 5-cell face-neighbour support, as overhangFilter does.

### 3. cad's densities cache key leaves out virtualTemperature, which decides "voids: prevented" densities [medium, reproduced]
- Where: cad/lib/optimise.mjs:340; topopt.mjs:1447 vs 1586.
- cad keys cached densities on topopt's source up to `// ---------- shapes from results ----------` (line 1447).
  `virtualTemperature` (1529) is below that line, yet `model()` calls it (844). The file's own "everything above
  decides the densities" comment is at 1586, after it, so the two markers disagree.
- Repro (in packages/cad):
  `node -e "import('./lib/optimise.mjs').then(m => { const s = m.densityCode().solver; console.log(s.includes('export function virtualTemperature'), s.includes('virtualTemperature(spec.grid)')) })"`
  prints `false true`.
- Effect: change ks, p or the CG tolerance and every vented problem keeps its stale cached densities, without the
  "solver has changed" message.
- Fix: move virtualTemperature above the marker, or split solver and drawing into separate modules and key on the
  solver module.

### 4. Bad filter, weights, load, thickness or E all end in "cell 0's stiffness is NaN" [medium, reproduced; still open from the 6 Nov review]
Evidence (scratch/topopt/hostile.mjs, a 20 x 10 cantilever with one field changed each time):
- `filter` 0, -1 or NaN: "cell 0's stiffness is NaN: ... (a density, modulus or thickness is 0, negative or not a
  number)". With radius <= 0, densityFilter (268) has every weight total 0, so 0/0.
- `cases: { load: 0 }` or `{ load: -1 }`, and a force of [0, 0]: the same message.
- `thickness` missing (2D) or `E` missing: the same message.
- `stress: -5` with no volume: "the volume is ... (got undefined)".
- `cell: 1e-3`: a raw "Invalid array length". There is no ceiling on grid size.
- Silently accepted: `steps` 0 or -5 (returns the even spread unoptimised), a `cases` key naming no case (`{ lod: 2 }`),
  `bridge` without `overhang`, an unknown key (`volumee`).
- Through cad, a copy of the bench lever with `"filter": 0` or `"cases": {"down": -1}` gives the same NaN line, with no
  file named. The 6 Nov review marked this "partly fixed ... the optimiser's own door is open". It still is.

Fix: in discretise, validate each of these by name and in the problem's terms, and add negative tests.

### 5. The generated types lose the Problem type: `discretise(p: any): any`, `model(spec: any)` [medium, reproduced; still open from 6 Nov]
- Where: topopt.mjs:85-111 and 821-834.
- Cause: resultant's JSDoc and function sit between discretise's JSDoc block and `export function discretise`, and
  three `const` lines separate model's block from `model`.
- Evidence: topopt.d.mts declares `export function discretise(p: any): any;`. Because optimise's spec is
  `ReturnType<typeof discretise>`, it is `any` too. The 58-line `Problem` typedef reaches no signature.
- Fix: reattach both blocks, and add a test that fails on `any` in the exported signatures.

### 6. `model().evaluate().dc` is not the gradient of the returned compliance when a kept region meets an overhang [medium, reproduced]
- Where: topopt.mjs:918 (the JSDoc at 821-829 and README.md:138 say dc is the compliance's gradient "for other update
  methods").
- Evidence: fd.mjs, the lever with keep regions and `overhang: '+y'`: dc against finite differences of `compliance`
  is off by a worst relative error of 14.5. fd2.mjs: against compliance + 10 * c(x0) * unsupported(x), the error is
  4.9e-5. So dc is the gradient of a penalised objective that is never returned.
- Fix: document it, or return the penalty and its gradient separately.

### 7. The README promises that surfaces are "tipped back" to the overhang limit; by default they are not [medium, reproduced; stale since the 6 Nov review]
- Where: README.md:145-147 vs the JSDoc at topopt.mjs:1686-1689 and settle() at 1788.
- Evidence (readme3d-b.mjs, the README's 3D example, 40 steps), area overhanging more than:

  | Surface | 45° | 50° | 55° | 60° |
  |---|---|---|---|---|
  | default | 2.62% | 1.78% | 1.05% | 0.59% |
  | `tip: true` | 0.03% | | 0% | |

- `tip: true` also leaves 1 tip (readme3d.mjs).
- The 6 Nov review found the same claim. It noted the option "stays off by default, as the topopt README says", but
  README.md:145 still says the opposite.
- Fix: make README.md:145-147 match the JSDoc.

### 8. One 2,116-line file with six concerns; `optimise` runs five strategies in one loop [medium, read]
- Where: topopt.mjs.
- The concerns: regions/discretise (98-260, 1339-1445), filters (261-819), model (834-1007), MMA (1009-1156),
  optimise (1168-1328), checks and drawing (1449-2116).
- Size: up from 1,256 lines on 6 Nov. 103 lines are over 160 characters (the longest is 358).
- `optimise` is 161 lines. Its single while-loop branches into lightest / mechanism (worst-of-three or plain) / vent /
  OC, about 22 branch points.
- `model` is 174 lines of closures sharing mutable buffers (`made` and `phys` are overwritten by each `physical` call,
  hence comments such as "the final physical call is after evaluate's", 1322).
- Dead code: `lift` (1858) is never called.
- The comment at 1200-1201 says "the dilated copy's material is what's made least". The code minimises the as-made
  volume (1225), as the README says.
- Fix: split into regions.mjs, filters.mjs, model.mjs, mma.mjs, optimise.mjs (one function per strategy, sharing a
  step loop) and draw.mjs. cad then keys densities on the solver modules (see 3).

### 9. Zero-area triangles remain on grid faces [low, reproduced; matches the 6 Nov "under 1%"]
- zero.mjs: 78 of 17,056 faces in the README 3D example's surface have no area. All 78 are three distinct collinear
  corners on the grid's faces; none are coincident corners. 36 survive `reduce`.
- The weld JSDoc (1763-1765) claims faceless triangles are dropped. The test (test.mjs:439) accepts up to 2%.
- Fix: flip or collapse collinear slivers on a face.

### 10. Physical densities exceed 1, and `unsupported` can come out negative [low, reproduced]
- The overhang filter's smooth minimum adds 0.5 * sqrt(eps) = 0.005, so a cell can print above 1. The README 3D example
  has a maximum density of 1.0036 (readme3d-b.mjs).
- Its `result.unsupported`, documented as a share from 0 to 1, came out -0.0031 (readme3d.mjs).
- Fix: clamp the printed densities to [0, 1].

### 11. Drawing and check helpers accept malformed input silently [low, reproduced]
hostile2.mjs, mma.mjs:
- `outlines` with NaN densities, or a density array of the wrong length: [].
- `surface` on a 2D grid: 0 faces.
- `printable` with `up: 'z'`: taken as +z. With no `up`: "Cannot read properties of undefined (reading 'at')".
- `voids` without `h`: volume null.
- `refine` with factor 0 or -3: silently 1.
- `mma` with a NaN gradient: x left unchanged, no error.

Fix: one shared grid and density guard for these exports.

## References checked against
- Andreassen et al. (2011) top88.m: an independent JS port written for this review (MBB 60 x 20, volfrac 0.5, penal 3,
  rmin 1.5, ft = 2). I read reference/top88.py against top88.m; it is faithful (KE, edofMat, F(2,1) = -1, fixed dofs,
  bisection, move 0.2).
- Svanberg (1987) five-variable cantilever, published optimum 6.016 5.309 4.494 3.502 2.153, f = 1.340. The parameters
  (asyinit 0.5, asyincr 1.2, asydecr 0.7, albefa 0.1, raa0 1e-5, c = 1000, d = 1) match mmasub.
- Euler-Bernoulli bending stress 6FL/(bh^2) and Timoshenko tip deflection, for the centre von Mises stress.
- Wang, Lazarov and Sigmund (2011): the projection formula and its slope (topopt.mjs:852-855) match.
- Langelaar (2017): P = 40, eps = 1e-4, xi0 = 0.5, Q = P + ln N / ln xi0, and the smooth minimum. The 3D support is a
  5-cell cross, which is conservative on diagonals.
- Finite differences (central, h = 1e-6) for every gradient not covered by the tests.

## Tests: what they assert and what they do not
Good:
- The top88 and top3d histories are pinned to the reference port with the command that made them.
- MMA is checked against Svanberg's known optimum.
- Every filter has an FD gradient check and an adjoint-transpose check.
- Process refusals are tested by message text, and the suggested sizes are tested to pass.

Missing or weak:
- Nothing checks refusals of numeric slips (finding 4), the volume gradient dv, RQ = 3, or greyness or as-made stress
  of stress-limited results (finding 1).
- The robust-mechanism test was loosened to 10% because of machine dependence (test.mjs:745-753).
- The zero-area tolerance is 2%.
- The run takes 586 s. The slowest test, the robust mechanism, takes 171 s.

## Coverage
- Read fully: packages/topopt/topopt.mjs, test.mjs, README.md, reference/top88.py, top3d.py, inverter.mjs;
  packages/cad/lib/optimise.mjs.
- Skimmed: reference/lbracket.mjs (first 30 lines), topopt.d.mts (signatures only), CHANGELOG.md (not read),
  docs/review-2026-11.md (topopt parts).
- Not covered:
  - I did not verify top3d independently (I trusted the port and the test).
  - I did not re-run the L-bracket or robust-mechanism README tables (each takes minutes to a quarter of an hour).
  - I did not run the browser or worker docs demo.
  - I did not run `cad optimise` on 3D problems, nor the islands and refine pipeline in cad.
  - I did not run the tiny-cell memory case (on purpose: it would try 2 million or more cells).
- Experiments: about 20 scripts and commands.

REPORT COMPLETE
