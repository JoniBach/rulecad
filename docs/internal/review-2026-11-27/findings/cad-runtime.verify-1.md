# Verify cad-runtime (checker 1)

## cad-runtime-1: CONFIRMED, high
- design.mjs:229 key = [CACHE_VERSION, own (tool + helper package sources), frames hash, booleans, host.readText(d.js), reads, ruleText, files, problems, set, display]. No project file other than the design's own .js.
- Template lid.js:4 imports { corners } from './box.js' (packages/create-rulecad/template).
- Own repro in scratch/verify-cad-runtime-1/tpl (template copy + package.json type module): `cad check home/lid` -> 2361.6 mm2; edited box.js corners array to [[-1,-1],[1,1]]; `cad check home/lid` -> 2361.6 (stale); CAD_NO_CACHE=1 -> 2380.8. (After the no-cache run the fresh build is stored under the same key, so the stale entry is overwritten.)
- README "Speed" says keyed by "the design's code"; it does not say imported files are excluded, so not a documented limit.
- Narrowing: other objects' numbers (refs) are in the key; only code edits in imported files go stale.
- Tracked: no (18 open issues, none on caching; no open PRs; docs/issues-2026-11-22.md no match).
