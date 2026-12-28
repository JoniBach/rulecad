# Performance review of rulecad: how the kit runs, measured

Unit: performance (cross-cutting). Commit e71ed25. All measurement work finished; see Coverage at the end. (The
working draft with the raw notes is at /tmp/rulecad-review/scratch/performance/report-draft.md.)

## How the numbers were taken

- Machine: 8 cores, 8 GB, Node 24.21, shared with other reviewers. Load average was 10-12 for the first half hour
  (start-up and first check runs) and 4.7-7 later. Each timing says which; fastest-of-N is the trustworthy figure,
  and where two are given they are "fastest / median". Peak memory is `/usr/bin/time -l` maximum RSS.
- Scripts are in `scratch/performance/` (inside the repo so they resolve the
  workspace packages): `trace.mjs` (module load hook), `imp.mjs` (import cost), `profsum.mjs` (summarises a
  `--cpu-prof` profile by package and function), `mesh.mjs` (closed heightfield block, about 4N² triangles),
  `pc.mjs`, `seams.mjs`, `voxel.mjs`, `cube.mjs` (printcheck), `fea.mjs` (cantilever solve), `topo.mjs` (topopt
  steps), `link.mjs` (model-link and fit), `nest.mjs` (fit overlap), `gf.mjs` (gears and frame solver), `key.mjs`
  (cache key collision), `run.sh` (time and RSS). Workspaces: `bench/` (copy of examples/bench), `tray/`
  (create-rulecad template, `--no-install`), `leg/` (template `--machine leg`).

## Assessment

The computational core is in better shape than its surroundings. The finite-element solver is fast and correct where
it is used as designed: a 200 x 100 plane-stress grid solves in 0.39 s with multigrid, a 40 x 20 x 20 solid in 1.1 s,
and a 50 x 25 cantilever's tip matches Timoshenko beam theory to three figures. topopt spends two thirds of its time
in the solver's smoother, which is where it should be. fit's gap search, model-link's encoding and the frame solver
scale linearly and are quick. The content-keyed build cache turns most warm checks into one to five seconds.

What a user feels is elsewhere. Every command pays 0.6-1 s of start-up because the CLI imports the whole kit, JSCAD
and 268 rule files eagerly, even for `--version`. The print check re-slices every part on every check, uncached, and
dominates warm checks of simple parts; a plain 200 mm box takes 31 s. Three algorithms are quadratic or worse on
inputs users will meet: fit's overlap test for nested parts (a warm arm assembly check is 38 s, 71% of it there),
printcheck's closed-edge test on meshes with open edges or T-junctions (177 s for a 40k-triangle mesh with holes, run
on the viewer page's own thread for a dropped STL), and multigrid on a grid with an odd side (150 times slower; cad's
own 3D checks size grids that way). The cache stores each mesh three times as JSON text and is bounded by count, so
the owner's bench cache is 4.9 GB. The machine templates take minutes and over 1.5 GB for their first check. One
cache key (printed clips' FE) can hand back a stale stress for a changed clip.

Most fixes are local, and the ranked list at the end is short.

## Strengths

- The FE core is well engineered: block-sparse assembly, Galerkin multigrid, a banded direct solver, typed arrays.
  2D 200 x 100 in 0.39 s (mg); 3D 64 x 32 x 32 (212k unknowns) in 4.2 s, 434 MB. A 50 x 25 cantilever's tip is
  0.497 mm against 0.416 (bending) + 0.081 (shear) = 0.497 mm by Timoshenko.
- topopt rounds its grids up to multiples of 2/4/8 (topopt.mjs:88, 134) so multigrid stays fast, and its time goes
  to the solver (68% in fea.mjs:191 and :154). 2D 126 x 40: 7.2 steps/s, converged in 200 steps, 27.6 s, 121 MB.
- fit's `closest` is a proper spatial-grid nearest search: 302k + 302k triangles in 4.7 s, 605 MB, linear.
- model-link quantises and shares corners: 101k triangles encode in 0.27 s, decode in 0.12 s, to a 718k-character
  token (the JSON is 2.4 MB); 302k triangles give 1.97 M characters.
- The small packages import in 4-15 ms each (variables, printcheck, fit, model-link, fea, topopt, robots): a
  JavaScript developer who wants one library gets it cheaply.
- The build cache works: warm checks of gears/sampler-gear 1.45 s (cold 3.4 s), mechanisms/latch 1.22 s (cold 85 s),
  flexures/spring 0.86 s.
- The 6 November review's printcheck fix holds: a 12-triangle cube checks in 0.18 / 0.42 / 1.79 s at 20 / 40 / 80 mm
  (reported fixed as 0.1 / 0.3 / 2.3 s).
- The frame solver is quick: 902 elements statics 135 ms; 3,608 elements modes 5.7 s, buckling 13 s.

## Findings, most severe first

### F1. High: fit's overlap test is worse than quadratic for a part inside another's box without touching it (52 s for one 6.7k/13k-triangle pair; 71% of a 38 s warm arm check)
Reproduced. packages/fit/fit.mjs:189-193 `within(P, T)` calls `inside(v, T)` for every corner of P inside T's box,
and `inside` (203-208) re-triangulates all of T with `tris(faces)` (line 37, an allocating flatMap) on each call.
When no corner is inside (parts apart, the usual case) every corner is tested: corners(P) x triangles(T), plus that
much garbage. It runs from `closestAt` (line 136) for every pair whose boxes meet: a pin in a housing, a gear in its
case, a board in its box. `node nest.mjs N` (flat pin in a hollow housing, gap beyond reach): 480 + 960 triangles
0.40 s; 1,760 + 3,520 3.7 s; 6,720 + 13,440 52.4 s. `node --cpu-prof .../cad.mjs check arm/arm` in bench, warm:
36.8 s, fit 26.1 s, `inside` 8.7 s self, `tris` and its callback 14.3 s, GC 4.2 s. arm/arm cold 157 s, 1.9 GB; warm
37.8 s, 1.5 GB.
Fix: `crossing` has already shown the surfaces do not cross, so one corner of P decides whether P is wholly inside T.
Test one corner, with T triangulated once (or through the grid built for `crossing`): O(|T|).

### F2. High: printcheck's closed-edge test is quadratic on meshes with open edges or T-junctions, and the viewer runs it on the page's thread for a dropped STL
Reproduced. packages/printcheck/printcheck.mjs:352-364 (`seams`): for each edge without a reverse twin it filters all
segments (`segs.filter` line 356, `segs.some` line 360, each calling `d()`), and `hairline()` (line 349) scans every
triangle with `pointToTriangle`. Clean closed meshes are cheap (10k triangles 0.34 s). `node seams.mjs N k`
(heightfield block, every k-th triangle removed): 10,296 triangles / 312 gaps 14.8 s; 9,880 / 1,560 gaps 55.8 s;
40,392 / 1,224 gaps 176.7 s. `node voxel.mjs N noslice` (terraced columns: closed, with T-junctions as cell-built
shapes have): 3,378 triangles 2.35 s; 13,784 (846 T-junction edges) 28.3 s, of which `d` (line 342) 10.6 s, `key`
5.9 s, `on` 2.1 s. packages/viewer/site/view.mjs:1056 runs `check(tris, PRINTER, { slice: false })` (seams included)
on the main thread before handing the slicing to a worker (check.mjs:10), so a downloaded STL with a few hundred open
edges freezes the tab for minutes. The bench's own parts had none (sampler-gear, snap-pot, spring: 0 gaps, 0
T-junctions), so cad users meet this mostly with imported or cell-built meshes.
Fix: index segments by their line or by quantised endpoints so each open edge looks only at its collinear
neighbours, put triangles on a grid for the hairline test, and run the whole check in the worker.

### F3. High: the sliced-layer island test dominates every print check, costs height times footprint, and is never cached (31 s for a plain 200 mm box)
Reproduced. `node cube.mjs 200`: a 12-triangle 200 mm cube takes 31.1 s (80 mm 1.8 s). Each layer is filled on up to
1000 x 1000 pixels (printcheck.mjs:397), allocated afresh (line 451) and compared pixel by pixel with the one below
(459-460) even when the layers are identical; changed layers are swept 3-5 times. Heightfield 100 x 100 x 11 mm
(`pc.mjs`): islands() 6.6 s at 10k triangles, 9.1 s at 101k, 10.8 s at 302k; full check 7.9 s at 10k. Profile of a
warm `cad check home/soap-tray` (template, load 11): 4.1 s, printcheck 2.15 s (islands 951 ms, sweep 661 ms, label
157 ms). Quiet machine: the same warm check 1.30-1.41 s, of which about 0.6 s is start-up (F5). `printChecks`
(cad/bin/cad.mjs:1032-1035) recomputes every time; the build cache (lib/design.mjs:229) holds geometry only, though
its key already identifies the mesh.
Fix: cache print findings under the build hash plus the printer's values; skip a layer whose cut segments equal the
last one's before rasterising; reuse the raster buffers.

### F4. High: the printed-clip FE cache is keyed on the triangle count and the first triangle, so a changed clip can get the old clip's stress and margin
Read; key collision reproduced. packages/cad/lib/loads.mjs:85 `clipStress`: key = sha256 of [tris.length, tris[0],
force, modulus, cell] in `.cache/clip/`; Poisson's ratio, the rest of the mesh and the code are not in it.
`node key.mjs`: a JSCAD clip (base 10 x 4 x 2 plus a 2 x 4 x h tip) has 20 triangles and the same first triangle
[[-5,-2,0],[-5,-2,2],[-5,2,2]] for h = 6 and h = 9, so the taller clip's `joint.moment` stress and margin (line 113)
would come from the shorter clip's FE without warning. `linkFE` (line 133) keys on the first four triangles, the
same pattern. Not run end to end through an assembly. Fix: key on the part's build hash (`p.hash`) or a hash of all
its triangles, plus nu and a code salt.

### F5. Medium: every cad command, even `--version`, takes 0.6-1 s and loads 836 modules
Reproduced. Quiet machine (load 4.7): `--version` 0.67-0.70 s (5 runs), `--help` 0.66-0.67 s, `list` 0.66 s, against
`node -e 0` 0.08-0.10 s; loaded: `--version` 1.02 / 1.37 s, `list` 1.16 / 1.93 s; 110 MB RSS. `TRACE_OUT=… node
--import trace.mjs cad.mjs --version`: 836 modules, among them 407 @jscad/modeling files, 268 rule JSON files, 31
flexures, 27 frames and 12 fixings modules, topopt, gears, robots, motors. Profile (loaded): 1.9 s, all module
compilation, file reads and an 80 ms SHA-256. Causes: bin/cad.mjs:6-28 imports 23 lib modules statically;
lib/design.mjs:140 and :144 read and hash every .mjs of seven helper packages (3.5 MB) at load;
packages/frames/catalogue.mjs has 245 static JSON imports. Import cost (ms): lib/workspace 12, lib/rules 16,
lib/design 462-468, lib/assembly 515-522, lib/links 527-529. Packages (fastest/median ms, RSS MB): gears 209/225
(51), shapes 192/192 (52), fixings 264/275 (57), motors 287/400 (57), flexures 382/419 (62), frames 634/780 (67), pcb
468/534 (104). An agent driving `cad` many times a task pays this each call.
Fix: dispatch on the command first and `await import()` each command's modules (the file already does this for about
30); compute the source hashes on the first build; let frames load profile sets on first use.

### F6. Medium: a 3D solve on a grid whose sides cannot be halved is 150 times slower, and cad's own 3D checks size grids that way
Reproduced (`node fea.mjs nx ny nz mg`): 40 x 20 x 20 (54k unknowns) 1.09 s, 162 MB; 41 x 21 x 21 (61k) 163.8 s,
854 MB, with the warning "multigrid stopped at 41 x 21 x 21 cells ... solved directly". fea.mjs:432 stops coarsening
at any odd side and factors the coarsest grid by banded Cholesky. topopt pads its grids, but lib/loads.mjs:87 and
:137 (printed clips, arm links) and lib/motors.mjs:344 (motor mounts) use `Math.ceil(extent / cell)`, and the
warning is not passed on to the cad user. Fix: pad these grids with empty cells to a multiple of 8, as discretise
does, or pad inside `solve` for mg.

### F7. Medium: the build cache stores each mesh three times as full-precision JSON and is pruned by count, not size; the owner's bench cache is 4.9 GB
Reproduced (read-only look at the owner's checkout's examples/bench/.cache): 4.9 GB, builds/ 4.7 GB in 550 files
(median 1.5 MB, largest 149 MB), oldest 27 Oct. The largest holds one 286,808-triangle part as `polygons` (50.0 MB),
`triangles` (50.0 MB) and `solid` (49.4 MB). A 32,034-triangle build is 29.7 MB (about 930 bytes a triangle); reading
it back costs 89 ms + 472 ms JSON.parse, 157 MB heap. lib/design.mjs:285 writes polygons and triangles beside the
solid's faces; :291-295 keeps the newest 800 files, checked on a 5% roll (:293): at 9 MB a build, 7 GB, on a machine
with 13 GB free. Only builds/ and stages/ are pruned; clip, link, mount, fitting, analysis, densities, optimise,
routes, order and gears grow without limit. Fix: store one copy (rebuild polygons and triangles from the solid),
quantised as model-link's fromTriangles does; prune by total bytes over all cache folders.

### F8. Medium: the machine templates' first check takes minutes and more than 1.5 GB; the leg template's test alone runs 18.6 minutes
Reproduced in part. `node create-rulecad/index.mjs leg --no-install --machine leg`, then `cad check leg/stand` cold:
still running after 2.5 min at 1.5-1.7 GB, stopped there to stay within budget. Test log
(packages_create-rulecad_test.mjs.log): "--machine leg: the stand checks" 1,114.8 s, "--machine frame" 385.2 s,
"--machine arm" 228.5 s; the file took 1,746 s, the longest of the suite. The bench arm assembly behaves the same
(cold 157 s, 1.9 GB; F1 is most of its warm time); the leg run was not profiled. A maker's first `cad check` after
`npm create rulecad --machine leg` is minutes of silence on an 8 GB laptop. Fix: F1 first; then progress per item
and a line saying the first check takes minutes and later ones are cached.

### F9. Medium: the threads backend is no faster than one thread here up to 64 x 32 x 32 cells, needs 40-50% more iterations and far more memory, and cad uses it unconditionally
Reproduced, load 6-9 (noisy). mg solve js vs threads: 10 x 5 x 5 0.05 vs 1.33 s; 20 x 10 x 10 0.21 vs 1.50 s (8 vs
12 iterations); 40 x 20 x 20 1.09 vs 2.17 s (9 vs 13); 64 x 32 x 32 4.18 vs 4.20 s (10 vs 14), 434 vs 485 MB. topopt
3D README bracket (16 x 16 x 40): 0.7 vs 1.0 steps/s, but 149 vs 730 MB. Worker start-up is about 1.2 s; threads.mjs
has no `smooth`, so multigrid falls back to a weaker smoother. cad uses threadsBackend for every 3D analysis and
motor mount (lib/optimise.mjs:513, lib/motors.mjs:370). bench `showcase/twist` cold check (a 20 x 20 x 40
optimisation) did not finish in 170 s and peaked at 1.8-2.6 GB. Fix: threads only above a size measured on a quiet
machine, the Gauss-Seidel smoother in the threads backend, and a cap on the workers' kept copies.

### F10. Low: the 3D topopt README example runs at 0.7 steps a second and its run time is not stated
Reproduced (`node topo.mjs 3d js 20`). The README's 3D bracket (16 x 16 x 40, 10k cells) takes 1.5 s a step (first
1.8 s), so a 100-200-step run is 2-5 minutes; the earlier review asked for run times to be stated, and the README
still gives none. Fix: state the expected time beside each example.

### F11. Low: gears come out as heavy meshes (a 30-tooth helical gear has 36,000 polygons)
Reproduced (`node gf.mjs`): spur m1 z20 w6 7,196 polygons; z60 21,596; helical z30 w8 35,996; internal z60 22,176.
Generation is quick (60-100 ms), but every later step (slicing, fit, booleans, the cache's three copies) scales with
it. A tolerance on the flank sampling would cut it.

## Ranked improvements a user would feel most

1. fit's overlap `within` (F1): one corner, one triangulation. Assembly checks drop from tens of seconds to a few; the
   machine templates become usable. A few lines.
2. Cache print findings under the build hash and printer, and stop rasterising identical layers (F3). Warm checks of
   simple parts become start-up time only.
3. Lazy-load per command and hash helper sources lazily (F5): every command 0.6 s faster, `--version` instant.
4. Index segments in `seams` and move the viewer's quick check off the page thread (F2).
5. Shrink and bound the cache (F7): one quantised copy, pruned by bytes.
6. Pad cad's 3D FE grids to multiples of 8 (F6), fix the clip and link cache keys (F4), gate the threads backend by
   size (F9).

## Limits users hit first

- Large plain parts on a big bed: about 30 s of print check for a 200 mm box (F3).
- Assemblies with nested parts: tens of seconds to minutes a check (F1).
- Dropped or imported STLs with holes: minutes with the page frozen (F2).
- Memory: arm assembly check 1.5-1.9 GB, leg template over 1.7 GB, twist optimisation 1.8-2.6 GB: an 8 GB laptop with
  a browser open will swap.
- Model links near 300k triangles reach Chrome's 2 MB URL limit (1.97 M characters); short links cover this.

## Other measurements

- cad check (bench, loaded, fastest): gears/sampler-gear cold 3.39 s / warm 1.45 s (185 MB); flexures/spring 1.59 /
  0.86 s; enclosures/snap-pot 5.6 / 4.6 s (277 MB); mechanisms/latch 85.3 s (765 MB) / 1.22 s; fittings/kit-2020
  9.3 / 8.3 s (531 MB); arm/arm 157 / 37.8 s (1.9 / 1.5 GB). Template soap tray: cold 3.5-5.5 s loaded; warm
  1.30-1.41 s quiet. cad export soap tray: cold 1.42 s, warm 0.72-0.73 s (3 runs each), 113 MB.
- Cache on disk in my scratch bench: 54 MB after about 15 builds (largest 12.7 MB).
- fea 2D direct vs mg: 50 x 25 0.03 / 0.05 s; 100 x 50 0.17 / 0.14 s; 200 x 100 2.0 / 0.39 s. 3D: direct 20 x 10 x 10
  1.35 s; CG 40 x 20 x 20 2.33 s (278 iterations).
- printcheck unsliced: 10k 0.64 s, 101k 4.5 s (363 MB), 302k 9.0 s (625 MB peak).
- Test suite (/tmp/rulecad-review/tests/summary.tsv, 26 Nov, sequential, loaded): create-rulecad 1,746 s; topopt
  586 s (robust mechanism 171 s, voids 100 s, milled cantilever 88 s); frames 239 s; pcb 219 s (shaped board 75 s);
  fixings 53 s; fea 53 s; gears 41 s; shapes 14 s; the rest 10 s or less; 3,001 s for the files that ran (cad
  unfinished after 70 min, flexures not run). Recent GitHub `test` runs: 70-84 min from creation to completion,
  queueing included.

## References checked against

- Timoshenko cantilever: δ = PL³/(3EI) + PL/(kGA), k = 5/6, G = E/(2(1+ν)); P = 26 N, L = 50, h = 25, t = 1, E = 2000,
  ν = 0.3: 0.416 + 0.081 = 0.497 mm; solver 0.49727 mm (direct and mg agree).
- Chrome's URL limit, 2 MB (2,097,152 characters), for model-link sizes.

## Coverage

- Read fully: packages/printcheck/printcheck.mjs; packages/fit/fit.mjs; model-link.mjs 26-155; fea/fea.mjs 1-330;
  fea/threads.mjs 1-40; cad/lib/design.mjs 120-308; cad/lib/loads.mjs 75-145; cad/bin/cad.mjs imports and
  1025-1035; viewer/site/check.mjs.
- Skimmed: cad/lib/optimise.mjs (cache keys, analyse calls); cad/lib/motors.mjs 335-370; cad/lib/assembly.mjs
  925-950; topopt exports and README; fea README frame section; gears/core.mjs 365-400; viewer/site/view.mjs drop
  handler; docs/review-2026-11.md performance items.
- Not covered: pcb's autorouter; flexures lamina stage times (measured by the earlier review); robots and smooth
  throughput; the viewer's frame rate in a browser; Windows; a profile of the leg template check (stopped at 2.5 min
  for memory) and of the twist optimisation inside cad (did not finish in 170 s); cold export of heavy objects.
- Experiments: about 45 commands and scripts.

REPORT COMPLETE
