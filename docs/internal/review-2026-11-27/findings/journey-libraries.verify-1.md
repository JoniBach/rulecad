# Verify: journey-libraries (checker 1)

## journey-libraries-1 (fit flush overlap) - confirmed, high

- Own repro: scratch/verify-journey-libraries-1/t.mjs (repo fit, e71ed25). 10 mm cubes overlapping 2 mm with flush y/z
  faces: JSCAD vol 200, closestAt {gap:0} no overlap flag, overlapAt null. Coincident cube (1000) and flush-ended bar
  (40): null. Same shift with 0.001 mm offset in y,z: overlap true. General offset: true.
- Code: packages/fit/fit.mjs:196-200,214-224. `through` rejects edges parallel to a face (det ~ 0) and hits within 1e-6
  of a triangle edge or segment end; `within` needs corners strictly inside the bounds box. Flush geometry has neither.
- README packages/fit/README.md:16-17 promises overlap: true for solids that run into each other. Tests
  (packages/fit/test.mjs:37-45) cover only crossing and touching, no flush-overlap case.
- Reach is wider than the finding says: packages/cad/lib/assembly.mjs:764-772 `overlap()` returns 0 when JSCAD is used
  (no manifold-3d, or a Manifold fallback) and overlapAt is null. scratch c.mjs: cad overlap(A, A shifted 8 in x) = 0,
  flush bar = 0, offset case = 199.96. create-rulecad's workspace package.json (index.mjs:~196) depends only on cad and
  @jscad/modeling, and manifold-3d is an optional peer, so a fresh workspace takes this path: cad's assembly
  interference check passes axis-aligned flush interferences.
- Tracked: no open issue/PR about overlap or flush; docs/issues-2026-11-22.md has nothing.
