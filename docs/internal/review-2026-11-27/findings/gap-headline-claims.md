# Headline README claims (gap-headline-claims)

Status: in progress. Finished: fit timing at keyboard scale (H1).

## Findings

### H1 (medium, performance/docs, reproduced) "Fast enough for a whole keyboard" holds for each key's own fits, not for checking the keys against each other: a 61-key board's check takes 57-74 s, every run, 92% of it in fit's overlap test

- Claim: README.md:42 "The closest gap between two meshes, fast enough for a whole keyboard"; packages/fit/README.md:4 "A grid of cells keeps it fast enough to check every key of a keyboard".
- Setup (scratch/gap-headline-claims/kb, a copy of examples/thin-picro): a 61-key ANSI 60% layout (layouts/ansi60.json, read by @rulecad/keyboard-layout: 61 keys, 15u x 5 rows), a reference board with 61 post holes (objects/board60.js), and assemblies/kb60.json: the board plus the existing `key-mx` assembly (MX switch + DSA cap, with its two fits) repeated over the layout, plus one fit `key-*.cap.cap` against `key-*.cap.cap`, min 0.3 ("caps clear their neighbours").
- `cad check thin-picro/kb60`: all correct (123 instances, no overlaps; stem in slot 61 of 61; caps 0.85 mm apart = 19.05 pitch - 18.2 DSA base, right). Time: cold 64.9 s, 623 MB RSS; warm (build and overlap caches full) 73.6 s on the shared machine. Without the cap-to-cap fit (kb60nofit.json): 2.5 s.
- Growth with the cap-to-cap fit: 14 keys 7.4 s, 28 keys 25.3 s, 41 keys 41.5 s, 61 keys 57-74 s: about 1 s per key once there are neighbours above and below.
- Profile (node --cpu-prof, prof.mjs): of 56.9 s, closestAt 52.3 s; inside fit.mjs `overlap -> within -> inside` 46.8 s; `tris` re-triangulating the other mesh inside `inside()` 28.6 s of that. Cause: a fit against many parts (`b` a list) merges the neighbours into one mesh (packages/cad/lib/assembly.mjs:881), so the merged box contains every corner of the key in the middle, and fit.mjs:191 runs a full ray cast, re-triangulating all neighbour faces (fit.mjs:207), for each of those corners. The grid search the README credits is about 4 s of the 57.
- Fit results are not cached (only overlaps are, assembly.mjs:787-800), so a warm run is no faster: an agent iterating on a keycap pays a minute a check.
- Adds to performance.md F1 (same `within` root cause, found on an arm); this is the keyboard-scale number behind the headline.
- Fix: in `within`, test only corners inside each original part's own box (keep the parts separate when b is a list), triangulate T once per call, and stop at the first corner tested (one corner decides "wholly inside" once no surfaces cross); cache fit results by the same hash as overlaps. Until then, say "each key's fits in a few seconds; keys against each other about a second a key".
