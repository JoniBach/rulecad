# Verify-1: gap-browser-frontend-readiness

## 1 (memoryHost skips sandbox)
- design.mjs:246 `if (!pcb && sandboxed() && host.name === 'node')` -> sandbox; else in-process host.loadModule. host.mjs:59-62 memoryHost imports a data: URL in-process.
- Reran the reviewer's memhost.mjs with my own output path (scratch/verify-.../mh.mjs, CAD_WORKSPACE=/rulecad-memory-v1): "design wrote a file on disk through memoryHost: true". Confirmed.
- Reach: no shipped path uses memoryHost (CLI always nodeHost; only test.mjs:1627). README:372-376 advertises it "for tests and, later, a browser", exported as @rulecad/cad/host; nothing says it drops the sandbox. Hazard for a future integrator, not a live hole. Sandbox README also says "Run only designs you trust". Severity medium.

## 2 (check/status/links only in bin)
- bin/cad.mjs:596-622 builds the check list inline (fs reads for schema, unruled :217, printChecks :1032, analyses :365); status :1145, since :1000, links/shorten :946/957 are bin functions. package.json exports have no check/status module. lib/links.mjs has objectModel/linkTo but not the Gist shortening. Confirmed in substance.
- But the "about 2 s per slider move" is the library route's own cost (sandbox child per rebuild + printcheck), not caused by the bin-only code; moving code to lib does not change it. No front end exists; a maintainability/API gap. Partly, medium.

## 3 (workers, sync calls)
- Own test (scratch/verify-.../w.mjs, Chrome 158): main thread import('@rulecad/fit') OK via import map; in a module worker import('@rulecad/printcheck') and '@rulecad/fit' both "Failed to resolve module specifier". Confirmed that bare specifiers fail in workers.
- docs/build.mjs:40-45 does rewrite topopt's fea import for its worker (confirmed). optimise has onStep (topopt.mjs:1168) but is synchronous.
- "As published" overstated: a bundler or CDN that rewrites specifiers (esm.sh, jsDelivr +esm) runs them in a worker; it is a platform limit common to every bare-import package, made sharper only by the README's "no build step". Freezes are inherent to sync compute; timings not rerun. Partly, medium.

## 4 (cad core cannot load in browser)
- Reran reviewer's run-cadload.mjs: host, design FAIL; threemf, errors OK. host.mjs:7-10 imports node:fs/path/module/url; design.mjs:132-158 reads helper sources with fs.readFileSync at import; :41-42 createRequire jscad. Confirmed.
- cad is presented as the CLI; README only says hosts are "for tests and, later, a browser" - aspiration, no promise. Duplicates architecture A1. Medium.
