# verify-1 notes for gap-verify-gap-round-highs

## 1 (npm create flags lost): confirmed, high
Own probe initializer via `npm exec --package=./create-pp create-pp x --machine arm --no-install`: argv ["x","arm"], npm_config_machine="true", warnings "Unknown cli config". With `--`: argv intact. index.mjs:24 takes first bare word as folder and ignores "arm". Docs (create-rulecad README:21,:37; AGENTS.md:214,:288) show no `--`; grep for "-- --" finds none.

## 2 (manifold-3d not installed): confirmed, severity medium
manifold-3d is an optional peer of flexures and shapes, so npm does not install it; index.mjs:77 writes only cad + jscad. Copied reviewer's y workspace, removed manifold-3d, cleared .cache: `npx cad check arm/base` exit 1 "the manifold engine needs manifold-3d: npm install manifold-3d (in the workspace)" (shapes/ops.mjs:25). 10 of 28 files in arm/objects mention manifold. Message names its fix in one line, so medium rather than high.

## 3 (belt F/2): confirmed, high
guides.mjs:441 slack = T - F/2. Fixed-length loop with pulley held: two springs k/a, k/b at the clamp, dT_a = F b/(a+b) (same model as the kit's own belt.stretch line, guides.mjs:453). Ran reviewer's g1split.mjs: a=60,b=701 -> 0.921 F; F at which slack hits 9.3 N is 17.0 N vs 31.4 N the kit allows. F/2 is the classic equal-span textbook simplification, documented in frames README:1501 but without caveat. Default bench push (12.7 N) passes either way, so false pass needs F 17-31 N.
Not tracked (searched issues/PRs, issues-2026-11-22.md).

## 4 (join.drop ignores supports): partly, medium
joins.mjs:222-223 only checks other joins; frame.supports not read. Own bench copy, reviewer's propped.json: join.drop 0.337 mm vs frame.deflection 0.0276 mm in the same run (3.5 s). Substance true. But the "17x spring" write-back needs a seeded 0.06 mm reading; a real dial on a propped arm reads ~0.03, which cad measured refuses ("stiffer than solid metal"), so corruption is unlikely, the usual harm is a misleading info prompt and a confusing refusal. Medium.

## 5 (printed what-if buckling K=1): confirmed, high
frameprint.mjs:136 Pcr = pi^2 E I / L^2, evaluate() never runs the frame buckling solve. Own run of post.json: "2.13 on buckling (294.7 N against Euler's 1257 N, twice wanted)" while the aluminium whole-frame solve gives 27.2 (= 108.5/4, K=2). Fixed-free: 1257/4 = 314 N, true margin 0.53 vs 2 wanted. framecheck.mjs:50 itself says sway is left to frame.buckling. Not tracked.

## 6 (printed beam no creep sag): partly, medium
Code: couponChecks (frameprint.mjs:244) calls beamCreep with stress only; framecheck.mjs has no creep. Own run of shelf.json: sags 0.206 vs 0.417, only creep stress. Omission real. But the comparison in the evidence mixes measures: the what-if's 1.03 mm is the along-length sag (short-term 0.515 already past 0.417, a separate G4 bug), not the 0.206 load-point sag; at the load point creep gives 0.206/0.5 = 0.41, still within 0.417 for this case (flip only at 4 kg). Creep modulus 0.5 is an estimate and creep stress is checked. Medium.

Tracking searches (gh issue/pr list open, issues-2026-11-22.md): none cover 1, 3 or 5.
