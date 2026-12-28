# Review of @rulecad/fea (unit: fea)

Progress: all files in scope finished; report complete.

## Findings
(added as established)

### F1 (high, reproduced) Cell-centre von Mises under-reports peak bending stress by about 1/n with n cells through the depth, and the package says nothing about it
- Where: packages/fea/fea.mjs:626-637 (`stress`), README.md:21 ("each cell's von Mises stress (MPa)"), README "How fine a grid" table (stiffness only).
- Repro: scratch/fea/conv2d.mjs. 2D cantilever 100 x 10 mm, E 2000, nu 0.3, t 5, P 10 N at the tip; max cell stress over the mid-span column against M c / I, and the peak anywhere against P L c / I:

| cells through depth | tip vs Timoshenko | mid-span stress / (M c/I) | peak stress / (P L c/I) |
|---|---|---|---|
| 1 | -32.6% | 0.064 | 0.029 |
| 2 | -11.2% | 0.45 | 0.42 |
| 4 | -3.2% | 0.73 | 0.70 |
| 8 | -1.0% | 0.87 | 0.84 |
| 10 | -0.7% | 0.90 | 0.88 |
| 20 | -0.3% | 0.95 | 1.01 (root singularity) |

- The stiffness table in the README is confirmed (32%, 11%, 3%, under 1%). Stress converges much more slowly and from the unsafe side: at the README's own minimum of four cells through a bending member the reported peak is 27-30% low.
- Downstream: packages/cad/lib/motors.mjs:385 knows this and multiplies by k/(k-1); packages/cad/lib/loads.mjs:96 (printed clip check, pass/warn/fail against strength at line 123) and packages/gears/tooth.mjs:66 take the raw cell value. So a clip check can pass at margin 1.3 when the surface stress is at the strength.
- Fix: document the bias next to the stiffness table; offer a surface/nodal stress (extrapolate the 2x2 Gauss-point stresses to the corners, or the superconvergent patch recovery) or at least a `stress: { at: 'centre' | 'corners' }` option, and move motors.mjs's correction into fea so every consumer gets it.

### F2 (medium, reproduced) The threads backend has no Gauss-Seidel smoother, so multigrid with threads falls back to damped Jacobi: more iterations, and slower than plain JS on mid-size grids
- Where: packages/fea/threads.mjs:56-81 (operator returns only multiply and diagonal); fea.mjs:466 (`l.op.smooth ? ... : Jacobi`).
- Repro: scratch/fea/conv3d.mjs. 3D cantilever 64 x 16 x 16 (16,384 cubes), mg, tol 1e-8: jsBackend 9 iterations in 1.08 s; threadsBackend (7 threads) 13 iterations in 1.99 s; plain cg 330 iterations, 2.8 s. (A 98k-cell comparison was stopped at 200 s to respect the review's limits.)
- The README's claim (an optimisation step "about a third of the time" with threads) may hold on 134k-unknown grids, but nothing says the threads backend changes the smoother, and nothing tests its iteration count. cad optimise and motors pass threadsBackend for every solve.
- Fix: give the threads backend a smoother (a red-black or multicolour Gauss-Seidel splits cleanly over workers), or let it delegate `smooth` to the JS implementation on the shared arrays; add a test that the iteration counts match.

### F3 (medium, reproduced) `solve` with a NaN or loose `tol` returns all-zero displacements after 0 iterations, silently
- Where: fea.mjs:396-399. `limit = tol * |f|`; `while (|r| > NaN)` is false, so the loop never runs and x = 0 comes back.
- Repro: scratch/fea/misc2d.mjs: `solve(g, {..., method: 'cg', tol: NaN})` gives `{ iterations: 0, tip: 0 }`; `tol: 1` gives the same. `maxIter: 3` by contrast is refused by name.
- Impact: a typo or an option read from a config file gives a part that does not move, i.e. infinitely stiff and zero stress. solve() is public (topopt and flexures call it).
- Fix: refuse a tol that is not a finite number in (0, 0.1], and a maxIter that is not a whole number from 1, as the rest of solve's input is.

### F4 (medium, reproduced) A loaded piece that is not joined to the held part gives a deflection of thousands of kilometres with no error when it is under half the part
- Where: fea.mjs:660-668: unheld is only thrown when more than half the solid nodes are adrift.
- Repro: scratch/fea/island.mjs. 30 x 4 bar held at x = 0, two empty columns at x = 16-17, 100 N at the free end: `deflection.most` = 3.07e9 mm (direct and cg alike), no warning; with no gap it is 83 mm. Peak solid stress is right (equilibrium carries the load through the void cells).
- Impact: an agent or maker sees an absurd number, or (worse) a cad check that compares compliance relative to another design draws a wrong conclusion. The comment says this is "the caller's business", but the result has no flag.
- Fix: return a `loose` / `adrift` share in the result (the count is already computed), and throw `fea.unheld` whenever a loaded node is adrift.

### F5 (low, reproduced) grid() accepts a cell size of 0, negative or NaN, and the error that follows names the wrong cause
- Where: fea.mjs:32-34 checks the counts only.
- Repro: `grid({nx:4, ny:2, h:0})` and `h:-1`, `h:NaN` are accepted. analyse on a 2D grid with h = 0 then says "the part is not held still"; a 3D grid with h = -1 says "cell 0's stiffness is -2000: ... a density, modulus or thickness is 0, negative". Also `penal: -3` is accepted (half-dense cells become 8 times stiffer than solid), and a `loads` that is not a list says "load 1 has undefined values".
- Fix: refuse h that is not a finite number above 0, and penal below 1 (or below 0), by name.

### F6 (high, reproduced) sizing's stress limit passes any section when the choices have no `strength` or no `cy`/`cz`: a 5 mm bar at 96,000 MPa comes back ok
- Where: frame.mjs:937 (`if (!r.stress || !st) return;`): a member with no stress figure or no strength is skipped, and no check is recorded.
- Repro: scratch/fea/frame2.mjs. A 1 m cantilever with 2 kN at its tip, choices square bars 5/10/20/40 mm, `limits: { stress: { margin: 2 } }`:
  - with strength 200 MPa and cy/cz: ok false, nearest bar 40 at 187.5 MPa (correct: nothing in the list meets it);
  - same bars with no `strength`: `ok: true`, choice "bar 5", `checks: []`;
  - with strength but no cy/cz: `ok: true`, choice "bar 5", `checks: []`. The real stress in bar 5 is 96,000 MPa.
- Impact: a user who asked for a stress limit and forgot one field (a section from a catalogue with no cy, a material from a rule set with no strength) gets the lightest section, reported as meeting the limits. This is the definition of a check that passes what it should fail.
- Fix: when `limits.stress` is given, refuse (fea.frame.section / fea.frame.material, by name) any grouped member's choice that has no strength or no section modulus; at the least, add a `warn` and set ok false.

### F7 (medium, reproduced) frame() ignores unknown model keys and options: `load:` for `loads:` gives a frame that does not move
- Where: frame.mjs:335-411 (read), 547 (statics), 473 (frame options). Contrast sizing (frame.mjs:817) and layout (layout.mjs:285-286), which refuse unknown keys by name.
- Repro: scratch/fea/frame2.mjs and frame1.mjs: `statics({ ..., load: [{ node: 'b', force: [0,0,-1000] }] })` gives `{ most: 0, node: 'a' }`; `frame(model).statics({ load: [...] })` silently uses the model's own loads; `frame(model, { sheer: false })` is accepted.
- Impact: the agent and the newcomer both meet this; a zero answer looks like a stiff frame.
- Fix: one key list per object (model, options, statics/buckling/modes options), refused as `fea.frame.input` the way sizing and layout already do.

### F8 (medium, reproduced) The layout grid cap (20,000 nodes) is far beyond what the all-pairs ground structure can hold
- Where: layout.mjs:72 (cap), 98-124 (groundStructure keeps every pair that passes through no third node).
- Repro: scratch/fea/gs.mjs: 441 nodes 59k candidates 0.2 s 70 MB; 1,681 nodes 859k candidates 2.3 s 187 MB; 3,721 nodes 4.2M candidates 10.7 s 582 MB. The count grows as n^2, so 20,000 nodes would be about 120M candidate objects (well over 10 GB) before the programme starts. A 3D grid problem of 216 nodes took 7.4 s; a 2D grid of 289 nodes 13.8 s (loaded machine).
- Impact: an agent that picks a finer pitch gets an out-of-memory crash, not the refusal the cap promises. The README's "a few thousand rows is the practical most" is about the programme, not the candidate list.
- Fix: set the cap from the candidate count (refuse above, say, 2M candidates with a message naming pitch and reach), or generate candidates lazily per node for the pricing step (Gilbert and Tyas do not store them all).

### F9 (medium, read and reproduced) The grid solver's tests are thin and one passes by cancellation; the frame and layout tests are strong
- test.mjs:15-23: the 2D cantilever is compared with Euler-Bernoulli (F L^3 / 3 E I). At 10 cells through the depth the elements are 0.7% too stiff and shear adds 0.8%, so the tip is +0.08% of the reference (scratch/fea/conv2d.mjs): the test cannot see a shear error. Compare with Timoshenko instead.
- No test of bending stress (F1 would have been caught), none of 3D stress, none of vonMises/centreStress directly (checked here: von Mises equals sqrt(3 J2), its gradient agrees with central differences to 3e-9, centreStress agrees with stress()).
- test.mjs:93 asserts `b.converged !== false`; solve never returns `converged`, so that half is vacuous.
- No test of tol/maxIter validation (F3), of the threads backend's iteration count (F2), or of a loose piece (F4).
- By contrast frame-cases.mjs (690 lines) derives every expected number in a comment (Roark, slope-deflection, Euler, Engesser, Blevins) and layout-cases.mjs checks Michell's wheel and agreement with HiGHS. Keep those as the model.

### F10 (medium, read) sizing is one 275-line function and frame.mjs has 135 lines over 160 characters (longest 503)
- Where: frame.mjs:813-1087; layout.mjs 48 long lines (355); fea.mjs 28 (386). The von Mises formula is written twice (fea.mjs:608-609 and 633-634). `pattern` and `assemble` are exported (typed `any` in fea.d.mts:16-17) though the README does not mention them; the published `jsBackend` type omits `smooth`, so a third-party backend written to the documented interface silently loses the Gauss-Seidel smoother too (F2).
- Impact: hard to review, diff and extend (the planned front end and more libraries will call into sizing). The comments are good and plentiful; the density is the problem.
- Fix: split sizing into read-request, evaluate-design, search-every, search-steps and explain; wrap at 120; call vonMises from stress().

### F11 (low, read) The threads pool waits for ever if a worker dies, and a bad FEA_THREADS fails the import
- threads.mjs:37 and 43 loop on `Atomics.wait(..., 50)` until every worker reports; a worker that exits (out of memory, an exception) leaves the main thread spinning with no error. threads.mjs:13 throws at import time for an invalid FEA_THREADS, which takes down cad optimise rather than falling back.
- Fix: listen for 'error'/'exit' on each worker and fail the product with a named error; on a bad FEA_THREADS, warn and use the default.

### F12 (low, reproduced) Small documentation and type gaps
- fea.d.mts:72-91: `analyse`'s return type lacks `thin`, which the README shows (README.md:23).
- README "How fine a grid" says it was measured in 2D and 3D; in 3D (scratch/fea/conv3d.mjs, 80 x 8 x 8 cantilever) it is 36%, 13%, 4.3% and 1.7% too stiff at 1, 2, 4 and 8 cells, a little worse than the table (partly the clamped root face).
- The maxIter error (fea.mjs:409) always blames supports ("barely held, or a piece of it loose"), also when the tolerance is simply too tight (scratch/fea/mg3.mjs: tol 1e-14, maxIter 5).
- A 3D load on a layout whose nodes all lie at z = 0 is refused as `unstable` rather than as a load out of plane.

## What was verified against independent references (all held)
1. 2D Q4 cantilever stiffness against Timoshenko with kappa 5/6 (Timoshenko and Gere; Cook et al.): README table confirmed (conv2d.mjs).
2. Shear patch test, uniform tau on a 6 x 6 patch: von Mises 17.320508 everywhere, exact (misc2d.mjs).
3. von Mises against sqrt(3 J2), gradient against central differences (vm.mjs).
4. Multigrid against direct solves with 1000:1 contrast, rollers and a symmetry face in 3D: compliance agrees to 2e-7 (mg3.mjs).
5. Frame cantilever tip P L^3 / 3 E I: exact to 1e-16; self-weight cantilever w L^4 / 8 E I and reaction w L: exact (frame1.mjs, Roark table 8.1).
6. Portal frame on pinned feet, side load: sway P h^2 (2h/Ic + L/Ib) / 12E and corner moment P h / 2 (standard pinned-base portal result): 2.857143 against 2.857143 mm, 1.5e7 N mm both (frame1.mjs).
7. Euler pinned-pinned column with 1, 2, 4, 8 elements: 21.6%, 0.75%, 0.051%, 0.003% above pi^2 E I / L^2, matching the README's 22%, 0.8%, 0.05% (frame1.mjs).
8. Cantilever first frequency, 8 elements: 91.31 Hz against Blevins 1.8751^2 sqrt(EI / m L^4) / 2 pi = 91.53 Hz (0.23%, rotary inertia included) (frame1.mjs).
9. Layout: README two-bar 8333.33 mm3; supports at (0, +-L), load at (L, 0) on a 10 mm grid gives 2000.0000 = 2 P L / sigma, the two 45-degree bars (Hemp); the L = 2h cantilever on a 12.5 mm grid gives 4868.8, below the two-bar 5000 as a Michell layout should (lay1.mjs).

## Strengths
- The frame solver is textbook-correct in every case tried, and its tests derive each expected number from a named source.
- Refusals are by name with codes nearly everywhere in frame and layout (NaN forces, a support typo, unknown nodes, a pinned-pinned beam's spin, buckling with nothing in compression, subdivide 2.5).
- The 2D/3D element, block-assembled operator and Galerkin multigrid are compact and right; mg took 9 iterations against cg's 330 on 16k cubes.
- The layout optimiser's member adding with a dual-strain proof (`strain`) is a real, checkable optimality certificate.
- Loose-but-harmless mechanisms (loose: 'hold') are handled with care: modes of 0 Hz, tipping factors of 0, refusals when loads drive them.
- No dependencies; fea.mjs, frame.mjs and layout.mjs use no Node APIs (browser claim holds by reading; threads is stated Node-only).

## Scores
correctness 4, api_design 3, robustness 3, tests 3, docs 4, maintainability 2.

## Coverage
- Read fully: fea.mjs, frame.mjs, layout.mjs, threads.mjs, backend-suite.mjs, test.mjs, README.md, fea.d.mts (analyse part).
- Skimmed: frame-cases.mjs (test names, first 110 lines, 320-370), layout-cases.mjs (first 70 lines), CHANGELOG.md.
- Not covered: running the browser test; threads on a 100k+ cell grid (stopped at 200 s); sizing's step search quality; layoutJoints output against cad optimise; buckling with releases and springs beyond the shipped tests; Node 20 behaviour.
- Scripts: scratch/fea/{conv2d,conv3d,misc2d,island,mg3,vm,frame1,frame2,lay1,gs,thr}.mjs.

REPORT COMPLETE
