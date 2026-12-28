# Review: viewer, model-link and the documentation site (viewer-links)

Progress: all files in scope finished (see Coverage at the end). Findings F1-F22 below, most severe first in the JSON; numbered here in the order found.

## Findings (added as found)

(Progress: read fully packages/model-link/model-link.mjs, test.mjs, README; packages/viewer/site/view.mjs, index.html, check/slice/reach.mjs, README, scripts/build.mjs.)

### F1 (medium, security/data, reproduced) A part's filament slot from a link is written unescaped into the 3MF's Bambu settings: XML injection
- Where: packages/model-link/model-link.mjs:145 (problems() never checks parts[n][5]), :463 (`slot: x[5] || 1`), :587-588 (`value="${p.slot || 1}"`, no esc()).
- Repro: scratch/viewer-links/ml1.mjs: decode(encode({...m, parts: [['a.cap','part','cap',0,2,'2"/><metadata key="evil" value="1']]})) is ACCEPTED; threemf() then writes `<metadata key="extruder" value="2"/><metadata key="evil" value="1"/>` into Metadata/model_settings.config.
- Impact: a crafted shared link makes the "Download 3MF" button produce a slicer project with hidden per-object metadata (Bambu reads per-object keys in that file as setting overrides) or an unparseable file; the page shows nothing amiss.
- Fix: in problems(), require x[5] to be absent or an integer 1..16; in bambu3mf, write Number(slot) clamped, or esc() it. Add the negative test.

### F2 (medium, robustness, reproduced) decode() accepts `rules`, `build` content and motion/sheet/view name lengths it never checks, so the page can be crashed by a link that decode() called sound
- Where: model-link.mjs:133-145: no check of `rules` at all; `build` only checked as plain data (shape not checked); motion item names, sheet cells and view names have no length limit (LIMITS.text is applied to titles only).
- Repro: ml1.mjs: `{...m, rules: 'abc'}`, `rules: [5, {a:1}]`, `build: {list: {bought: [{qty:1}]}}`, a 1 MB motion item name, a 3 MB sheet cell, a 5 MB view name: all ACCEPTED. view.mjs:73 then calls `(model.rules || []).map(([label, value, unit]) => …)`, which throws for a string or a number row; buildPage (view.mjs:745) calls `x.items.join` on a bought row without items. open() runs outside main()'s try (view.mjs:1001), so the error is not shown as a message (browser check below).
- Fix: validate rules as [[string, string|number, string]] rows, give build a schema (or render each section in a try that prints "couldn't show this section"), apply LIMITS.text to every string in the link; wrap open() in the same try as decode so any failure ends in problem().

### F3 (low, robustness, reproduced) Hostile placements give raw TypeErrors, not the plain message
- Where: model-link.mjs:247-250 (`for (const [i] of place)`, `shapes[i]?.t.length`).
- Repro: `place: [5]` -> "TypeError .for is not iterable"; `place: [['constructor', …12 numbers]]` -> "TypeError Cannot read properties of undefined (reading 'length')" (shapes['constructor'] is Array).
- Fix: check each place row is an array whose first item is an integer index into shapes before counting.

### F4 (low, api, reproduced) encode() and fromTriangles() accept NaN corners and produce a link that decode() then refuses
- Repro: fromTriangles([[[0,0,0],[NaN,0,0],[0,1,0]], …]) returns p containing null; the token decodes to "broken model data". Also "0." version tokens are accepted (harmless).
- Fix: run problems() in encode() (or at least refuse non-finite corners in fromTriangles) so the maker of the link hears of it, not the person it was sent to.

(Browser checks: scratch/viewer-links/drive.mjs, a CDP driver on test/chrome.mjs serving packages/viewer/site; scenarios s1-s4.mjs; screenshots s1-*.png .. s4-*.png in that folder.)

### F5 (high, robustness, reproduced) A link that decode() accepts can leave the viewer as a black page with no message
- Where: packages/viewer/site/view.mjs:1001 (open() runs after main()'s try/catch), :73 (rules.map), :745 (buildPage reads x.items.join); index.html's error handler (line ~226) only writes when the title is empty, and show() has already set it.
- Repro: s2.mjs opens `#m=` tokens from mk.mjs. `rules: 'abc'`: the page shows the title, the download buttons and an empty black stage (no canvas), status empty; console "TypeError: (model.rules || []).map is not a function at show (view.mjs:73)". Screenshot s2-rulesStr.png. `build: {list: {bought: [{qty: 1}]}}`: model draws, Build page throws "Cannot read properties of undefined (reading 'join') at buildPage (view.mjs:745)" and the Build button does nothing useful.
- Impact: a link from an older or newer cad (build pages change shape every few releases) or a hand-edited link fails silently; the visitor sees a broken page and has no words to report.
- Fix: put open() inside main()'s try so any failure goes to problem(); validate rules in model-link; build each build-page section in its own try that prints "couldn't show this section" (the `trouble()` helper already exists for that).

### F6 (medium, correctness/usability, reproduced) LIMITS allow links that Chrome cannot open; the drop screen makes and copies them without a word
- Where: model-link.mjs:27 (triangles: 400000), view.mjs:1048-1051 (drop -> history.replaceState with the whole model), :1032 (Copy link).
- Measured (ml2.mjs, mk2.mjs): a link costs about 6.3 characters per triangle (q grid 1/5000-1/50000 of size). A 300k-triangle model gives a 2.03 M-character link: it opens (7.9 s). A 395k-triangle model (inside LIMITS) gives 3.01 M characters: Page.navigate returns net::ERR_ABORTED and setting location.hash in the page then reloading shows nothing (s3.mjs). Chrome's URL cap is 2 MiB, so roughly 330k triangles is the real ceiling for a long link. Dropping a 100k-triangle STL rewrites the address to a 661,748-character link, and Copy link copies it with no warning; `cad link` warns past 8,000 characters (packages/cad/bin/cad.mjs:972), the page doesn't.
- Fix: cap long links at about 2,000,000 characters (or 300k triangles) in encode() with a plain message, keep 400k for Gist links; on the drop screen, say how long the link is and that it is too long for chat past about 8 KB.

### F7 (medium, usability, reproduced) Dropping an STL over 400,000 triangles is a dead end: the page refuses to show it at all
- Where: model-link.mjs:421/431 (fromSTL throws past LIMITS.triangles), view.mjs:1048 and :1060 (problem() replaces the page).
- Repro: s3.mjs drops s450k.stl (22 MB, 447,696 triangles): the whole page becomes "447696 triangles: more than a link can hold (400000)", with no way back but reloading. Scans and sculpts commonly exceed this.
- Fix: read the STL without the link limit for viewing and checking; only refuse (or offer to decimate) when making the link. The message should say what the visitor can still do.

### F8 (medium, performance, reproduced) STL and 3MF downloads run the mesh mender on the page's thread: 9-10 s frozen for a 320k-triangle model
- Where: model-link.mjs:438 (stl() calls mesh() per part, synchronously), :490-565 (mesh: up to 50 passes over string-keyed Sets).
- Measured in Node (ml2.mjs): stl() 28 ms at 760 triangles, 223 ms at 7k, 2.2 s at 80k, 9.2 s at 319k; threemf() 10.0 s at 319k. In the page, download() calls stl() directly (view.mjs:28), so "Making STL…" never paints and the page hangs.
- Fix: run downloads in a worker (the page already has worker plumbing for slicing), and skip the mend for a mesh that is already closed (one pass to count open edges).

### F9 (medium, security, reproduced) A link's "fab zip" is any bytes at all, offered as "Download for JLCPCB" from the project's own domain
- Where: model-link.mjs:137-138 (only checks base64 and a .zip name), view.mjs:17-23 (saves it as is).
- Repro: mk.mjs's `xss` token carries `fab: [{ name: 'evil.zip', zip: base64('MZ not a zip') }]`; the page shows a bold "Download for JLCPCB" button (s2-xss-board.png) that saves those bytes.
- Impact: a hostile link on jonibach.github.io can hand a maker any file (for example a zip holding an executable) under a trusted-looking button. Everything else a link carries is rendered inertly, so this is the one place a shared link delivers arbitrary content.
- Fix: before offering it, check the bytes are a zip (PK header, central directory parses) whose entries are only fab extensions (gbr, gtl, drl, xln, csv, txt, pos …); otherwise show "this link's fab file isn't a board's zip".

### F10 (low, robustness) Short links: GitHub allows 60 unsigned API calls an hour per IP, and the message says "Try again in a minute"
- Where: model-link.mjs:100-107. A 403 from the rate limit gets "GitHub didn't send the model (403). Try again in a minute."; the limit resets on the hour, and a classroom or office behind one IP meets it after 60 opens.
- Fix: on 403/429 read x-ratelimit-reset and say when; fall back to fetching https://gist.githubusercontent.com/<user>/<id>/raw/model.txt (not rate-limited the same way), or say so in the README.

### F11 (medium, accessibility, reproduced) The page can't be used by keyboard beyond its buttons, and its muted text is below WCAG contrast
- Repro: s1.mjs: of the parts tree rows, 0 are focusable (`#tree .line`, `.copy` are divs with onclick); the eye toggle is a button whose text is "●"/"○" with only a title, no aria-label or aria-pressed; the canvas has no label or keyboard turning; the phone grip (role=separator) is not focusable. A Tab walk on a phone (s4.mjs) visits only Parts, Download STL, Download 3MF, Copy link. `--ink-3: #5c5c5c` on #000 is 3.1:1 (WCAG AA needs 4.5:1 for text under 18.66 px bold/24 px); it is used for the panel headings (12 px), the "Download: …" lines, roles, captions and the drop screen's "Nothing is uploaded" line.
- Fix: rows as buttons (or tabindex=0 with Enter/Space), aria-label and aria-pressed on the eye and style toggles, arrow keys to turn the model when the canvas has focus, and --ink-3 at about #8a8a8a (5.9:1) for text (keep #5c5c5c for lines).

### F12 (low, usability, reproduced) The public front page explains nothing and has no example
- s1-welcome.png: a dashed box, "Drop an STL file here…". No name, no word of what rulecad is, no link to the documentation at /docs/ or to an example model. A visitor arriving from the README's "Try it" has nothing to try without an STL to hand.
- Fix: a title line, two or three example links (a keycap set, a board, the arm), and a link to /docs/ and the repository.

### F13 (high, robustness, reproduced) A 30-character link still freezes the STL/3MF writers: the earlier review's "Fixed" for this only moved the cliff
- Where: model-link.mjs:515-527 (mesh()'s `along()` walks every 1 mm cell of an open edge's bounding box: cost grows with the cube of the edge's length), :129-131 (the 100 m limit from the 6 Nov fix).
- Repro: scratch/viewer-links/hang.mjs, one open triangle `{ q: 1, p: [0,0,0, s,s,s, 0,s,0], t: [0,1,2] }` (decodes fine): stl() takes 32 ms at s = 50, 152 ms at 100, 1,147 ms at 200, 9,028 ms at 400 mm (x8 per doubling). Extrapolated: 1 m about 2.5 minutes, 10 m about 40 hours; the 100 m limit allows far more. With `&get=stl` in the link, view.mjs:1002 starts the download as the page opens, on the page's thread.
- Impact: a shared link can lock a visitor's tab (and any tool calling stl()/threemf() on a decoded link); docs/review-2026-11.md lists this as Fixed.
- Fix: bucket the loose corners along the edge, not over its 3D box (walk the cells the segment passes through, or index loose corners in a hash of the edge's own parameter), and cap the mend's work (skip it, with a warning, past a budget). Add a timing test with a long diagonal open edge.

### F14 (medium, docs, reproduced) The documentation site has no page for four of the 21 packages: fea, gears, motors and smooth
- Where: docs/build.mjs:106-113 (the groups list names 17 packages). Built here (`node docs/build.mjs --out scratch/viewer-links/site`): "17 library pages". https://jonibach.github.io/rulecad/docs/gears/ returns HTTP 404. The index's "How they fit together" paragraph doesn't mention them either.
- Impact: a JavaScript developer looking for the finite-element solver or the gear library on the site doesn't find them; nothing fails when a package is added and forgotten.
- Fix: derive the list from packages/* and fail the build for a package in no group; add the four pages (fea and gears run in a browser and could have live demos).

### F15 (low, docs, reproduced) The hand-written Markdown renderer drops images and shows escaped pipes
- Where: docs/md.mjs:8 (no `![alt](src)` rule; `\|` is split on but never unescaped).
- Repro: in the built site, rules/index.html has 4, topopt 1 and frames 1 images rendered as "!" followed by a link (e.g. `!<a href="…/blob/main/packages/rules/drawings/nema17.svg">The NEMA 17 rule set as a drawing`); gears' README image too. 34 table cells show a literal backslash: cad (19, including the command syntax `cad add fit\|joint\|item…`), frames (11), flexures (4). GitHub renders both correctly, so the two disagree.
- Fix: an image rule (relative sources to raw.githubusercontent.com or copied into the site) and `.replace(/\\\|/g, '|')` on each cell; a test that renders each README and greps for `!<a` and `\|`.

### F16 (low, robustness, reproduced) fromSTL refuses a binary STL whose size is not exactly 84 + 50n bytes
- Where: model-link.mjs:420. Some exporters pad or append bytes. mesh.mjs: a valid binary STL with 2 extra bytes gets "this isn't an STL file" (whatever its header says).
- Fix: accept a binary file when 84 + 50n <= size < 84 + 50n + 50ish and the header doesn't parse as text, and name the problem ("the file is 2 bytes longer than its 12 triangles need") when it doesn't fit.

### F17 (low, correctness, read) A download from an assembly's link is snapped to the assembly's grid, not the part's
- Where: model-link.mjs:60: q is a power of ten at most extent/5000 of the whole model. Measured (math.mjs): q = 0.1 mm for anything 500-4,999 mm across, 1 mm from 5 m. A 20 mm printed bracket downloaded from a 600 mm frame's link has every corner moved up to 0.05 mm, against 0.0005 mm from its own link. The README says "about 1/5000 of the model's size" (it is 1/5000 to 1/50000), but not that per-part downloads inherit the assembly's grid.
- Fix: per-shape q (shapes already carry their own q; use fromShapes for assemblies by default), or say it next to the download buttons when q > 0.01 mm.

### F18 (low, packaging, read) model-link says Node 18+ in its header and Node >=20 in package.json; deflate-raw needs 20.12
- Where: model-link.mjs:2 ("Node (18+)"), package.json engines ">=20". CompressionStream accepted 'deflate-raw' only from Node 21.2 / 20.12 (Node's changelog for CompressionStream). Not run here (Node 24 only), so suspected for 20.0-20.11.
- Fix: engines ">=20.12" and one wording in the header and README.

### F19 (medium, tests, read) The tests prove the happy paths well but leave the writers' and the page's failure paths untested
- model-link/test.mjs (15 tests, all pass in /tmp/rulecad-review/tests/packages_model-link_test.mjs.log): no test that a 3MF's XML parses or that its settings carry only numbers (F1 would have been caught), no test of mesh() mending (it does work: mesh.mjs closes a T-junction cube to 0 open edges, volume 1000.0), no timing test for the mender (F13), nothing for rules/build validation (F2/F5), no fromGist test (even with a stubbed fetch).
- test/viewer.browser.mjs is thorough for good links (drop, slice, islands, board views, fab zip byte-for-byte, motion, gait, poses, phone split, machine pen and playback, build page) and runs in CI (the browser job passed at e71ed25), but never opens a malformed or oversized link, so F5-F7 pass CI.
- The headless-Chrome session code (WebSocket, send, run, until, stuck) is copied into each browser test file (3 files attach targets themselves); test/chrome.mjs only starts Chrome.
- packages/viewer's own `npm test` is `node --test` with no test file in the package.
- Fix: a "hostile links" browser test (each malformed link ends in a message, not a black page), an XML-parse plus extruder-is-integer check on threemf output, a mender timing test, and a shared CDP session helper in test/chrome.mjs.

### F20 (medium, maintainability, read) view.mjs is one 1,070-line file doing six jobs, written in very long lines
- packages/viewer/site/view.mjs holds the viewer, slicing, motion and collision look, the robot pen and step playback, the build page, the rules sheet and the 2D views; 48 lines exceed 200 characters (longest 556); the `el()` helper is defined 4 times. model-link.mjs has 34 lines over 200 (longest 454; problems() and motionOk() are single boolean expressions of 300+ characters that are hard to extend or debug); docs/build.mjs has a 2,469-character line (the frames demo HTML).
- Impact: this is the code a front-end or web IDE would grow from; adding a feature means editing a dense single file with no module seams and no unit tests (only browser tests).
- Fix: split view.mjs along its existing section comments into modules (slicing.mjs, motion.mjs, machine.mjs, build-page.mjs, views2d.mjs, sheet.mjs) loaded as needed (machine already is, lazily); write validators as small named checks with one message each.

### F21 (low, security/usability, read; open since 6 Nov) No Content-Security-Policy, and the public page's fallback still says "send this line to Claude"
- packages/viewer/site/index.html: no CSP meta (`default-src 'self'; img-src 'self' blob: data:; connect-src https://api.github.com https://gist.githubusercontent.com; worker-src 'self'` would fit the page and make any future slip in escaping inert). The error line (index.html, the inline script before view.mjs) tells a member of the public "send this line to Claude". Both were listed Open in docs/review-2026-11.md.

### F22 (low, process, reproduced) The published site matches e71ed25, but the last Pages run failed and nothing retries
- Fresh build compared with https://jonibach.github.io/rulecad/ by SHA-1: view.mjs, index.html, model-link.mjs, printcheck.mjs, robots/robots.mjs, docs/index.html, docs/model-link/, docs/cad/, docs/assets/demos/frames.mjs and assets/lib/fixings/fixings.mjs all identical. The pages.yml run for the next commit (14b7cca, 13:20 today) failed in deploy ("Fetching artifact metadata failed … No artifacts named github-pages"), a GitHub-side failure; the site will lag main until the next merge.
- Fix: a retry on the deploy step, or a scheduled re-run when the last deploy failed.

## Assessment

model-link and the viewer are the most carefully defended code in this part of the kit, and it shows in what a hostile link can and cannot do. Every piece of link text reaches the page through textContent or createElement; SVG drawings are shown through <img> from blob URLs, so their scripts never run (checked: a `<script>` inside a view did nothing); a rules-sheet source becomes a link only for http(s) (a `javascript:` source stayed text); the unpacked size is capped while streaming and placements are counted before copies are built. Round trips are exact to the grid (max error q/2, measured 5.0e-4 mm on a 40 mm sphere at q = 0.001), the zip and 3MF are well formed (unzip -t and Python's zipfile pass; every XML part parses), STL normals and layout follow the spec, CRC-32 matches zlib's, and the joint maths (turn, inv, frame, path joints) holds to 1e-13 over 2,000 random cases. The page is a pleasure on a good link: it opens fast, slices in a worker, handles phones with a split pane, and its browser tests cover a remarkable amount.

What holds it back: the checks stop short of the parts of a link the page reads most (rules, build, slots), so a link decode() calls sound can leave a black page (F5) or inject into a 3MF (F1); the mesh mender's cost grows with the cube of an open edge's length, so the 6 Nov "fixed" hang is still reachable from a tiny link (F13); the limits and the drop screen ignore what browsers and chat apps can carry (F6, F7); downloads freeze the page (F8). The documentation site is accurate to main and its demos run, but it misses four packages and renders images and escaped pipes wrongly (F14, F15). Accessibility is weak (F11). None of this needs a redesign: each fix is small and local.

## Strengths worth keeping

- Link text never reaches innerHTML: view.mjs builds every node with textContent; the only innerHTML is fixed text (view.mjs:1006, :1042). Reproduced with a link whose title, version, rules and sheet are HTML: shown as text (s2-xss-board.png).
- Flat views are images, never inline SVG (view.mjs:944): a script inside a view's SVG did not run.
- Limits enforced while unpacking (model-link.mjs:35-49, LIMITS.bytes) and placements counted before expansion (:246-247); the test for the latter measures time.
- Exact, compact links: about 6.3 characters per triangle with shared corners stored once; fromShapes halves a three-key link (224 vs 354 characters).
- Writers produce valid files with no dependency: zip with the platform's deflate (unzip -t clean), CRC-32 equal to zlib's, binary STL with right-hand normals, a 3MF whose six XML parts all parse; mesh() really mends T-junctions (0 open edges after, volume exact).
- The browser tests are unusually thorough for a static page (drop, slice, islands, board layers, fab zip byte for byte, motion, gait, phone split, pen IK, playback, build page) and run in CI on every push; the docs test visits every library page and asserts its demo draws.
- The published site is reproducible: a fresh `node docs/build.mjs` gives files byte-identical to https://jonibach.github.io/rulecad/.
- Vendored three.js is current (r186, 2026), trimmed to the 21 classes the page uses by a recorded esbuild script, with its MIT notice both inline and in three.LICENSE.

## References used for checks

- Binary STL layout and normals: the de-facto spec (80-byte header, uint32 count, per facet 12 float32 + uint16 attribute; normal by right-hand rule) - checked byte offsets and a CCW z=0 facet's normal (0, 0, 1).
- ZIP: PKWARE APPNOTE (local header 0x04034b50, central 0x02014b50, end 0x06054b50); validated with Info-ZIP `unzip -t` and Python zipfile.testzip.
- CRC-32: zlib.crc32 (Node) on "The quick brown fox": b74574de both.
- Rotation and rigid inverses: R orthonormal with det 1, T·T⁻¹ = I (2,000 random transforms); Rodrigues' formula for zTo checked against the segment direction including the anti-parallel case.
- Signed volume (divergence theorem, sum of a·(b×c)/6) for mesh closure and orientation; printcheck's "inside out" verdict on my own wrongly wound spheres agreed with it.
- Torque about a joint axis: τ = ẑ·(r × F), F = m g (g = 9.80665 m/s², CGPM standard), mm to m by /1000 (view.mjs:599); accuracy chip: Σ error(deg) × |J column| with J in mm per degree, as robots' README states.
- Camera fit: vertical FOV 30°, distance r·1.15/tan 15° ≥ r/sin 15° (the bounding sphere fits), divided by aspect when narrower than tall.
- WCAG 2.1 contrast formula for #5c5c5c on #000: 3.1:1.
- Chrome's URL limit (2 MiB, url::kMaxURLChars): observed directly, a 3.0 M-character link aborted, a 2.03 M one opened.

## Coverage

- Read fully: packages/model-link/model-link.mjs, test.mjs, README.md, package.json; packages/viewer/site/view.mjs, index.html, check.mjs, slice.mjs, reach.mjs, scripts/build.mjs, README.md, CHANGELOG.md, package.json; docs/md.mjs, docs/build.mjs, docs/src/view3d.mjs, docs/src/demos/model-link.mjs; test/chrome.mjs.
- Skimmed: test/viewer.browser.mjs (assertions), test/docs.browser.mjs, test/live.browser.mjs (purpose only), model-link.d.mts (exports), docs/src/demos/* (innerHTML uses), docs/src/style.css (not read), three.min.js (version and licence only).
- Not covered: the copied robots/printcheck modules inside site/ (reviewed in their own units); the published npm tarball of @rulecad/viewer; loading the 3MF in Bambu Studio (installed, but a GUI app on a shared machine; validated structurally instead); Node 20.0-20.11 for F18; the live.browser test's subject (cad's live view); docs guides' content.
- Experiments: about 20 scripts and browser sessions, all in scratch/viewer-links/ (ml1, ml2, mk, mk2, readme, math, mesh, hang, vol .mjs; drive.mjs with scenarios s1-s5; screenshots s*.png; a built site in site/).

## Scores

- correctness 4: the maths, formats and round trips are right; the slot injection and the unchecked rules are the exceptions.
- api_design 3: small, coherent functions and one findings shape, but `any` types for most of the link (motion, build, parts) and validators that give one message for many causes.
- robustness 3: hostile text is handled very well; hostile geometry (F13), oversized models (F6-F8) and unvalidated fields (F2, F5) are not.
- tests 3: rich browser tests for good input; no tests of malformed links in the page, of 3MF XML, of the mender's cost.
- docs 3: READMEs are clear and accurate (8 README claims run as written all held); the site misses four packages and mis-renders images and pipes.
- maintainability 2: one 1,070-line page script with 48 very long lines and validators written as single 300-character expressions.

REPORT COMPLETE
